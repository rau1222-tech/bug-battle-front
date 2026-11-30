import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Result = { data: unknown; error: unknown };

const sb = vi.hoisted(() => ({
  results: {} as Record<string, Result[]>,
  eqCalls: [] as { table: string; args: unknown[] }[],
  rpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const next = () => Promise.resolve(sb.results[table]?.shift() ?? { data: null, error: null });
      const q = {
        select: () => q,
        eq: (...args: unknown[]) => {
          sb.eqCalls.push({ table, args });
          return q;
        },
        single: next,
        then: (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => next().then(res, rej),
      };
      return q;
    },
    rpc: sb.rpc,
  },
}));

import { fetchCollection, useCollection } from '@/hooks/useCollection';

const queue = (table: string, ...results: Result[]) => {
  (sb.results[table] ??= []).push(...results);
};

beforeEach(() => {
  sb.results = {};
  sb.eqCalls = [];
  sb.rpc.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('fetchCollection', () => {
  it('returns owned cards, skipping zero quantities', async () => {
    queue('player_collection', {
      data: [
        { card_id: 'a', quantity: 2 },
        { card_id: 'b', quantity: 0 },
        { card_id: 'c', quantity: 1 },
      ],
      error: null,
    });
    await expect(fetchCollection('u1')).resolves.toEqual({ a: 2, c: 1 });
    expect(sb.eqCalls).toEqual([{ table: 'player_collection', args: ['player_id', 'u1'] }]);
  });

  it('throws query errors', async () => {
    queue('player_collection', { data: null, error: { message: 'rls' } });
    await expect(fetchCollection('u1')).rejects.toThrow('rls');
  });
});

describe('useCollection', () => {
  it('is empty and not loading without a user', () => {
    const { result } = renderHook(() => useCollection(null));
    expect(result.current).toMatchObject({ collection: {}, coins: 0, loading: false, error: null });
    expect(sb.eqCalls).toEqual([]);
  });

  it('loads the collection and the gold', async () => {
    queue('players', { data: { gold: 320 }, error: null });
    queue('player_collection', { data: [{ card_id: 'hotfix', quantity: 2 }], error: null });
    const { result } = renderHook(() => useCollection('u1'));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ collection: { hotfix: 2 }, coins: 320, error: null });
    expect(sb.eqCalls).toContainEqual({ table: 'players', args: ['id', 'u1'] });
  });

  it('reports errors loading the player', async () => {
    queue('players', { data: null, error: { message: 'no player' } });
    queue('player_collection', { data: [], error: null });
    const { result } = renderHook(() => useCollection('u1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('no player');
    expect(result.current.coins).toBe(0);
  });

  it('reports errors loading the collection', async () => {
    queue('players', { data: { gold: 1 }, error: null });
    queue('player_collection', { data: null, error: { message: 'collection down' } });
    const { result } = renderHook(() => useCollection('u1'));
    await waitFor(() => expect(result.current.error).toBe('collection down'));
  });

  it('refreshes on demand', async () => {
    queue('players', { data: { gold: 10 }, error: null }, { data: { gold: 20 }, error: null });
    queue('player_collection', { data: [], error: null }, { data: [{ card_id: 'a', quantity: 1 }], error: null });
    const { result } = renderHook(() => useCollection('u1'));
    await waitFor(() => expect(result.current.coins).toBe(10));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.coins).toBe(20));
    expect(result.current.collection).toEqual({ a: 1 });
  });

  it('resets when the user signs out', async () => {
    queue('players', { data: { gold: 10 }, error: null });
    queue('player_collection', { data: [{ card_id: 'a', quantity: 1 }], error: null });
    const { result, rerender } = renderHook(({ id }) => useCollection(id), { initialProps: { id: 'u1' as string | null } });
    await waitFor(() => expect(result.current.coins).toBe(10));
    rerender({ id: null });
    expect(result.current).toMatchObject({ collection: {}, coins: 0, loading: false });
  });

  describe('buyPack', () => {
    async function loaded() {
      queue('players', { data: { gold: 500 }, error: null });
      queue('player_collection', { data: [{ card_id: 'a', quantity: 1 }, { card_id: 'b', quantity: 2 }], error: null });
      const view = renderHook(() => useCollection('u1'));
      await waitFor(() => expect(view.result.current.loading).toBe(false));
      return view;
    }

    it('adds new cards, converts duplicates into gold and updates the balance', async () => {
      const { result } = await loaded();
      sb.rpc.mockResolvedValue({
        data: {
          gold: 420,
          results: [
            { card_id: 'a', repetida: false, oro: 0 },
            { card_id: 'b', repetida: true, oro: 20 },
            { card_id: 'c', repetida: false, oro: 0 },
          ],
        },
        error: null,
      });
      let pulls;
      await act(async () => {
        pulls = await result.current.buyPack('banner-1');
      });
      expect(sb.rpc).toHaveBeenCalledWith('open_banner_pack', { p_banner_id: 'banner-1' });
      expect(pulls).toEqual([
        { cardId: 'a', repetida: false, oro: 0 },
        { cardId: 'b', repetida: true, oro: 20 },
        { cardId: 'c', repetida: false, oro: 0 },
      ]);
      expect(result.current.coins).toBe(420);
      expect(result.current.collection).toEqual({ a: 2, b: 2, c: 1 });
    });

    it('supports the older response with only card ids', async () => {
      const { result } = await loaded();
      sb.rpc.mockResolvedValue({ data: { gold: 400, cards: ['c', 'c'] }, error: null });
      let pulls;
      await act(async () => {
        pulls = await result.current.buyPack('banner-1');
      });
      expect(pulls).toEqual([
        { cardId: 'c', repetida: false, oro: 0 },
        { cardId: 'c', repetida: false, oro: 0 },
      ]);
      expect(result.current.collection.c).toBe(2);
      expect(result.current.coins).toBe(400);
    });

    it('throws server errors without changing the collection', async () => {
      const { result } = await loaded();
      sb.rpc.mockResolvedValue({ data: null, error: { message: 'Oro insuficiente' } });
      await expect(result.current.buyPack('banner-1')).rejects.toThrow('Oro insuficiente');
      expect(result.current).toMatchObject({ coins: 500, collection: { a: 1, b: 2 } });
    });
  });
});
