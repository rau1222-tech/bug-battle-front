import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { CARD_DEFINITIONS } from '@/constants';
import { BUILTIN_CARDS } from '@/game/catalog';
import { TURN_SECONDS, initMatch, redactFor, type MatchView } from '@/game/onlineEngine';
import { t, translator } from '@/i18n';

type Result = { data: unknown; error: unknown };
type Handler = (payload: { new: Record<string, unknown> }) => void;

const sb = vi.hoisted(() => ({
  results: {} as Record<string, Result[]>,
  eqCalls: [] as { table: string; args: unknown[] }[],
  invoke: vi.fn(),
  rpc: vi.fn(),
  removeChannel: vi.fn(),
  channel: vi.fn(),
  track: vi.fn(),
  presence: {} as Record<string, unknown>,
  handlers: [] as { type: string; filter: Record<string, unknown>; cb: (...args: unknown[]) => void }[],
  subscribeCb: null as ((status: string) => void) | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: (...args: unknown[]) => {
          sb.eqCalls.push({ table, args });
          return q;
        },
        maybeSingle: () => Promise.resolve(sb.results[table]?.shift() ?? { data: null, error: null }),
      };
      return q;
    },
    functions: { invoke: sb.invoke },
    rpc: sb.rpc,
    channel: sb.channel,
    removeChannel: sb.removeChannel,
  },
}));
vi.mock('@/hooks/useCards', () => ({ useCards: () => ({ cards: CARD_DEFINITIONS, loading: false }) }));

import {
  cancelRandomMatch,
  createMatch,
  deleteMatch,
  findRandomMatch,
  joinMatch,
  leaveMatch,
  useOnlineMatch,
  type MatchInfo,
} from '@/hooks/useOnlineMatch';

const deck = ['senior-dev', 'architect', 'mid-dev', 'fullstack', 'devops', 'junior-dev', 'intern', 'pr-aprobado', 'hotfix', 'qa-tester'].map((card_id) => ({
  card_id,
  quantity: 2,
}));
const STATE = initMatch(7, { p1: deck, p2: deck }, { p1: 'Ana', p2: 'Beto' }, BUILTIN_CARDS, 'p1');
const viewFor = (patch: Partial<MatchView> = {}): MatchView => ({ ...redactFor(STATE, 'p1'), turnStartedAt: 0, ...patch });

const MATCH: MatchInfo = { id: 'm1', code: 'ABCD', status: 'active', host_id: 'u1', guest_id: 'u2', host_name: 'Ana', guest_name: 'Beto', winner_id: null };

const queue = (table: string, ...results: Result[]) => {
  (sb.results[table] ??= []).push(...results);
};
const engineOk = (view: MatchView | null, version: number, extra: Record<string, unknown> = {}) => ({ data: { view, version, ...extra }, error: null });
const engineCalls = () => sb.invoke.mock.calls.map((c) => c[1].body);

function fireHandler(type: string, table: string | null, payload: { new: Record<string, unknown> }) {
  const h = sb.handlers.find((x) => x.type === type && (table === null || x.filter.table === table));
  act(() => (h!.cb as Handler)(payload));
}

async function renderMatch(userId = 'u1') {
  const view = renderHook(() => useOnlineMatch('m1', userId));
  await act(async () => sb.subscribeCb!('SUBSCRIBED'));
  return view;
}

beforeEach(() => {
  sb.results = {};
  sb.eqCalls = [];
  sb.handlers = [];
  sb.subscribeCb = null;
  sb.presence = {};
  sb.invoke.mockReset();
  sb.rpc.mockReset().mockResolvedValue({ data: null, error: null });
  sb.removeChannel.mockReset();
  sb.track.mockReset();
  sb.channel.mockReset().mockImplementation(() => {
    const ch = {
      on: (type: string, filter: Record<string, unknown>, cb: (...args: unknown[]) => void) => {
        sb.handlers.push({ type, filter, cb });
        return ch;
      },
      subscribe: (cb: (status: string) => void) => {
        sb.subscribeCb = cb;
        return ch;
      },
      presenceState: () => sb.presence,
      track: sb.track,
    };
    return ch;
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useOnlineMatch loading', () => {
  it('subscribes to the match channel with presence and loads only once subscribed', async () => {
    queue('matches', { data: { ...MATCH, status: 'waiting', guest_id: null, guest_name: null }, error: null });
    const { result } = renderHook(() => useOnlineMatch('m1', 'u1'));
    expect(sb.channel).toHaveBeenCalledWith('match-m1', { config: { presence: { key: 'u1' } } });
    expect(sb.handlers.map((h) => [h.type, h.filter.table ?? h.filter.event])).toEqual([
      ['postgres_changes', 'matches'],
      ['postgres_changes', 'match_views'],
      ['presence', 'sync'],
    ]);
    expect(result.current.match).toBeNull();

    await act(async () => sb.subscribeCb!('SUBSCRIBED'));
    expect(result.current.match?.status).toBe('waiting');
    expect(sb.track).toHaveBeenCalledTimes(1);
    // A waiting match has no game state yet
    expect(result.current.game).toBeNull();
    expect(result.current.opponentName).toBeNull();
    expect(sb.invoke).not.toHaveBeenCalled();
  });

  it('ignores channel statuses other than SUBSCRIBED', async () => {
    renderHook(() => useOnlineMatch('m1', 'u1'));
    await act(async () => sb.subscribeCb!('CHANNEL_ERROR'));
    expect(sb.eqCalls).toEqual([]);
  });

  it('reports a missing match', async () => {
    queue('matches', { data: null, error: null });
    const { result } = await renderMatch();
    expect(result.current.loadError).toBe(t('engine.server.notFound'));
  });

  it('reports a query error', async () => {
    queue('matches', { data: null, error: { message: 'permission denied' } });
    const { result } = await renderMatch();
    expect(result.current.loadError).toBe('permission denied');
  });

  it('shows the stored view right away, then syncs with the engine', async () => {
    queue('matches', { data: MATCH, error: null });
    queue('match_views', { data: { view: viewFor(), version: 3 }, error: null });
    sb.invoke.mockResolvedValue(engineOk(viewFor({ roundTurns: 5 }), 4));
    const { result } = await renderMatch();
    expect(sb.eqCalls).toContainEqual({ table: 'match_views', args: ['match_id', 'm1'] });
    await waitFor(() => expect(result.current.game?.roundTurns).toBe(5));
    expect(sb.invoke).toHaveBeenCalledWith('match-engine', { body: { matchId: 'm1', op: 'state' } });
    expect(result.current.game?.actionKey).toBe(4);
    expect(result.current.opponentName).toBe('Beto');
    expect(result.current.loadError).toBeNull();
  });

  it('keeps the stored view when the engine sync fails', async () => {
    queue('matches', { data: MATCH, error: null });
    queue('match_views', { data: { view: viewFor(), version: 3 }, error: null });
    sb.invoke.mockResolvedValue({ data: null, error: new Error('offline') });
    const { result } = await renderMatch();
    await waitFor(() => expect(sb.invoke).toHaveBeenCalled());
    expect(result.current.game?.actionKey).toBe(3);
    expect(result.current.loadError).toBeNull();
  });

  it('asks the engine to create the state on the first visit', async () => {
    queue('matches', { data: MATCH, error: null });
    sb.invoke.mockResolvedValue(engineOk(viewFor(), 0));
    const { result } = await renderMatch();
    await waitFor(() => expect(result.current.game).not.toBeNull());
    expect(result.current.game!.turn).toBe('player');
  });

  it('shows the translated server error when the first state fails', async () => {
    queue('matches', { data: MATCH, error: null });
    const response = new Response(JSON.stringify({ error: 'No es tu partida', errorMsg: { key: 'error.notYourTurn' } }), { status: 403 });
    sb.invoke.mockResolvedValue({ data: null, error: new FunctionsHttpError(response) });
    const { result } = await renderMatch();
    await waitFor(() => expect(result.current.loadError).toBe(translator().gameMessage({ key: 'error.notYourTurn' })));
  });

  it('keeps the generic error when the error body is not JSON', async () => {
    queue('matches', { data: MATCH, error: null });
    const error = new FunctionsHttpError(new Response('<html>', { status: 500 }));
    sb.invoke.mockResolvedValue({ data: null, error });
    const { result } = await renderMatch();
    await waitFor(() => expect(result.current.loadError).toBe(error.message));
  });

  it('names the host as opponent when playing as guest', async () => {
    queue('matches', { data: MATCH, error: null });
    sb.invoke.mockResolvedValue(engineOk(redactFor(STATE, 'p2'), 1));
    const { result } = await renderMatch('u2');
    await waitFor(() => expect(result.current.game).not.toBeNull());
    expect(result.current.opponentName).toBe('Ana');
    expect(result.current.game!.turn).toBe('bot');
  });
});

describe('useOnlineMatch realtime', () => {
  it('loads the game when the guest joins a waiting match', async () => {
    queue('matches', { data: { ...MATCH, status: 'waiting' }, error: null }, { data: MATCH, error: null });
    sb.invoke.mockResolvedValue(engineOk(viewFor(), 0));
    const { result } = await renderMatch();
    expect(result.current.game).toBeNull();

    fireHandler('postgres_changes', 'matches', { new: { ...MATCH } });
    expect(result.current.match?.status).toBe('active');
    await waitFor(() => expect(result.current.game).not.toBeNull());
  });

  it('accepts only newer views addressed to this player', async () => {
    queue('matches', { data: MATCH, error: null });
    queue('match_views', { data: { view: viewFor(), version: 5 }, error: null });
    sb.invoke.mockReturnValue(new Promise(() => {}));
    const { result } = await renderMatch();
    expect(result.current.game?.actionKey).toBe(5);

    fireHandler('postgres_changes', 'match_views', { new: { player_id: 'u2', view: viewFor({ roundTurns: 9 }), version: 9 } });
    expect(result.current.game?.actionKey).toBe(5);
    fireHandler('postgres_changes', 'match_views', { new: { player_id: 'u1', view: viewFor({ roundTurns: 4 }), version: 4 } });
    expect(result.current.game?.actionKey).toBe(5);
    fireHandler('postgres_changes', 'match_views', { new: { player_id: 'u1', view: viewFor({ roundTurns: 6 }), version: 6 } });
    expect(result.current.game?.actionKey).toBe(6);
    expect(result.current.game?.roundTurns).toBe(6);
  });

  it('tracks whether the opponent is online', async () => {
    queue('matches', { data: { ...MATCH, status: 'waiting' }, error: null });
    const { result } = await renderMatch();
    expect(result.current.opponentOnline).toBeNull();
    sb.presence = { u1: [{}] };
    fireHandler('presence', null, { new: {} });
    expect(result.current.opponentOnline).toBe(false);
    sb.presence = { u1: [{}], u2: [{}] };
    fireHandler('presence', null, { new: {} });
    expect(result.current.opponentOnline).toBe(true);
  });

  it('deletes the match once it is finished', async () => {
    queue('matches', { data: { ...MATCH, status: 'waiting' }, error: null });
    await renderMatch();
    expect(sb.rpc).not.toHaveBeenCalled();
    fireHandler('postgres_changes', 'matches', { new: { ...MATCH, status: 'finished', winner_id: 'u1' } });
    await waitFor(() => expect(sb.rpc).toHaveBeenCalledWith('delete_match', { p_match_id: 'm1' }));
  });

  it('removes the channel on unmount', async () => {
    queue('matches', { data: { ...MATCH, status: 'waiting' }, error: null });
    const { unmount } = await renderMatch();
    unmount();
    expect(sb.removeChannel).toHaveBeenCalledTimes(1);
  });
});

describe('useOnlineMatch actions', () => {
  async function activeMatch() {
    queue('matches', { data: MATCH, error: null });
    queue('match_views', { data: { view: viewFor(), version: 1 }, error: null });
    sb.invoke.mockReturnValueOnce(new Promise(() => {}));
    const view = await renderMatch();
    return view;
  }

  it('sends actions in order, is busy meanwhile and applies the returned view', async () => {
    const { result } = await activeMatch();
    const resolvers: ((v: unknown) => void)[] = [];
    sb.invoke.mockImplementation(() => new Promise((r) => resolvers.push(r)));

    act(() => {
      result.current.game!.playerAttackBug('p1-1');
      result.current.game!.skipTurn();
    });
    expect(result.current.game!.busy).toBe(true);
    await waitFor(() => expect(resolvers).toHaveLength(1));
    // The second action waits for the first one
    expect(engineCalls().slice(1)).toEqual([{ matchId: 'm1', op: 'action', action: { type: 'ATTACK_BUG', cardId: 'p1-1' } }]);

    await act(async () => resolvers[0](engineOk(viewFor({ roundTurns: 1 }), 2)));
    await waitFor(() => expect(resolvers).toHaveLength(2));
    expect(engineCalls()[2]).toEqual({ matchId: 'm1', op: 'action', action: { type: 'END_TURN' } });
    expect(result.current.game!.busy).toBe(true);

    await act(async () => resolvers[1](engineOk(viewFor({ roundTurns: 2 }), 3)));
    await waitFor(() => expect(result.current.game!.busy).toBe(false));
    expect(result.current.game!.actionKey).toBe(3);
    expect(result.current.game!.roundTurns).toBe(2);
  });

  it('shows a rule error returned by the engine', async () => {
    const { result } = await activeMatch();
    sb.invoke.mockResolvedValue(engineOk(null, 1, { error: 'No es tu turno', errorMsg: { key: 'error.notYourTurn' } }));
    act(() => result.current.game!.skipTurn());
    await waitFor(() => expect(result.current.game!.message).toBe('⚠️ No es tu turno'));
    expect(result.current.game!.busy).toBe(false);
  });

  it('shows connection errors and keeps working afterwards', async () => {
    const { result } = await activeMatch();
    sb.invoke.mockResolvedValueOnce({ data: null, error: new Error('Failed to send a request') });
    act(() => result.current.game!.skipTurn());
    await waitFor(() => expect(result.current.game!.message).toBe('⚠️ Failed to send a request'));

    sb.invoke.mockResolvedValueOnce(engineOk(viewFor(), 2));
    act(() => result.current.game!.skipTurn());
    await waitFor(() => expect(result.current.game!.actionKey).toBe(2));
    expect(result.current.game!.message).not.toMatch(/^⚠️/);
  });

  it('claims a timeout once the turn deadline has passed', async () => {
    const started = Date.now() - TURN_SECONDS * 1000 - 5000;
    queue('matches', { data: MATCH, error: null });
    queue('match_views', { data: { view: viewFor({ turnStartedAt: started }), version: 1 }, error: null });
    let resolveTimeout!: (v: unknown) => void;
    sb.invoke.mockImplementation((_fn: string, { body }: { body: { op: string } }) =>
      body.op === 'timeout' ? new Promise((r) => (resolveTimeout = r)) : Promise.resolve(engineOk(null, 0, { serverNow: Date.now() })),
    );
    const { result } = await renderMatch();
    await waitFor(() => expect(engineCalls()).toContainEqual({ matchId: 'm1', op: 'timeout' }), { timeout: 3000 });
    expect(result.current.game!.turnDeadline).toBeLessThan(Date.now());
    await act(async () => resolveTimeout(engineOk(viewFor({ turnStartedAt: Date.now() }), 2)));
    expect(result.current.game!.actionKey).toBe(2);
    expect(result.current.game!.turnDeadline).toBeGreaterThan(Date.now());
  });

  it('has no deadline when the game is over', async () => {
    queue('matches', { data: MATCH, error: null });
    queue('match_views', { data: { view: viewFor({ turnStartedAt: Date.now(), gamePhase: 'game-over' }), version: 1 }, error: null });
    sb.invoke.mockReturnValue(new Promise(() => {}));
    const { result } = await renderMatch();
    expect(result.current.game!.turnDeadline).toBeNull();
  });
});

describe('match RPC helpers', () => {
  it('create, join, leave and find call their RPCs', async () => {
    sb.rpc
      .mockResolvedValueOnce({ data: { id: 'm1', code: 'ABCD' }, error: null })
      .mockResolvedValueOnce({ data: 'm1', error: null })
      .mockResolvedValueOnce({ data: 'abandoned', error: null })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: 'm9', error: null });
    await expect(createMatch('d1')).resolves.toEqual({ id: 'm1', code: 'ABCD' });
    await expect(joinMatch('ABCD', 'd1')).resolves.toBe('m1');
    await expect(leaveMatch('m1')).resolves.toBe('abandoned');
    await expect(findRandomMatch('d1')).resolves.toBeNull();
    await expect(cancelRandomMatch()).resolves.toBe('m9');
    expect(sb.rpc.mock.calls).toEqual([
      ['create_match', { p_deck_id: 'd1' }],
      ['join_match', { p_code: 'ABCD', p_deck_id: 'd1' }],
      ['leave_match', { p_match_id: 'm1' }],
      ['find_random_match', { p_deck_id: 'd1' }],
      ['cancel_random_match'],
    ]);
  });

  it('throws RPC errors', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { message: 'Código no válido' } });
    await expect(createMatch('d1')).rejects.toThrow('Código no válido');
    await expect(joinMatch('X', 'd1')).rejects.toThrow('Código no válido');
    await expect(leaveMatch('m1')).rejects.toThrow('Código no válido');
    await expect(findRandomMatch('d1')).rejects.toThrow('Código no válido');
    await expect(cancelRandomMatch()).rejects.toThrow('Código no válido');
  });

  it('only logs delete errors', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { message: 'gone' } });
    await expect(deleteMatch('m1')).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledWith('Failed to delete match:', 'gone');
  });
});
