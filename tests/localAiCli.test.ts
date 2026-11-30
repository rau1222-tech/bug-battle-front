import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const config = {
    host: '127.0.0.1',
    port: 8799,
    ollamaBaseUrl: 'http://127.0.0.1:11435',
    ollamaModel: 'test-model',
  };
  return {
    config,
    loadConfig: vi.fn(() => config),
    ollama: { kind: 'ollama-client' },
    createOllamaClient: vi.fn(),
    runtime: {
      init: vi.fn(),
      stop: vi.fn(),
      cancel: vi.fn(),
      prepare: vi.fn(),
      health: vi.fn(),
    },
    OllamaRuntime: vi.fn(),
    server: null as unknown as EventEmitter & { listen: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> },
    createLocalAiServer: vi.fn(),
  };
});

vi.mock('../local-ai/config', () => ({ loadConfig: h.loadConfig }));
vi.mock('../local-ai/ollama', () => ({ createOllamaClient: h.createOllamaClient }));
vi.mock('../local-ai/runtime', () => ({ OllamaRuntime: h.OllamaRuntime }));
vi.mock('../local-ai/server', () => ({ createLocalAiServer: h.createLocalAiServer }));

type Listener = (...args: unknown[]) => unknown;
let listeners: Record<string, Listener[]>;
let exit: ReturnType<typeof vi.spyOn>;
let info: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;
const proc = process as unknown as { loadEnvFile?: () => void; send?: unknown };
const originalLoadEnv = proc.loadEnvFile;
const originalSend = proc.send;
const originalArgv = [...process.argv];

beforeEach(() => {
  vi.resetModules();
  listeners = {};
  proc.loadEnvFile = vi.fn();
  proc.send = undefined;
  vi.spyOn(process, 'on').mockImplementation(((event: string, fn: Listener) => {
    (listeners[event] ??= []).push(fn);
    return process;
  }) as never);
  exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
  info = vi.spyOn(console, 'info').mockImplementation(() => {});
  error = vi.spyOn(console, 'error').mockImplementation(() => {});

  h.createOllamaClient.mockReset().mockReturnValue(h.ollama);
  h.OllamaRuntime.mockReset().mockImplementation(function () {
    return h.runtime;
  });
  h.runtime.init.mockReset().mockResolvedValue(undefined);
  h.runtime.stop.mockReset().mockResolvedValue(undefined);
  h.runtime.cancel.mockReset();
  h.runtime.prepare.mockReset().mockResolvedValue(undefined);
  h.runtime.health.mockReset();
  h.server = Object.assign(new EventEmitter(), { listen: vi.fn(), close: vi.fn() });
  h.createLocalAiServer.mockReset().mockImplementation(() => h.server);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  proc.loadEnvFile = originalLoadEnv;
  proc.send = originalSend;
  process.argv.splice(0, process.argv.length, ...originalArgv);
});

const flush = () => new Promise((r) => setImmediate(r));

describe('local-ai/main.ts', () => {
  const start = () => import('../local-ai/main');

  it('builds the service from the config and listens on the configured host/port', async () => {
    await start();
    expect(proc.loadEnvFile).toHaveBeenCalled();
    expect(h.createOllamaClient).toHaveBeenCalledWith('http://127.0.0.1:11435', 'test-model');
    expect(h.OllamaRuntime).toHaveBeenCalledWith(h.config, h.ollama);
    expect(h.createLocalAiServer).toHaveBeenCalledWith({ config: h.config, ollama: h.ollama, runtime: h.runtime });
    expect(h.server.listen).toHaveBeenCalledWith(8799, '127.0.0.1', expect.any(Function));
    expect(h.runtime.init).not.toHaveBeenCalled();

    h.server.listen.mock.calls[0][2]();
    expect(h.runtime.init).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith(expect.stringMatching(/Listening on http:\/\/127\.0\.0\.1:8799 in \d+ ms \(model test-model\)/));
  });

  it('starts with defaults when there is no .env file', async () => {
    proc.loadEnvFile = vi.fn(() => {
      throw new Error('ENOENT');
    });
    await start();
    expect(h.server.listen).toHaveBeenCalled();
  });

  it('exits cleanly when the port is already in use', async () => {
    await start();
    h.server.emit('error', Object.assign(new Error('in use'), { code: 'EADDRINUSE' }));
    expect(exit).toHaveBeenCalledWith(0);
    expect(info).toHaveBeenCalledWith(expect.stringContaining('Port 8799 already in use'));
  });

  it('exits with code 1 on other server errors', async () => {
    await start();
    h.server.emit('error', Object.assign(new Error('denied'), { code: 'EACCES' }));
    expect(exit).toHaveBeenCalledWith(1);
    expect(error).toHaveBeenCalledWith('[local-ai] Could not start: EACCES');

    h.server.emit('error', new Error('weird failure'));
    expect(error).toHaveBeenCalledWith('[local-ai] Could not start: weird failure');
  });

  it('shuts down once on termination signals', async () => {
    await start();
    expect(Object.keys(listeners).sort()).toEqual(['SIGHUP', 'SIGINT', 'SIGTERM']);
    const shutdown = listeners.SIGINT[0];
    expect(listeners.SIGTERM[0]).toBe(shutdown);
    expect(listeners.SIGHUP[0]).toBe(shutdown);

    await shutdown();
    expect(h.server.close).toHaveBeenCalledTimes(1);
    expect(h.runtime.stop).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);

    await listeners.SIGTERM[0]();
    expect(h.server.close).toHaveBeenCalledTimes(1);
    expect(h.runtime.stop).toHaveBeenCalledTimes(1);
  });

  it('waits for the runtime to stop before exiting', async () => {
    let release!: () => void;
    h.runtime.stop.mockReturnValue(new Promise<void>((r) => (release = r)));
    await start();
    const done = listeners.SIGTERM[0]() as Promise<void>;
    await flush();
    expect(exit).not.toHaveBeenCalled();
    release();
    await done;
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('shuts down when the parent IPC channel disconnects', async () => {
    proc.send = vi.fn();
    await start();
    expect(listeners.disconnect).toHaveLength(1);
    expect(listeners.disconnect[0]).toBe(listeners.SIGINT[0]);
  });
});

describe('local-ai/setup.ts', () => {
  const healthy = {
    status: 'ready',
    lastError: null,
    runtime: { downloading: false, detectedVersion: '0.40.16', source: 'portable', progress: null, downloadedBytes: null, totalBytes: null },
    model: { downloading: false, name: 'test-model', progress: null, downloadedBytes: null, totalBytes: null },
  };

  it('prepares the runtime, stops it and exits with 0 when ready', async () => {
    h.runtime.health.mockResolvedValue(healthy);
    await import('../local-ai/setup');
    expect(h.OllamaRuntime).toHaveBeenCalledWith(h.config, h.ollama);
    expect(h.runtime.prepare).toHaveBeenCalledWith({ forcePortable: false });
    expect(h.runtime.stop).toHaveBeenCalled();
    expect(info).toHaveBeenCalledWith('[local-ai] Setup complete: Ollama 0.40.16 (portable), model test-model in local-ai/models');
    expect(exit).toHaveBeenCalledWith(0);
    expect(exit).not.toHaveBeenCalledWith(1);
  });

  it('forces the portable runtime with --portable', async () => {
    process.argv.push('--portable');
    h.runtime.health.mockResolvedValue(healthy);
    await import('../local-ai/setup');
    expect(h.runtime.prepare).toHaveBeenCalledWith({ forcePortable: true });
  });

  it('exits with 1 and reports the error when setup does not finish', async () => {
    h.runtime.health.mockResolvedValue({ ...healthy, status: 'error', lastError: 'disk full' });
    await import('../local-ai/setup');
    expect(error).toHaveBeenCalledWith('[local-ai] Setup did not finish: error (disk full)');
    expect(exit).toHaveBeenCalledWith(1);
    expect(h.runtime.stop).toHaveBeenCalled();
  });

  it('omits the error detail when there is none', async () => {
    h.runtime.health.mockResolvedValue({ ...healthy, status: 'cancelled' });
    await import('../local-ai/setup');
    expect(error).toHaveBeenCalledWith('[local-ai] Setup did not finish: cancelled');
  });

  it('cancels the setup on SIGINT', async () => {
    h.runtime.health.mockResolvedValue(healthy);
    await import('../local-ai/setup');
    expect(listeners.SIGINT).toHaveLength(1);
    listeners.SIGINT[0]();
    expect(h.runtime.cancel).toHaveBeenCalled();
    expect(info).toHaveBeenCalledWith(expect.stringContaining('Cancelling setup'));
  });

  it('logs download progress every 2 s only when it changes, then stops polling', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let finish!: () => void;
    h.runtime.prepare.mockReturnValue(new Promise<void>((r) => (finish = r)));
    const mb = 1048576;
    h.runtime.health
      .mockResolvedValueOnce({ ...healthy, status: 'downloading-runtime', runtime: { ...healthy.runtime, downloading: true, progress: 25, downloadedBytes: 10 * mb, totalBytes: 40 * mb } })
      .mockResolvedValueOnce({ ...healthy, status: 'downloading-runtime', runtime: { ...healthy.runtime, downloading: true, progress: 25, downloadedBytes: 10 * mb, totalBytes: 40 * mb } })
      .mockResolvedValueOnce({ ...healthy, status: 'downloading-model', model: { ...healthy.model, downloading: true, progress: null, downloadedBytes: 3 * mb, totalBytes: null } })
      .mockResolvedValueOnce({ ...healthy, status: 'starting' })
      .mockResolvedValue(healthy);

    const loading = import('../local-ai/setup');
    await vi.waitFor(() => expect(h.runtime.prepare).toHaveBeenCalled());
    for (let i = 0; i < 4; i++) await vi.advanceTimersByTimeAsync(2000);

    const lines = info.mock.calls.map((c) => c[0]);
    expect(lines).toEqual([
      '[local-ai] downloading-runtime 25% (10 MB / 40 MB)',
      '[local-ai] downloading-model ?% (3 MB / ?)',
      '[local-ai] starting',
    ]);

    finish();
    await loading;
    const polls = h.runtime.health.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10000);
    expect(h.runtime.health.mock.calls.length).toBe(polls);
    expect(exit).toHaveBeenCalledWith(0);
  });
});
