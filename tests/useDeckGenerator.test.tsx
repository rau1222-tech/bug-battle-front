import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_DEFINITIONS } from '@/constants';
import type { DeckGenerateRequest, DeckGenerateResponse } from '@/game/deckGenerator/contract';
import type { DeckModelClient } from '@/game/deckGenerator/generation';
import type { Collection } from '@/hooks/useCollection';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

import { isGeneratorBusy, useDeckGenerator, type DeckGeneratorStatus } from '@/hooks/useDeckGenerator';

const FULL: Collection = Object.fromEntries(CARD_DEFINITIONS.map((c) => [c.id, 2]));
const VALID = CARD_DEFINITIONS.slice(0, 10).map((c) => ({ id: c.id, quantity: 2 }));
const response = (cards = VALID): DeckGenerateResponse => ({
  result: { strategy: 'balanced', cards, explanation: 'x' },
  meta: { model: 'qwen', seed: 1, temperature: 0.3, durationMs: 5 },
});

function setup(opts: { client?: DeckModelClient; loadCollection?: (id: string) => Promise<Collection> } = {}) {
  const client = vi.fn<DeckModelClient>(opts.client ?? (async () => response()));
  const loadCollection = vi.fn(opts.loadCollection ?? (async () => FULL));
  const view = renderHook(() => useDeckGenerator({ userId: 'u1', cards: CARD_DEFINITIONS, language: 'es', client, loadCollection }));
  return { ...view, client, loadCollection };
}

beforeEach(() => {
  vi.spyOn(console, 'debug').mockImplementation(() => {});
});

describe('useDeckGenerator', () => {
  it('flags busy statuses', () => {
    expect(['generating', 'validating', 'repairing', 'fallback'].every((s) => isGeneratorBusy(s as DeckGeneratorStatus))).toBe(true);
    expect(['idle', 'selecting', 'success', 'error', 'cancelled'].some((s) => isGeneratorBusy(s as DeckGeneratorStatus))).toBe(false);
  });

  it('opens the selector and resets', () => {
    const { result } = setup();
    expect(result.current).toMatchObject({ status: 'idle', error: null, busy: false });
    act(() => result.current.select());
    expect(result.current.status).toBe('selecting');
    act(() => result.current.reset());
    expect(result.current.status).toBe('idle');
  });

  it('generates a valid AI deck going through generating and validating', async () => {
    const { result, client, loadCollection } = setup();
    let outcome: Awaited<ReturnType<typeof result.current.generate>> = null;
    await act(async () => {
      outcome = await result.current.generate('aggressive', { seed: 7 });
    });
    expect(loadCollection).toHaveBeenCalledWith('u1');
    const request = client.mock.calls[0][0] as DeckGenerateRequest;
    expect(request).toMatchObject({ strategy: 'aggressive', seed: 7, deckSize: 20, maxCopies: 2 });
    expect(outcome).toMatchObject({ ok: true, source: 'ai', seed: 7, cards: VALID, model: 'qwen' });
    expect(result.current).toMatchObject({ status: 'success', error: null, busy: false });
  });

  it('stays in the generating phase while the model answers', async () => {
    let resolve!: (r: DeckGenerateResponse) => void;
    const { result } = setup({ client: () => new Promise((r) => (resolve = r)) });
    let pending!: Promise<unknown>;
    act(() => {
      pending = result.current.generate('balanced');
    });
    await waitFor(() => expect(resolve).toBeDefined());
    expect(result.current).toMatchObject({ status: 'generating', busy: true });
    await act(async () => {
      resolve(response());
      await pending;
    });
    expect(result.current).toMatchObject({ status: 'success', busy: false });
  });

  it('repairs an invalid proposal', async () => {
    const { result } = setup({ client: async () => response([...VALID.slice(0, 9), { id: 'nope', quantity: 2 }]) });
    let outcome: Awaited<ReturnType<typeof result.current.generate>> = null;
    await act(async () => {
      outcome = await result.current.generate('balanced', { seed: 3 });
    });
    expect(outcome).toMatchObject({ ok: true, source: 'ai_repaired' });
  });

  it('uses the backup generator without calling the model when asked', async () => {
    const { result, client } = setup();
    let outcome: Awaited<ReturnType<typeof result.current.generate>> = null;
    await act(async () => {
      outcome = await result.current.generate('defensive', { seed: 5, useModel: false });
    });
    expect(client).not.toHaveBeenCalled();
    expect(outcome).toMatchObject({ ok: true, source: 'fallback', fallbackReason: 'USER_CHOSE_FALLBACK' });
  });

  it('falls back when the model is unavailable', async () => {
    const { result } = setup({ client: async () => Promise.reject(Object.assign(new Error('down'), { code: 'OLLAMA_UNAVAILABLE' })) });
    let outcome: Awaited<ReturnType<typeof result.current.generate>> = null;
    await act(async () => {
      outcome = await result.current.generate('balanced');
    });
    expect(outcome).toMatchObject({ ok: true, source: 'fallback', fallbackReason: 'OLLAMA_UNAVAILABLE' });
  });

  it('reports a collection loading error', async () => {
    const { result, client } = setup({ loadCollection: async () => Promise.reject(new Error('db')) });
    let outcome: unknown = 'unset';
    await act(async () => {
      outcome = await result.current.generate('balanced');
    });
    expect(outcome).toBeNull();
    expect(client).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ status: 'error', error: { code: 'COLLECTION_ERROR' } });
  });

  it('reports an insufficient collection', async () => {
    const { result, client } = setup({ loadCollection: async () => ({ [CARD_DEFINITIONS[0].id]: 2, [CARD_DEFINITIONS[1].id]: 1 }) });
    await act(async () => {
      await result.current.generate('balanced');
    });
    expect(client).not.toHaveBeenCalled();
    expect(result.current.status).toBe('error');
    expect(result.current.error).toMatchObject({ code: 'INSUFFICIENT_COLLECTION', available: 3, required: 20 });
  });

  it('ignores a second generate and select while busy', async () => {
    let release!: (c: Collection) => void;
    const { result, loadCollection } = setup({ loadCollection: () => new Promise((r) => (release = r)) });
    let first!: Promise<unknown>;
    act(() => {
      first = result.current.generate('balanced');
    });
    expect(result.current).toMatchObject({ status: 'generating', busy: true });
    let second: unknown = 'unset';
    await act(async () => {
      second = await result.current.generate('balanced');
    });
    act(() => result.current.select());
    expect(second).toBeNull();
    expect(result.current.status).toBe('generating');
    expect(loadCollection).toHaveBeenCalledTimes(1);
    await act(async () => {
      release(FULL);
      await first;
    });
    expect(result.current.status).toBe('success');
  });

  it('cancels a running generation, aborting the model request and ignoring its answer', async () => {
    let signal!: AbortSignal;
    let resolve!: (r: DeckGenerateResponse) => void;
    const { result } = setup({
      client: (_req, s) => {
        signal = s;
        return new Promise((r) => (resolve = r));
      },
    });
    let pending!: Promise<unknown>;
    act(() => {
      pending = result.current.generate('balanced');
    });
    await waitFor(() => expect(signal).toBeDefined());
    act(() => result.current.cancel());
    expect(signal.aborted).toBe(true);
    expect(result.current).toMatchObject({ status: 'cancelled', busy: false });
    await act(async () => {
      resolve(response());
      expect(await pending).toBeNull();
    });
    expect(result.current.status).toBe('cancelled');
  });

  it('reset during a generation cancels it and goes back to idle', async () => {
    let release!: (c: Collection) => void;
    const { result, client } = setup({ loadCollection: () => new Promise((r) => (release = r)) });
    let pending!: Promise<unknown>;
    act(() => {
      pending = result.current.generate('balanced');
    });
    act(() => result.current.reset());
    expect(result.current.status).toBe('idle');
    await act(async () => {
      release(FULL);
      expect(await pending).toBeNull();
    });
    expect(client).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
  });

  it('aborts on unmount and resolves to null', async () => {
    let signal!: AbortSignal;
    let resolve!: (r: DeckGenerateResponse) => void;
    const { result, unmount } = setup({
      client: (_req, s) => {
        signal = s;
        return new Promise((r) => (resolve = r));
      },
    });
    let pending!: Promise<unknown>;
    act(() => {
      pending = result.current.generate('balanced');
    });
    await waitFor(() => expect(signal).toBeDefined());
    unmount();
    expect(signal.aborted).toBe(true);
    resolve(response());
    await expect(pending).resolves.toBeNull();
  });
});
