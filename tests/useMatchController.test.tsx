import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_DEFINITIONS, type CardTemplate } from '@/constants';
import { BUILTIN_CARDS } from '@/game/catalog';
import { BUG_MAX_COMPLEXITY, initMatch, redactFor, type MatchView, type Side } from '@/game/onlineEngine';
import { translator } from '@/i18n';
import { useMatchController, type LocalMessage } from '@/hooks/useMatchController';

const deck = ['senior-dev', 'architect', 'mid-dev', 'fullstack', 'devops', 'junior-dev', 'intern', 'pr-aprobado', 'hotfix', 'qa-tester'].map((card_id) => ({
  card_id,
  quantity: 2,
}));

const makeView = (you: Side = 'p1', starter: Side = 'p1'): MatchView =>
  redactFor(initMatch(42, { p1: deck, p2: deck }, { p1: 'Ana', p2: 'Beto' }, BUILTIN_CARDS, starter), you);

const opts = (patch: Partial<Parameters<typeof useMatchController>[1]> = {}): Parameters<typeof useMatchController>[1] => ({
  version: 0,
  message: null,
  messageKey: 'v-0',
  busy: false,
  turnDeadline: null,
  dispatch: vi.fn(),
  restart: vi.fn(),
  cards: CARD_DEFINITIONS,
  ...patch,
});

type Props = { view: MatchView | null; o: Parameters<typeof useMatchController>[1] };
const renderController = (view: MatchView | null, o = opts()) =>
  renderHook(({ view, o }: Props) => useMatchController(view, o), { initialProps: { view, o } });

afterEach(() => vi.useRealTimers());

describe('useMatchController mapping', () => {
  it('returns null without a view', () => {
    const { result } = renderController(null);
    expect(result.current).toBeNull();
  });

  it('maps the viewer side to "player" and the other to "bot"', () => {
    const view = makeView('p1', 'p1');
    const { result } = renderController(view, opts({ version: 3, busy: true, turnDeadline: 1234, messageKey: 'k' }));
    const g = result.current!;
    expect(g.turn).toBe('player');
    expect(g.playerHand).toHaveLength(view.sides.p1.hand!.length);
    expect(g.botHandCount).toBe(view.sides.p2.handCount);
    expect(g.playerDeckCount).toBe(view.sides.p1.deckCount);
    expect(g.playerTable).toEqual([null, null, null, null]);
    expect(g.playerEnergy).toBe(view.sides.p1.energy);
    expect(g.botEnergy).toBe(view.sides.p2.energy);
    expect(g.bugComplexity).toBe(view.bug.hp);
    expect(g.bugMaxComplexity).toBe(view.bug.maxHp);
    expect(g.bugId).toBe(view.bug.id);
    expect(g.bugState).toBe('idle');
    expect(g.roundNumber).toBe(1);
    expect(g.gamePhase).toBe('playing');
    expect(g.lastAttacker).toBeNull();
    expect(g.lastAction).toBeNull();
    expect(g).toMatchObject({ actionKey: 3, busy: true, turnDeadline: 1234, messageKey: 'k' });
  });

  it('flips sides when viewing as p2', () => {
    const view = makeView('p2', 'p1');
    const { result } = renderController(view);
    const g = result.current!;
    expect(g.turn).toBe('bot');
    expect(g.playerHand).toHaveLength(view.sides.p2.hand!.length);
    expect(g.playerEnergy).toBe(view.sides.p2.energy);
    expect(g.botEnergy).toBe(view.sides.p1.energy);
  });

  it('adds the card art and rarity weight from the catalog to engine cards', () => {
    const view = makeView();
    const first = view.sides.p1.hand![0];
    const cards: CardTemplate[] = CARD_DEFINITIONS.map((c) => (c.id === first.definition.id ? { ...c, image: 'custom.png', gachaPeso: 5 } : c));
    const { result } = renderController(view, opts({ cards }));
    expect(result.current!.playerHand[0].definition.image).toBe('custom.png');
    expect(result.current!.playerHand[0].definition.gachaPeso).toBe(5);
    expect(result.current!.playerHand[0].instanceId).toBe(first.instanceId);
  });

  it('falls back to defaults when the view has no bug', () => {
    const view = { ...makeView(), bug: undefined } as unknown as MatchView;
    const { result } = renderController(view);
    expect(result.current).toMatchObject({ bugId: 'nullpointer', bugMaxComplexity: BUG_MAX_COMPLEXITY, bugPower: 0 });
  });

  it('shows the translated engine message', () => {
    const view = makeView();
    const { result } = renderController(view);
    expect(result.current!.message).toBe(translator().gameMessage(view.msg!));
  });

  it('shows the plain message when there is no structured one', () => {
    const view = { ...makeView(), msg: undefined, message: 'Hola' };
    const { result } = renderController(view);
    expect(result.current!.message).toBe('Hola');
  });

  it('shows a local error with a single warning prefix', () => {
    const view = makeView();
    const text: LocalMessage = { text: '⚠️ No es tu turno' };
    const { result, rerender } = renderController(view, opts({ message: text }));
    expect(result.current!.message).toBe('⚠️ No es tu turno');

    const structured: LocalMessage = { text: 'ignored', msg: { key: 'error.slotTaken' } };
    rerender({ view, o: opts({ message: structured }) });
    expect(translator().gameMessage({ key: 'error.slotTaken' })).toMatch(/^⚠️/);
    expect(result.current!.message).toBe('⚠️ Ese hueco ya está ocupado.');
  });

  it('maps the player actions to engine actions', () => {
    const dispatch = vi.fn();
    const restart = vi.fn();
    const { result } = renderController(makeView(), opts({ dispatch, restart }));
    const g = result.current!;
    g.playCardToTable('c1', 2);
    g.playerAttackBug('c1');
    g.playerAttackEnemy('c1', 'c2');
    g.playerUseSkill('c1', 0, 'c2');
    g.playerUseConsumable('c3');
    g.skipTurn();
    g.startNewRound();
    g.restartGame();
    expect(dispatch.mock.calls.map((c) => c[0])).toEqual([
      { type: 'PLACE_CARD', cardId: 'c1', slot: 2 },
      { type: 'ATTACK_BUG', cardId: 'c1' },
      { type: 'ATTACK_CARD', attackerId: 'c1', targetId: 'c2' },
      { type: 'USE_SKILL', cardId: 'c1', skillIndex: 0, targetId: 'c2' },
      { type: 'USE_CONSUMABLE', cardId: 'c3', targetId: undefined },
      { type: 'END_TURN' },
      { type: 'NEXT_ROUND' },
    ]);
    expect(restart).toHaveBeenCalledTimes(1);
  });
});

describe('useMatchController animations', () => {
  beforeEach(() => vi.useFakeTimers());

  it('highlights the opponent action for 900ms', () => {
    const view = makeView();
    const { result, rerender } = renderController(view);
    const next: MatchView = { ...view, lastAction: { side: 'p2', type: 'ATTACK_CARD', cardId: 'p2-1', targetId: 'p1-3', defId: 'senior-dev' } };
    rerender({ view: next, o: opts({ version: 1 }) });
    expect(result.current).toMatchObject({ botHighlightId: 'p2-1', playerTargetHighlightId: 'p1-3' });
    expect(result.current!.lastAction).toEqual({ side: 'bot', type: 'ATTACK_CARD', cardId: 'p2-1', targetId: 'p1-3', defId: 'senior-dev' });
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(result.current).toMatchObject({ botHighlightId: null, playerTargetHighlightId: null });
  });

  it('does not highlight the viewer own actions', () => {
    const view = makeView();
    const { result, rerender } = renderController(view);
    rerender({ view: { ...view, lastAction: { side: 'p1', type: 'ATTACK_BUG', cardId: 'p1-1', targetId: null, defId: null } }, o: opts({ version: 1 }) });
    expect(result.current!.botHighlightId).toBeNull();
    expect(result.current!.lastAction?.side).toBe('player');
  });

  it('plays the hit animation when the bug loses complexity, and dies at 0', () => {
    const view = makeView();
    const { result, rerender } = renderController(view);
    const hit = { ...view, bugComplexity: view.bugComplexity - 1 };
    rerender({ view: hit, o: opts({ version: 1 }) });
    expect(result.current!.bugState).toBe('hit');
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current!.bugState).toBe('idle');

    rerender({ view: { ...view, bugComplexity: 0 }, o: opts({ version: 2 }) });
    expect(result.current!.bugState).toBe('death');
  });
});
