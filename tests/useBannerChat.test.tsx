import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BannerChatRequest, BannerChatResponse, BannerChatResult, ChatHistoryEntry } from '@/game/bannerChat/contract';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { useBannerChat, type BuiltChat } from '@/hooks/useBannerChat';

type Client = (request: BannerChatRequest, signal: AbortSignal) => Promise<BannerChatResponse>;

const QUESTION = '¿Qué banner me conviene?';

const reply = (patch: Partial<BannerChatResult> = {}): BannerChatResponse => ({
  result: {
    category: 'banner_recommendation',
    allowed: true,
    answer: 'Te conviene Backend por Hotfix.',
    recommendedBannerIds: ['b-back'],
    mentionedCardIds: ['hotfix'],
    confidence: 'high',
    limitations: ['RANDOM_RESULTS'],
    ...patch,
  },
  meta: { model: 'm', seed: 1, durationMs: 1 },
});

const makeBuild = (foreignNames: string[] = []) =>
  vi.fn((message: string, history: ChatHistoryEntry[], seed: number): BuiltChat => ({
    request: { message, history, seed, banners: [], cards: [] } as unknown as BannerChatRequest,
    knownNames: ['backend', 'hotfix'],
    foreignNames,
  }));

function deferredClient() {
  const calls: { request: BannerChatRequest; signal: AbortSignal; resolve: (r: BannerChatResponse) => void; reject: (e: unknown) => void }[] = [];
  const client = vi.fn<Client>((request, signal) => new Promise((resolve, reject) => {
    calls.push({ request, signal, resolve, reject });
  }));
  return { client, calls };
}

const errorWith = (code?: string) => Object.assign(new Error('x'), code ? { code } : {});

beforeEach(() => {
  vi.spyOn(console, 'debug').mockImplementation(() => {});
});

describe('useBannerChat send', () => {
  it('ignores empty messages without calling anything', async () => {
    const client = vi.fn<Client>();
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    let outcome;
    await act(async () => {
      outcome = await result.current.send('   ');
    });
    expect(outcome).toBe('ignored');
    expect(client).not.toHaveBeenCalled();
    expect(result.current.messages).toEqual([]);
  });

  it('rejects out-of-scope questions locally with the fixed message', async () => {
    const client = vi.fn<Client>();
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    let outcome;
    await act(async () => {
      outcome = await result.current.send('Cuéntame un chiste.');
    });
    expect(outcome).toBe('rejected');
    expect(client).not.toHaveBeenCalled();
    expect(result.current.messages).toEqual([
      { id: 1, role: 'user', text: 'Cuéntame un chiste.' },
      { id: 2, role: 'assistant', kind: 'rejected' },
    ]);
    expect(result.current.historySize()).toBe(0);
  });

  it('sends the built request, shows it as pending and stores the answer and history', async () => {
    const build = makeBuild();
    const { client, calls } = deferredClient();
    const { result } = renderHook(() => useBannerChat({ build, client }));
    let sending!: Promise<unknown>;
    act(() => {
      sending = result.current.send(`  ${QUESTION}  `);
    });
    expect(build).toHaveBeenCalledWith(QUESTION, [], expect.any(Number));
    const seed = build.mock.calls[0][2];
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThan(2 ** 31);
    expect(result.current).toMatchObject({ pending: QUESTION, status: 'sending', sending: true });
    expect(calls[0].request.message).toBe(QUESTION);

    await act(async () => {
      calls[0].resolve(reply());
      expect(await sending).toBe('sent');
    });
    expect(result.current).toMatchObject({ pending: null, status: 'idle', sending: false, error: null });
    expect(result.current.messages).toEqual([
      { id: 1, role: 'user', text: QUESTION },
      {
        id: 2,
        role: 'assistant',
        kind: 'answer',
        category: 'banner_recommendation',
        answer: 'Te conviene Backend por Hotfix.',
        bannerIds: ['b-back'],
        cardIds: ['hotfix'],
        limitations: ['RANDOM_RESULTS'],
      },
    ]);
    expect(result.current.historySize()).toBe(2);
  });

  it('passes the accumulated history (ids and categories only) to the next request', async () => {
    const build = makeBuild();
    const client = vi.fn<Client>().mockResolvedValue(reply());
    const { result } = renderHook(() => useBannerChat({ build, client }));
    await act(() => result.current.send(QUESTION));
    await act(() => result.current.send('¿Qué banner tiene Hotfix?'));
    expect(build.mock.calls[1][1]).toEqual([
      { role: 'user', text: QUESTION },
      { role: 'assistant', category: 'banner_recommendation', bannerIds: ['b-back'], cardIds: ['hotfix'] },
    ]);
  });

  it('keeps the history within the limit', async () => {
    const client = vi.fn<Client>().mockResolvedValue(reply());
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    for (let i = 0; i < 5; i++) await act(() => result.current.send(QUESTION));
    expect(result.current.historySize()).toBe(6);
    expect(result.current.messages).toHaveLength(10);
  });

  it('shows the fixed message, not the model text, when the model rejects the question', async () => {
    const client = vi.fn<Client>().mockResolvedValue(reply({ category: 'off_topic', allowed: false, answer: 'Texto del modelo' }));
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    let outcome;
    await act(async () => {
      outcome = await result.current.send(QUESTION);
    });
    expect(outcome).toBe('rejected');
    expect(result.current.messages[1]).toEqual({ id: 2, role: 'assistant', kind: 'rejected' });
    expect(result.current.historySize()).toBe(0);
  });

  it('drops an answer that names cards the player was not told about', async () => {
    const client = vi.fn<Client>().mockResolvedValue(reply({ answer: 'Busca el Arquitecto Fantasma.' }));
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(['arquitecto fantasma']), client }));
    await act(() => result.current.send(QUESTION));
    const answer = result.current.messages[1];
    expect(answer).toMatchObject({ kind: 'answer', answer: undefined, cardIds: ['hotfix'] });
  });

  it('ignores a second send while one is in flight', async () => {
    const { client } = deferredClient();
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    act(() => {
      void result.current.send(QUESTION);
    });
    let outcome;
    await act(async () => {
      outcome = await result.current.send(QUESTION);
    });
    expect(outcome).toBe('ignored');
    expect(client).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['TIMEOUT', 'TIMEOUT'],
    ['OLLAMA_UNAVAILABLE', 'UNAVAILABLE'],
    ['MODEL_NOT_INSTALLED', 'UNAVAILABLE'],
    [undefined, 'UNAVAILABLE'],
    ['INVALID_RESPONSE', 'FAILED'],
  ])('maps error code %s to %s and keeps nothing in the chat', async (code, expected) => {
    const client = vi.fn<Client>().mockRejectedValue(errorWith(code));
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    let outcome;
    await act(async () => {
      outcome = await result.current.send(QUESTION);
    });
    expect(outcome).toBe('error');
    expect(result.current).toMatchObject({ status: 'error', error: expected, pending: null });
    expect(result.current.messages).toEqual([]);
  });

  it('clears a previous error on the next send', async () => {
    const client = vi.fn<Client>().mockRejectedValueOnce(errorWith('TIMEOUT')).mockResolvedValueOnce(reply());
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    await act(() => result.current.send(QUESTION));
    expect(result.current.error).toBe('TIMEOUT');
    await act(() => result.current.send(QUESTION));
    expect(result.current).toMatchObject({ error: null, status: 'idle' });
  });

  it('treats a CANCELLED error from the client as a cancellation', async () => {
    const client = vi.fn<Client>().mockRejectedValue(errorWith('CANCELLED'));
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    let outcome;
    await act(async () => {
      outcome = await result.current.send(QUESTION);
    });
    expect(outcome).toBe('cancelled');
    expect(result.current).toMatchObject({ status: 'idle', error: null });
  });
});

describe('useBannerChat cancel / clear', () => {
  it('cancels the request, aborts it and ignores its late answer', async () => {
    const { client, calls } = deferredClient();
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    let sending!: Promise<unknown>;
    act(() => {
      sending = result.current.send(QUESTION);
    });
    act(() => result.current.cancel());
    expect(calls[0].signal.aborted).toBe(true);
    expect(result.current).toMatchObject({ pending: null, status: 'idle' });

    await act(async () => {
      calls[0].resolve(reply());
      expect(await sending).toBe('cancelled');
    });
    expect(result.current.messages).toEqual([]);

    // A new question can be sent right away
    act(() => {
      void result.current.send(QUESTION);
    });
    expect(client).toHaveBeenCalledTimes(2);
  });

  it('ignores a stale error after cancelling', async () => {
    const { client, calls } = deferredClient();
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    let sending!: Promise<unknown>;
    act(() => {
      sending = result.current.send(QUESTION);
    });
    act(() => result.current.cancel());
    await act(async () => {
      calls[0].reject(errorWith('TIMEOUT'));
      expect(await sending).toBe('cancelled');
    });
    expect(result.current.error).toBeNull();
  });

  it('cancel does nothing when idle', () => {
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client: vi.fn<Client>() }));
    act(() => result.current.cancel());
    expect(result.current.status).toBe('idle');
  });

  it('clear empties the messages, history and error', async () => {
    const client = vi.fn<Client>().mockResolvedValueOnce(reply()).mockRejectedValueOnce(errorWith('BOOM'));
    const { result } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    await act(() => result.current.send(QUESTION));
    await act(() => result.current.send(QUESTION));
    expect(result.current.error).toBe('FAILED');
    act(() => result.current.clear());
    expect(result.current).toMatchObject({ messages: [], error: null, status: 'idle' });
    expect(result.current.historySize()).toBe(0);
  });

  it('aborts the request on unmount', () => {
    const { client, calls } = deferredClient();
    const { result, unmount } = renderHook(() => useBannerChat({ build: makeBuild(), client }));
    act(() => {
      void result.current.send(QUESTION);
    });
    unmount();
    expect(calls[0].signal.aborted).toBe(true);
  });
});
