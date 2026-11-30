import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TURN_SECONDS,
  initMatch,
  redactFor,
  type CardRow,
  type CardSkillRow,
  type MatchState,
} from '../supabase/functions/_shared/engine';
import { BUILTIN_CARDS } from '@/game/catalog';

type Handler = (req: Request) => Promise<Response>;
type Result = { data?: unknown; error?: unknown };

interface Query {
  table: string;
  op: 'select' | 'upsert' | 'update';
  columns?: string;
  payload?: unknown;
  options?: unknown;
  filters: [string, string, unknown][];
}

const MATCH_ID = '11111111-2222-4333-8444-555555555555';
const HOST = 'host-user';
const GUEST = 'guest-user';

const deckA = ['senior-dev', 'architect', 'mid-dev', 'fullstack', 'devops', 'junior-dev', 'intern', 'pr-aprobado', 'hotfix', 'qa-tester']
  .map((card_id) => ({ card_id, quantity: 2 }));
const deckB = ['qa-lead', 'qa-tester', 'senior-dev', 'architect', 'mid-dev', 'fullstack', 'devops', 'cafe-maquina', 'junior-dev', 'intern']
  .map((card_id) => ({ card_id, quantity: 2 }));

const matchRow = (patch: Record<string, unknown> = {}) => ({
  id: MATCH_ID,
  status: 'active',
  host_id: HOST,
  guest_id: GUEST,
  host_name: 'Ana',
  guest_name: 'Beto',
  host_deck: deckA,
  guest_deck: deckB,
  ...patch,
});

const freshState = (patch: Partial<MatchState> = {}): MatchState => ({
  ...initMatch(42, { p1: deckA, p2: deckB }, { p1: 'Ana', p2: 'Beto' }, BUILTIN_CARDS, 'p1'),
  turnStartedAt: Date.now(),
  ...patch,
});

const cardRows: CardRow[] = Object.values(BUILTIN_CARDS).map((c) => ({
  id: c.id,
  nombre: c.nombre,
  tipo: c.tipo,
  potencia: c.potencia ?? null,
  coste: c.coste,
  ataque_coste: c.ataqueCoste ?? null,
  cordura_max: c.corduraMax ?? null,
  descripcion: c.descripcion,
}));
const skillRows: CardSkillRow[] = Object.values(BUILTIN_CARDS).flatMap((c) =>
  c.habilidades.map(([skill_id, potencia, coste, duracion], orden) => ({ card_id: c.id, skill_id, potencia, coste, duracion, orden })),
);

// ── Fake Supabase client ──────────────────────────────────────────────

let queries: Query[] = [];
let respond: (q: Query) => Result = () => ({ data: null, error: null });
const getUser = vi.fn();
const rpc = vi.fn();
const createClient = vi.fn();

function builder(table: string) {
  const q: Query = { table, op: 'select', filters: [] };
  const run = () => {
    queries.push(q);
    return Promise.resolve({ data: null, error: null, ...respond(q) });
  };
  const b = {
    select: (columns: string) => {
      if (q.op === 'select') q.columns = columns;
      return b;
    },
    eq: (k: string, v: unknown) => (q.filters.push(['eq', k, v]), b),
    in: (k: string, v: unknown) => (q.filters.push(['in', k, v]), b),
    upsert: (payload: unknown, options?: unknown) => Object.assign(q, { op: 'upsert', payload, options }) && b,
    update: (payload: unknown) => Object.assign(q, { op: 'update', payload }) && b,
    maybeSingle: run,
    then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => run().then(res, rej),
  };
  return b;
}

vi.mock('@supabase/supabase-js', () => ({ createClient: (...args: unknown[]) => createClient(...args) }));

/** Configures the tables: `match` row, a queue of `match_states` rows and optional overrides. */
function setupDb({
  match = matchRow() as unknown,
  states = [] as (Result | { state: MatchState; version: number } | null)[],
  overrides = {} as Record<string, (q: Query) => Result | undefined>,
} = {}) {
  respond = (q) => {
    const custom = overrides[`${q.table}:${q.op}`]?.(q);
    if (custom) return custom;
    if (q.table === 'matches' && q.op === 'select') return { data: match };
    if (q.table === 'match_states' && q.op === 'select') {
      const next = states.length > 1 ? states.shift() : states[0];
      return next && typeof next === 'object' && ('data' in next || 'error' in next) ? (next as Result) : { data: next ?? null };
    }
    if (q.table === 'cards') return { data: cardRows };
    if (q.table === 'card_skills') return { data: skillRows };
    return { data: null, error: null };
  };
}

let handler: Handler;
const originalDeno = (globalThis as { Deno?: unknown }).Deno;
const env: Record<string, string> = { SUPABASE_URL: 'https://project.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key' };

beforeAll(async () => {
  (globalThis as { Deno?: unknown }).Deno = {
    serve: vi.fn((h: Handler) => {
      handler = h;
    }),
    env: { get: (k: string) => env[k] },
  };
  const modulePath = '../supabase/functions/match-engine/index.ts';
  await import(/* @vite-ignore */ modulePath);
});

afterAll(() => {
  (globalThis as { Deno?: unknown }).Deno = originalDeno;
});

beforeEach(() => {
  queries = [];
  getUser.mockReset().mockResolvedValue({ data: { user: { id: HOST } } });
  rpc.mockReset().mockResolvedValue({ data: 'active', error: null });
  createClient.mockReset().mockImplementation(() => ({ auth: { getUser }, from: builder, rpc }));
  setupDb();
});

const post = (body: unknown, headers: Record<string, string> = { Authorization: 'Bearer token-123' }) =>
  handler(new Request('https://fn.local/match-engine', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- response bodies are asserted dynamically
const read = async (res: Response) => (await res.json()) as Record<string, any>;

describe('match-engine edge function', () => {
  it('registers a handler with Deno.serve', () => {
    expect(handler).toBeTypeOf('function');
  });

  it('answers CORS preflight requests', async () => {
    const res = await handler(new Request('https://fn.local/match-engine', { method: 'OPTIONS' }));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ok');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
    expect(createClient).not.toHaveBeenCalled();
  });

  it('rejects methods other than POST', async () => {
    const res = await handler(new Request('https://fn.local/match-engine', { method: 'GET' }));
    expect(res.status).toBe(405);
    const body = await read(res);
    expect(body.errorMsg).toEqual({ key: 'server.methodNotAllowed' });
    expect(body.serverNow).toBeTypeOf('number');
    expect(res.headers.get('Content-Type')).toBe('application/json');
  });

  it('creates a service-role client and validates the bearer token', async () => {
    setupDb({ states: [{ state: freshState(), version: 0 }] });
    await post({ matchId: MATCH_ID });
    expect(createClient).toHaveBeenCalledWith('https://project.supabase.co', 'service-key', {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    expect(getUser).toHaveBeenCalledWith('token-123');
  });

  it('returns 401 when the user cannot be authenticated', async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const res = await post({ matchId: MATCH_ID }, {});
    expect(res.status).toBe(401);
    expect((await read(res)).errorMsg).toEqual({ key: 'server.unauthenticated' });
    expect(getUser).toHaveBeenCalledWith('');
  });

  it('returns 401 when getUser returns no data at all', async () => {
    getUser.mockResolvedValue({ data: null });
    const res = await post({ matchId: MATCH_ID });
    expect(res.status).toBe(401);
  });

  it.each([
    ['a malformed match id', { matchId: 'not-a-uuid' }],
    ['a missing match id', {}],
    ['an invalid JSON body', '{nope'],
  ])('returns 404 for %s', async (_label, body) => {
    const res = await post(body);
    expect(res.status).toBe(404);
    expect((await read(res)).errorMsg).toEqual({ key: 'server.notFound' });
    expect(queries).toHaveLength(0);
  });

  it('returns 404 when the match does not exist', async () => {
    setupDb({ match: null });
    const res = await post({ matchId: MATCH_ID });
    expect(res.status).toBe(404);
    expect(queries[0]).toMatchObject({ table: 'matches', filters: [['eq', 'id', MATCH_ID]] });
  });

  it('returns 404 when the user is not a player of the match', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'stranger' } } });
    const res = await post({ matchId: MATCH_ID });
    expect(res.status).toBe(404);
  });

  it('returns 500 when loading the match fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    setupDb({ overrides: { 'matches:select': () => ({ error: new Error('db down') }) } });
    const res = await post({ matchId: MATCH_ID });
    expect(res.status).toBe(500);
    expect((await read(res)).errorMsg).toEqual({ key: 'server.internal' });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it.each([
    ['no guest yet', { guest_id: null, status: 'active' }],
    ['waiting status', { status: 'waiting' }],
  ])('returns an empty view while the match is not ready (%s)', async (_label, patch) => {
    setupDb({ match: matchRow(patch) });
    const res = await post({ matchId: MATCH_ID, op: 'action', action: { type: 'END_TURN' } });
    expect(res.status).toBe(200);
    expect(await read(res)).toMatchObject({ status: patch.status, view: null, version: -1 });
    expect(queries.filter((q) => q.table === 'match_states')).toHaveLength(0);
  });

  it('returns the redacted view of an existing state for a plain fetch', async () => {
    const state = freshState();
    setupDb({ states: [{ state, version: 7 }] });
    const res = await post({ matchId: MATCH_ID });
    const body = await read(res);
    expect(body).toMatchObject({ status: 'active', version: 7 });
    expect(body.view).toEqual(JSON.parse(JSON.stringify(redactFor(state, 'p1'))));
    expect(body.view.sides.p2.hand).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('redacts the view for the guest (p2)', async () => {
    getUser.mockResolvedValue({ data: { user: { id: GUEST } } });
    setupDb({ states: [{ state: freshState(), version: 1 }] });
    const body = await read(await post({ matchId: MATCH_ID }));
    expect(body.view.you).toBe('p2');
    expect(body.view.sides.p1.hand).toBeNull();
    expect(body.view.sides.p2.hand).not.toBeNull();
  });

  it('does not apply actions on a match that is no longer active', async () => {
    setupDb({ match: matchRow({ status: 'finished' }), states: [{ state: freshState(), version: 3 }] });
    const body = await read(await post({ matchId: MATCH_ID, op: 'action', action: { type: 'END_TURN' } }));
    expect(body).toMatchObject({ status: 'finished', version: 3 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('initialises, persists and publishes the state on first access', async () => {
    const stored = freshState();
    setupDb({ states: [null, { state: stored, version: 0 }] });
    const res = await post({ matchId: MATCH_ID });
    const body = await read(res);
    expect(body).toMatchObject({ status: 'active', version: 0 });

    const cardsQ = queries.find((q) => q.table === 'cards')!;
    const ids = (cardsQ.filters[0][2] as string[]).slice().sort();
    expect(ids).toEqual([...new Set([...deckA, ...deckB].map((e) => e.card_id))].sort());
    expect(queries.find((q) => q.table === 'card_skills')!.filters[0][1]).toBe('card_id');

    const insert = queries.find((q) => q.table === 'match_states' && q.op === 'upsert')!;
    expect(insert.options).toEqual({ onConflict: 'match_id', ignoreDuplicates: true });
    const inserted = insert.payload as { match_id: string; state: MatchState; version: number };
    expect(inserted.match_id).toBe(MATCH_ID);
    expect(inserted.version).toBe(0);
    expect(inserted.state.names).toEqual({ p1: 'Ana', p2: 'Beto' });
    expect(inserted.state.turnStartedAt).toBeGreaterThan(0);

    const views = queries.find((q) => q.table === 'match_views')!;
    expect(views.options).toEqual({ onConflict: 'match_id,player_id' });
    const rows = views.payload as { player_id: string; side: string; version: number; view: { you: string } }[];
    expect(rows.map((r) => [r.side, r.player_id, r.view.you, r.version])).toEqual([
      ['p1', HOST, 'p1', 0],
      ['p2', GUEST, 'p2', 0],
    ]);

    const update = queries.find((q) => q.table === 'matches' && q.op === 'update')!;
    expect(update.payload).toMatchObject({ current_turn: stored.turn });
    expect(update.filters).toEqual([['eq', 'id', MATCH_ID], ['eq', 'status', 'active']]);
  });

  it('uses "Rival" as guest name and an empty deck when the guest has none', async () => {
    setupDb({ match: matchRow({ guest_name: null, guest_deck: null }), states: [null, { state: freshState(), version: 0 }] });
    await post({ matchId: MATCH_ID });
    const inserted = queries.find((q) => q.table === 'match_states' && q.op === 'upsert')!.payload as { state: MatchState };
    expect(inserted.state.names.p2).toBe('Rival');
  });

  it.each([
    ['cards', 'cards:select'],
    ['card_skills', 'card_skills:select'],
    ['state insert', 'match_states:upsert'],
    ['view publication', 'match_views:upsert'],
  ])('returns 500 when initialisation fails at %s', async (_label, key) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    setupDb({ states: [null, { state: freshState(), version: 0 }], overrides: { [key]: () => ({ error: new Error('boom') }) } });
    const res = await post({ matchId: MATCH_ID });
    expect(res.status).toBe(500);
    error.mockRestore();
  });

  it('returns 500 when loading the state fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    setupDb({ states: [{ error: new Error('nope') }] });
    expect((await post({ matchId: MATCH_ID })).status).toBe(500);
    error.mockRestore();
  });

  it('rejects malformed actions', async () => {
    setupDb({ states: [{ state: freshState(), version: 2 }] });
    const body = await read(await post({ matchId: MATCH_ID, op: 'action', action: { type: 'HACK' } }));
    expect(body).toMatchObject({ status: 'active', errorMsg: { key: 'error.invalidAction' }, version: 2 });
    expect(body.view.you).toBe('p1');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns the engine error when the action is illegal', async () => {
    getUser.mockResolvedValue({ data: { user: { id: GUEST } } });
    setupDb({ states: [{ state: freshState(), version: 2 }] });
    const body = await read(await post({ matchId: MATCH_ID, op: 'action', action: { type: 'END_TURN' } }));
    expect(body.error).toBeTruthy();
    expect(body.errorMsg).toBeTruthy();
    expect(body.version).toBe(2);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('applies a valid action and commits it atomically', async () => {
    const state = freshState({ afk: { p1: 2 } });
    setupDb({ states: [{ state, version: 4 }] });
    const res = await post({ matchId: MATCH_ID, op: 'action', action: { type: 'END_TURN', side: 'p2' } });
    const body = await read(res);
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ status: 'active', version: 5 });
    expect(body.view.turn).toBe('p2');

    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe('commit_match_action');
    expect(args).toMatchObject({
      p_match_id: MATCH_ID,
      p_version: 5,
      p_turn: 'p2',
      p_player: HOST,
      p_action: { type: 'END_TURN', side: 'p1', timeout: false },
      p_winner: null,
    });
    // A real action resets the player's idle counter and restarts the turn clock
    expect(args.p_state.afk).toEqual({ p1: 0 });
    expect(args.p_state.turnStartedAt).toBeGreaterThanOrEqual(state.turnStartedAt);
    expect(args.p_view_p1.you).toBe('p1');
    expect(args.p_view_p2.you).toBe('p2');
    expect(args.p_view_p2.sides.p1.hand).toBeNull();
  });

  it('reports the outcome returned by the commit', async () => {
    rpc.mockResolvedValue({ data: 'finished', error: null });
    setupDb({ states: [{ state: freshState(), version: 1 }] });
    const body = await read(await post({ matchId: MATCH_ID, op: 'action', action: { type: 'END_TURN' } }));
    expect(body).toMatchObject({ status: 'finished', version: 2 });
  });

  it('maps an inactive match to "abandoned" and returns the previous view', async () => {
    rpc.mockResolvedValue({ data: 'inactive', error: null });
    const state = freshState();
    setupDb({ states: [{ state, version: 1 }] });
    const body = await read(await post({ matchId: MATCH_ID, op: 'action', action: { type: 'END_TURN' } }));
    expect(body).toMatchObject({ status: 'abandoned', version: 1 });
    expect(body.view.turn).toBe(state.turn);
  });

  it('retries after a version conflict with the reloaded state', async () => {
    rpc.mockResolvedValueOnce({ data: 'conflict', error: null }).mockResolvedValueOnce({ data: 'active', error: null });
    setupDb({ states: [{ state: freshState(), version: 1 }, { state: freshState(), version: 6 }] });
    const body = await read(await post({ matchId: MATCH_ID, op: 'action', action: { type: 'END_TURN' } }));
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc.mock.calls[1][1].p_version).toBe(7);
    expect(body).toMatchObject({ status: 'active', version: 7 });
  });

  it('gives up with server.busy after three conflicts', async () => {
    rpc.mockResolvedValue({ data: 'conflict', error: null });
    setupDb({ states: [{ state: freshState(), version: 1 }] });
    const body = await read(await post({ matchId: MATCH_ID, op: 'action', action: { type: 'END_TURN' } }));
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(body).toMatchObject({ status: 'active', errorMsg: { key: 'server.busy' }, version: 1 });
  });

  it('returns 500 when the commit fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: new Error('rpc failed') });
    setupDb({ states: [{ state: freshState(), version: 1 }] });
    const res = await post({ matchId: MATCH_ID, op: 'action', action: { type: 'END_TURN' } });
    expect(res.status).toBe(500);
    error.mockRestore();
  });

  describe('timeout claims', () => {
    const expired = () => Date.now() - (TURN_SECONDS + 5) * 1000;

    it('ignores claims while the turn has not expired', async () => {
      setupDb({ states: [{ state: freshState(), version: 3 }] });
      const body = await read(await post({ matchId: MATCH_ID, op: 'timeout' }));
      expect(body).toMatchObject({ status: 'active', version: 3 });
      expect(body.error).toBeUndefined();
      expect(rpc).not.toHaveBeenCalled();
    });

    it('ignores claims when the turn clock was never started', async () => {
      setupDb({ states: [{ state: freshState({ turnStartedAt: 0 }), version: 3 }] });
      await post({ matchId: MATCH_ID, op: 'timeout' });
      expect(rpc).not.toHaveBeenCalled();
    });

    it('ignores claims once the game is over', async () => {
      setupDb({ states: [{ state: freshState({ gamePhase: 'game-over', turnStartedAt: expired() }), version: 3 }] });
      await post({ matchId: MATCH_ID, op: 'timeout' });
      expect(rpc).not.toHaveBeenCalled();
    });

    it('ends the idle player turn and counts it as AFK', async () => {
      getUser.mockResolvedValue({ data: { user: { id: GUEST } } });
      setupDb({ states: [{ state: freshState({ turnStartedAt: expired() }), version: 3 }] });
      const body = await read(await post({ matchId: MATCH_ID, op: 'timeout' }));
      const args = rpc.mock.calls[0][1];
      expect(args.p_action).toEqual({ type: 'END_TURN', side: 'p1', timeout: true });
      expect(args.p_player).toBe(GUEST);
      expect(args.p_state.afk).toEqual({ p1: 1 });
      expect(args.p_winner).toBeNull();
      expect(body).toMatchObject({ status: 'active', version: 4 });
      expect(body.view.you).toBe('p2');
    });

    it('forfeits the match after three idle turns', async () => {
      getUser.mockResolvedValue({ data: { user: { id: GUEST } } });
      setupDb({ states: [{ state: freshState({ turnStartedAt: expired(), afk: { p1: 2 } }), version: 3 }] });
      await post({ matchId: MATCH_ID, op: 'timeout' });
      const args = rpc.mock.calls[0][1];
      expect(args.p_state.afk).toEqual({ p1: 3 });
      expect(args.p_winner).toBe('p2');
    });

    it('opens the next round when the round-end pause expired', async () => {
      const base = freshState();
      const state = { ...base, gamePhase: 'round-end' as const, lastAttacker: 'p1' as const, turnStartedAt: Date.now() - 60_000 };
      setupDb({ states: [{ state, version: 3 }] });
      await post({ matchId: MATCH_ID, op: 'timeout' });
      const args = rpc.mock.calls[0][1];
      expect(args.p_action).toEqual({ type: 'NEXT_ROUND', side: 'p1', timeout: true });
      // NEXT_ROUND claims don't count as idle turns
      expect(args.p_state.afk).toEqual({});
      expect(args.p_state.roundNumber).toBe(base.roundNumber + 1);
    });
  });
});
