import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DECK_SIZE, MAX_COPIES } from '@/constants';
import { t } from '@/i18n';

type Result = { data: unknown; error: unknown };

const sb = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  /** Queued results per table; each awaited query consumes one. */
  results: {} as Record<string, Result[]>,
  calls: [] as { table: string; method: string; args: unknown[] }[],
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: sb.from, rpc: sb.rpc } }));

import {
  deckDisplayName,
  deleteDeckRecord,
  duplicateDeck,
  getActiveDeckId,
  saveDeckRecord,
  setActiveDeckId,
  useDecks,
  type DeckSummary,
} from '@/hooks/useDecks';

function builder(table: string) {
  const next = () => Promise.resolve(sb.results[table]?.shift() ?? { data: [], error: null });
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'or', 'order', 'in', 'update', 'delete']) {
    q[m] = vi.fn((...args: unknown[]) => {
      sb.calls.push({ table, method: m, args });
      return q;
    });
  }
  q.single = vi.fn(next);
  q.then = (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => next().then(res, rej);
  return q;
}

const queue = (table: string, ...results: Result[]) => {
  (sb.results[table] ??= []).push(...results);
};

const deckRow = (id: string, patch: Record<string, unknown> = {}) => ({ id, name: `Deck ${id}`, cover_emoji: '🐛', is_preset: false, user_id: 'u1', ...patch });
const twentyCards = Array.from({ length: 10 }, (_, i) => ({ card_id: `c${i}`, quantity: 2 }));

beforeEach(() => {
  sb.results = {};
  sb.calls = [];
  sb.from.mockReset().mockImplementation((table: string) => builder(table));
  sb.rpc.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('useDecks', () => {
  it('loads presets and the user decks with counts by card type', async () => {
    queue('decks', { data: [deckRow('p1', { is_preset: true, user_id: null }), deckRow('d1')], error: null });
    queue('deck_cards', {
      data: [
        { deck_id: 'd1', card_id: 'senior-dev', quantity: 2, cards: { tipo: 'programador' } },
        { deck_id: 'd1', card_id: 'qa-tester', quantity: 1, cards: { tipo: 'qa' } },
        { deck_id: 'd1', card_id: 'custom', quantity: 2, cards: { tipo: 'consumible' } },
        { deck_id: 'd1', card_id: 'hotfix', quantity: 1, cards: null },
      ],
      error: null,
    });
    const { result } = renderHook(() => useDecks('u1'));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(sb.calls).toContainEqual({ table: 'decks', method: 'or', args: ['is_preset.eq.true,user_id.eq.u1'] });
    expect(sb.calls).toContainEqual({ table: 'deck_cards', method: 'in', args: ['deck_id', ['p1', 'd1']] });
    expect(result.current.error).toBeNull();
    const [preset, mine] = result.current.decks;
    expect(preset).toMatchObject({ id: 'p1', cards: [], total: 0 });
    // hotfix has no remote type, so the built-in definition (consumible) is used
    expect(mine).toMatchObject({ id: 'd1', total: 6, programadores: 2, qas: 1, consumibles: 3 });
    expect(mine.cards).toEqual([
      { card_id: 'senior-dev', quantity: 2 },
      { card_id: 'qa-tester', quantity: 1 },
      { card_id: 'custom', quantity: 2 },
      { card_id: 'hotfix', quantity: 1 },
    ]);
  });

  it('only asks for presets without a user', async () => {
    queue('decks', { data: [deckRow('p1', { is_preset: true })], error: null });
    const { result } = renderHook(() => useDecks(null));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(sb.calls).toContainEqual({ table: 'decks', method: 'eq', args: ['is_preset', true] });
    expect(sb.calls.some((c) => c.method === 'or')).toBe(false);
  });

  it('falls back to the 4 offline presets (20 cards each) when there are no decks', async () => {
    queue('decks', { data: [], error: null });
    const { result } = renderHook(() => useDecks('u1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.decks).toHaveLength(4);
    expect(result.current.decks.every((d) => d.is_preset && d.total === DECK_SIZE)).toBe(true);
    expect(result.current.error).toBeNull();
    expect(sb.from).not.toHaveBeenCalledWith('deck_cards');
  });

  it('falls back to offline presets with an error message when the query fails', async () => {
    queue('decks', { data: null, error: { message: 'Failed to fetch' } });
    const { result } = renderHook(() => useDecks('u1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Failed to fetch');
    expect(result.current.decks).toHaveLength(4);
  });

  it('also falls back when loading the deck cards fails', async () => {
    queue('decks', { data: [deckRow('d1')], error: null });
    queue('deck_cards', { data: null, error: new Error('cards down') });
    const { result } = renderHook(() => useDecks('u1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('cards down');
    expect(result.current.decks.map((d) => d.is_preset)).toEqual([true, true, true, true]);
  });

  it('refreshes on demand', async () => {
    queue('decks', { data: [deckRow('d1')], error: null }, { data: [deckRow('d1'), deckRow('d2')], error: null });
    const { result } = renderHook(() => useDecks('u1'));
    await waitFor(() => expect(result.current.decks).toHaveLength(1));
    await act(() => result.current.refresh());
    expect(result.current.decks.map((d) => d.id)).toEqual(['d1', 'd2']);
  });

  it('ignores a stale response when the user changes mid-request', async () => {
    let releaseFirst!: (v: Result) => void;
    sb.from.mockImplementationOnce((table: string) => {
      const q = builder(table);
      q.then = (res: (v: Result) => unknown) => new Promise<Result>((r) => (releaseFirst = r)).then(res);
      return q;
    });
    queue('decks', { data: [deckRow('d2', { user_id: 'u2' })], error: null });
    const { result, rerender } = renderHook(({ id }) => useDecks(id), { initialProps: { id: 'u1' } });
    rerender({ id: 'u2' });
    await waitFor(() => expect(result.current.decks.map((d) => d.id)).toEqual(['d2']));

    await act(async () => releaseFirst({ data: [deckRow('old')], error: null }));
    expect(result.current.decks.map((d) => d.id)).toEqual(['d2']);
    expect(result.current.loading).toBe(false);
  });
});

describe('active deck', () => {
  it('reads the active deck id, or null without user or on error', async () => {
    queue('players', { data: { active_deck_id: 'd7' }, error: null }, { data: null, error: { message: 'x' } });
    await expect(getActiveDeckId('u1')).resolves.toBe('d7');
    await expect(getActiveDeckId('u1')).resolves.toBeNull();
    await expect(getActiveDeckId(null)).resolves.toBeNull();
    expect(sb.from).toHaveBeenCalledTimes(2);
  });

  it('sets the active deck id', async () => {
    queue('players', { data: [{ id: 'u1' }], error: null });
    await setActiveDeckId('u1', 'd3');
    expect(sb.calls).toContainEqual({ table: 'players', method: 'update', args: [{ active_deck_id: 'd3' }] });
    expect(sb.calls).toContainEqual({ table: 'players', method: 'eq', args: ['id', 'u1'] });
  });

  it('fails when the player row is missing or the update errors, and skips without user', async () => {
    queue('players', { data: [], error: null }, { data: null, error: { message: 'rls' } });
    await expect(setActiveDeckId('u1', 'd3')).rejects.toThrow(t('decks.playerMissing'));
    await expect(setActiveDeckId('u1', 'd3')).rejects.toThrow('rls');
    await expect(setActiveDeckId(undefined, 'd3')).resolves.toBeUndefined();
  });
});

describe('deck records', () => {
  it('saves a valid deck through the save_deck RPC', async () => {
    sb.rpc.mockResolvedValue({ data: 'new-id', error: null });
    await expect(saveDeckRecord(null, 'Mi mazo', '⚔️', twentyCards)).resolves.toBe('new-id');
    expect(sb.rpc).toHaveBeenCalledWith('save_deck', { p_deck_id: null, p_name: 'Mi mazo', p_cover_emoji: '⚔️', p_cards: twentyCards });
  });

  it('validates size and copies before calling the server', async () => {
    await expect(saveDeckRecord(null, 'x', 'x', twentyCards.slice(1))).rejects.toThrow(t('decks.deckSizeError', { size: DECK_SIZE }));
    const tooMany = [{ card_id: 'a', quantity: MAX_COPIES + 1 }, ...twentyCards.slice(0, 8), { card_id: 'b', quantity: 20 - 16 - (MAX_COPIES + 1) }];
    expect(tooMany.reduce((a, c) => a + c.quantity, 0)).toBe(DECK_SIZE);
    await expect(saveDeckRecord(null, 'x', 'x', tooMany)).rejects.toThrow(t('decks.maxCopies', { max: MAX_COPIES }));
    expect(sb.rpc).not.toHaveBeenCalled();
  });

  it('surfaces server errors', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { message: 'not owner' } });
    await expect(saveDeckRecord('d1', 'x', 'x', twentyCards)).rejects.toThrow('not owner');
  });

  it('deletes a deck', async () => {
    queue('decks', { data: null, error: null }, { data: null, error: { message: 'nope' } });
    await deleteDeckRecord('d1');
    expect(sb.calls).toContainEqual({ table: 'decks', method: 'eq', args: ['id', 'd1'] });
    await expect(deleteDeckRecord('d1')).rejects.toThrow('nope');
  });

  it('duplicates a deck with a translated copy name', async () => {
    sb.rpc.mockResolvedValue({ data: 'copy-id', error: null });
    const source = { id: '00000000-0000-4000-8000-000000000001', name: 'Ataque Frontal', is_preset: true, cover_emoji: '⚔️', cards: twentyCards } as DeckSummary;
    await expect(duplicateDeck(source)).resolves.toBe('copy-id');
    expect(sb.rpc.mock.calls[0][1]).toMatchObject({ p_deck_id: null, p_name: t('decks.copyName', { name: deckDisplayName(source) }).slice(0, 40), p_cards: twentyCards });
    await duplicateDeck(source, 'Otro');
    expect(sb.rpc.mock.calls[1][1].p_name).toBe('Otro');
  });

  it('shows preset names translated and user deck names as-is', () => {
    expect(deckDisplayName({ id: '00000000-0000-4000-8000-000000000002', name: 'raw', is_preset: true })).toBe(t('decks.preset.defense'));
    expect(deckDisplayName({ id: '00000000-0000-4000-8000-000000000002', name: 'Mío', is_preset: false })).toBe('Mío');
    expect(deckDisplayName({ id: 'other', name: 'Preset raro', is_preset: true })).toBe('Preset raro');
  });
});
