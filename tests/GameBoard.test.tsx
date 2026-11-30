import { useMemo } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { CARD_DEFINITIONS } from '@/constants';
import { makeTranslator } from '@/i18n';
import { updateSettings } from '@/lib/settings';
import { BUILTIN_CARDS } from '@/game/catalog';
import { initMatch, redactFor, type EngineCard, type LastAction, type MatchState, type Side } from '@/game/onlineEngine';
import { useMatchController, type ActionInput } from '@/hooks/useMatchController';
import GameBoard, { GameBoardView } from '@/components/game/GameBoard';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  cards: { loading: false },
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock('@/hooks/useCards', async () => {
  const { CARD_DEFINITIONS: defs, SKILLS } = await import('@/constants');
  return { useCards: () => ({ cards: defs, skills: SKILLS, gachaWeightById: {}, loading: mocks.cards.loading }) };
});

const tr = makeTranslator('es');
const NAMES = { p1: 'Ana', p2: 'Beto' };
const DECK = ['senior-dev', 'architect', 'mid-dev', 'fullstack', 'devops', 'junior-dev', 'intern', 'pr-aprobado', 'hotfix', 'qa-tester']
  .map((card_id) => ({ card_id, quantity: 2 }));
const nameOf = (id: string) => tr.cardName(CARD_DEFINITIONS.find((c) => c.id === id)!);

const card = (id: string, instanceId: string, patch: Partial<EngineCard> = {}): EngineCard => {
  const definition = BUILTIN_CARDS[id];
  return { instanceId, definition, cordura: definition.corduraMax ?? 0, efectosActivos: [], disponible: true, ...patch };
};

interface Setup {
  hand?: EngineCard[];
  table?: (EngineCard | null)[];
  foe?: (EngineCard | null)[];
  turn?: Side;
  energy?: number;
  patch?: Partial<MatchState>;
}

function build({ hand = [], table = [], foe = [], turn = 'p1', energy = 10, patch = {} }: Setup = {}): MatchState {
  const s = initMatch(7, { p1: DECK, p2: DECK }, NAMES, BUILTIN_CARDS, 'p1');
  const pad = (cards: (EngineCard | null)[]) => [...cards, null, null, null, null].slice(0, 4);
  return {
    ...s,
    turn,
    sides: {
      p1: { ...s.sides.p1, hand, table: pad(table), energy },
      p2: { ...s.sides.p2, table: pad(foe), energy: 5 },
    },
    ...patch,
  };
}

interface HarnessProps {
  state: MatchState;
  dispatch: Mock<(action: ActionInput) => void>;
  restart?: () => void;
  onExit?: () => void;
  version?: number;
  busy?: boolean;
  turnDeadline?: number | null;
  online?: boolean;
  playerId?: string;
  opponentName?: string;
  banner?: React.ReactNode;
}

function Harness({ state, dispatch, restart = noop, onExit = noop, version = 0, busy = false, turnDeadline = null, ...rest }: HarnessProps) {
  const view = useMemo(() => redactFor(state, 'p1'), [state]);
  const game = useMatchController(view, {
    version,
    message: null,
    messageKey: `v-${version}`,
    busy,
    turnDeadline,
    dispatch,
    restart,
    cards: CARD_DEFINITIONS,
  })!;
  return <GameBoardView game={game} onExit={onExit} playerName="Ana" {...rest} />;
}
const noop = () => {};

function setup(s: Setup = {}, props: Partial<HarnessProps> = {}) {
  const dispatch = vi.fn<(action: ActionInput) => void>();
  const onExit = vi.fn();
  const restart = vi.fn();
  const state = build(s);
  const utils = render(<Harness state={state} dispatch={dispatch} onExit={onExit} restart={restart} {...props} />);
  const rerender = (next: Partial<HarnessProps>) =>
    utils.rerender(<Harness state={state} dispatch={dispatch} onExit={onExit} restart={restart} {...props} {...next} />);
  return { ...utils, rerender, dispatch, onExit, restart, state };
}

class FakePointerEvent extends MouseEvent {
  pointerId: number;
  pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 1;
    this.pointerType = init.pointerType ?? 'mouse';
  }
}

const elementFromPoint = vi.fn<(x: number, y: number) => Element | null>();
const play = vi.fn();

beforeAll(() => {
  if (!('PointerEvent' in window)) {
    Object.defineProperty(window, 'PointerEvent', { configurable: true, writable: true, value: FakePointerEvent });
  }
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, writable: true, value: elementFromPoint });
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

beforeEach(() => {
  mocks.rpc.mockReset();
  mocks.cards.loading = false;
  elementFromPoint.mockReset().mockReturnValue(null);
  play.mockReset().mockResolvedValue(undefined);
  HTMLMediaElement.prototype.play = play;
  HTMLMediaElement.prototype.pause = vi.fn();
  updateSettings({ soundEnabled: true, volume: 0.8 });
});

afterEach(() => {
  updateSettings({ soundEnabled: true, volume: 0.8 });
});

/** The pointer handlers live on the motion wrapper around each hand card. */
const handCard = (id: string) => screen.getByAltText(nameOf(id));
const drag = (el: Element, target: Element | null) => {
  elementFromPoint.mockReturnValue(target);
  fireEvent.pointerDown(el, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 0, clientY: 0 });
  fireEvent.pointerMove(el, { pointerId: 1, pointerType: 'mouse', clientX: 40, clientY: -80 });
  fireEvent.pointerUp(el, { pointerId: 1, pointerType: 'mouse', clientX: 40, clientY: -80 });
};
const tap = (el: Element) => {
  fireEvent.pointerDown(el, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 0, clientY: 0 });
  fireEvent.pointerUp(el, { pointerId: 1, pointerType: 'mouse', clientX: 0, clientY: 0 });
};
const endTurnButton = () => screen.getByRole('button', { name: /SALTAR\s*TURNO|TURNO RIVAL/ });

describe('GameBoardView — layout', () => {
  it('shows names, scores, round counter and the hand hint on the player turn', () => {
    setup({ hand: [card('junior-dev', 'h1'), card('hotfix', 'h2')] });
    expect(screen.getAllByText('Ana').length).toBeGreaterThan(0);
    expect(screen.getAllByText(tr.t('game.bot')).length).toBeGreaterThan(0);
    expect(screen.getByText(tr.t('game.roundCounter', { round: 1, turns: 0, max: 30 }))).toBeInTheDocument();
    expect(screen.getByText(tr.t('game.handHint', { name: 'Ana', count: 2 }))).toBeInTheDocument();
    expect(screen.getByText(tr.t('game.turn.yours'))).toBeInTheDocument();
    expect(endTurnButton()).toBeEnabled();
  });

  it('logs the engine start message', () => {
    setup();
    expect(screen.getByText('(1)')).toBeInTheDocument();
  });

  it('shows the empty hand placeholder and the banner', () => {
    setup({}, { banner: <div>Conexión inestable</div> });
    expect(screen.getByText(tr.t('game.emptyHand'))).toBeInTheDocument();
    expect(screen.getByText('Conexión inestable')).toBeInTheDocument();
  });

  it('waits for the rival on their turn and locks the controls', () => {
    const { dispatch } = setup({ turn: 'p2', hand: [card('junior-dev', 'h1')], table: [card('mid-dev', 't1')] }, { opponentName: 'Beto' });
    expect(screen.getByText(tr.t('game.waitingRival', { name: 'Beto' }))).toBeInTheDocument();
    expect(screen.getByText(tr.t('game.turn.rival', { name: 'BETO' }))).toBeInTheDocument();
    expect(endTurnButton()).toBeDisabled();
    fireEvent.click(screen.getByAltText(nameOf('mid-dev')));
    expect(screen.queryByText(tr.t('game.menu.title'))).not.toBeInTheDocument();
    drag(handCard('junior-dev'), document.querySelector('[data-slot-index="1"]'));
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('shows the turn countdown', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    setup({}, { turnDeadline: 1_000_000 + 30_000 });
    expect(screen.getByText('⏱ 30s')).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

describe('GameBoardView — playing cards', () => {
  it('drags a hand card onto an empty slot to place it', () => {
    const { dispatch } = setup({ hand: [card('junior-dev', 'h1')] });
    drag(handCard('junior-dev'), document.querySelector('[data-slot-index="2"]'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'PLACE_CARD', cardId: 'h1', slot: 2 });
  });

  it('cancels a drag released outside any slot', () => {
    const { dispatch } = setup({ hand: [card('junior-dev', 'h1')] });
    drag(handCard('junior-dev'), document.body);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('uses a Bug consumable by tapping it', () => {
    const { dispatch } = setup({ hand: [card('hotfix', 'h1')] });
    tap(handCard('hotfix'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'USE_CONSUMABLE', cardId: 'h1', targetId: undefined });
  });

  it('drops a Bug consumable on the Bug', () => {
    const { dispatch } = setup({ hand: [card('hotfix', 'h1')] });
    drag(handCard('hotfix'), document.querySelector('[data-drop-target="bug"]'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'USE_CONSUMABLE', cardId: 'h1' });
  });

  it('taps an ally consumable, then picks the ally target', async () => {
    const { dispatch } = setup({ hand: [card('cafe-maquina', 'h1')], table: [card('mid-dev', 't1', { cordura: 1 })] });
    tap(handCard('cafe-maquina'));
    expect(await screen.findByText(tr.t('game.hint.consumableAlly'))).toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByAltText(nameOf('mid-dev')));
    expect(dispatch).toHaveBeenCalledWith({ type: 'USE_CONSUMABLE', cardId: 'h1', targetId: 't1' });
  });

  it('drops an ally consumable on an ally card', () => {
    const { dispatch } = setup({ hand: [card('pr-aprobado', 'h1')], table: [card('mid-dev', 't1')] });
    drag(handCard('pr-aprobado'), document.querySelector('[data-card-id="t1"] img'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'USE_CONSUMABLE', cardId: 'h1', targetId: 't1' });
  });

  it('opens the inspector when a hand card is held', async () => {
    setup({ hand: [card('junior-dev', 'h1')] });
    fireEvent.pointerDown(handCard('junior-dev'), { pointerId: 1, pointerType: 'touch', clientX: 0, clientY: 0 });
    const dialog = await screen.findByRole('dialog', { name: nameOf('junior-dev') });
    expect(within(dialog).getByText(tr.t('game.inspect.ally'))).toBeInTheDocument();
  });

  it('does not let creatures be dragged when the table is full', () => {
    const full = ['t1', 't2', 't3', 't4'].map((id) => card('intern', id));
    const { dispatch } = setup({ hand: [card('junior-dev', 'h1')], table: full });
    drag(handCard('junior-dev'), document.querySelector('[data-card-id="t1"]'));
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('GameBoardView — table actions', () => {
  it('opens the action menu for a table card and attacks the Bug', () => {
    const { dispatch } = setup({ table: [card('mid-dev', 't1')] });
    fireEvent.click(screen.getByAltText(nameOf('mid-dev')));
    expect(screen.getByText(tr.t('game.menu.title'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(tr.t('game.inspect.attackBug')) }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'ATTACK_BUG', cardId: 't1' });
  });

  it('toggles the menu off when the same card is clicked again or cancelled', async () => {
    setup({ table: [card('mid-dev', 't1')] });
    const img = screen.getByAltText(nameOf('mid-dev'));
    fireEvent.click(img);
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.menu.cancel') }));
    await waitFor(() => expect(screen.queryByText(tr.t('game.menu.title'))).not.toBeInTheDocument());
    fireEvent.click(img);
    expect(screen.getByText(tr.t('game.menu.title'))).toBeInTheDocument();
    fireEvent.click(img);
    await waitFor(() => expect(screen.queryByText(tr.t('game.menu.title'))).not.toBeInTheDocument());
  });

  it('attacks an enemy card with a QA', async () => {
    const { dispatch } = setup({ table: [card('qa-tester', 't1')], foe: [card('architect', 'e1')] });
    fireEvent.click(screen.getByAltText(nameOf('qa-tester')));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(tr.t('game.inspect.attackEnemy')) }));
    expect(await screen.findByText(tr.t('game.hint.attackEnemy'))).toBeInTheDocument();
    fireEvent.click(screen.getByAltText(nameOf('architect')));
    expect(dispatch).toHaveBeenCalledWith({ type: 'ATTACK_CARD', attackerId: 't1', targetId: 'e1' });
  });

  it('uses an enemy-target skill', async () => {
    const { dispatch } = setup({ table: [card('qa-tester', 't1')], foe: [card('architect', 'e1')] });
    fireEvent.click(screen.getByAltText(nameOf('qa-tester')));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(tr.skillNameById(4)) }));
    expect(await screen.findByText(tr.t('game.hint.skillEnemy'))).toBeInTheDocument();
    fireEvent.click(screen.getByAltText(nameOf('architect')));
    expect(dispatch).toHaveBeenCalledWith({ type: 'USE_SKILL', cardId: 't1', skillIndex: 0, targetId: 'e1' });
  });

  it('uses an ally-target skill on another ally', async () => {
    const { dispatch } = setup({ table: [card('senior-dev', 't1'), card('junior-dev', 't2')] });
    fireEvent.click(screen.getByAltText(nameOf('senior-dev')));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(tr.skillNameById(3)) }));
    expect(await screen.findByText(tr.t('game.hint.skillAlly'))).toBeInTheDocument();
    fireEvent.click(screen.getByAltText(nameOf('junior-dev')));
    expect(dispatch).toHaveBeenCalledWith({ type: 'USE_SKILL', cardId: 't1', skillIndex: 0, targetId: 't2' });
  });

  it('uses a Bug-target skill straight away', () => {
    const { dispatch } = setup({ table: [card('devops', 't1')] });
    fireEvent.click(screen.getByAltText(nameOf('devops')));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(tr.skillNameById(5)) }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'USE_SKILL', cardId: 't1', skillIndex: 0 });
  });

  it('blocks actions with the right reason', () => {
    setup({ table: [card('qa-tester', 't1')], energy: 0 });
    fireEvent.click(screen.getByAltText(nameOf('qa-tester')));
    const attack = screen.getByRole('button', { name: new RegExp(tr.t('game.inspect.attackEnemy')) });
    expect(attack).toBeDisabled();
    expect(attack).toHaveTextContent(tr.t('game.menu.noTargets'));
  });

  it('blocks actions without energy and for cards that already acted', () => {
    const { unmount } = setup({ table: [card('mid-dev', 't1')], energy: 0 });
    fireEvent.click(screen.getByAltText(nameOf('mid-dev')));
    expect(screen.getByRole('button', { name: new RegExp(tr.t('game.inspect.attackBug')) }))
      .toHaveTextContent(tr.t('game.menu.noEnergy', { cost: 1 }));
    unmount();
    setup({ table: [card('mid-dev', 't1', { disponible: false })] });
    fireEvent.click(screen.getByAltText(nameOf('mid-dev')));
    const attack = screen.getByRole('button', { name: new RegExp(tr.t('game.inspect.attackBug')) });
    expect(attack).toBeDisabled();
    expect(attack).toHaveTextContent(tr.t('game.menu.used'));
  });

  it('ignores input while an action is in flight', () => {
    const { dispatch } = setup({ table: [card('mid-dev', 't1')] }, { busy: true });
    expect(endTurnButton()).toBeDisabled();
    fireEvent.click(screen.getByAltText(nameOf('mid-dev')));
    expect(screen.queryByText(tr.t('game.menu.title'))).not.toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('inspects an enemy card on right click', () => {
    setup({ foe: [card('architect', 'e1')] });
    fireEvent.contextMenu(screen.getByAltText(nameOf('architect')));
    const dialog = screen.getByRole('dialog', { name: nameOf('architect') });
    expect(within(dialog).getByText(tr.t('game.inspect.enemy'))).toBeInTheDocument();
  });
});

describe('GameBoardView — turn, round and exit', () => {
  it('ends the turn', () => {
    const { dispatch } = setup();
    fireEvent.click(endTurnButton());
    expect(dispatch).toHaveBeenCalledWith({ type: 'END_TURN' });
  });

  it('asks before leaving and can stay or leave', async () => {
    const { onExit } = setup();
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.leave.confirm') }));
    expect(screen.getByText(tr.t('game.leave.title'))).toBeInTheDocument();
    expect(screen.getByText(tr.t('game.leave.offline'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.leave.stay') }));
    await waitFor(() => expect(screen.queryByText(tr.t('game.leave.title'))).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: tr.t('game.leave.confirm') }));
    const buttons = screen.getAllByRole('button', { name: tr.t('game.leave.confirm') });
    fireEvent.click(buttons[buttons.length - 1]);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('warns that leaving an online match counts as a loss', () => {
    setup({}, { online: true, opponentName: 'Beto' });
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.leave.confirm') }));
    expect(screen.getByText(tr.t('game.leave.online'))).toBeInTheDocument();
  });

  it('toggles the sound', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.mute') }));
    expect(screen.getByRole('button', { name: tr.t('game.unmute') })).toBeInTheDocument();
  });

  it('opens the in-game settings', async () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.settings') }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('plays the card sound for accepted placements only when sound is on', () => {
    const lastAction: LastAction = { side: 'p2', type: 'PLACE_CARD', cardId: 'e1', targetId: null, defId: 'mid-dev' };
    const { rerender } = setup({ foe: [card('mid-dev', 'e1')], patch: { lastAction } });
    const played = () => play.mock.contexts.map((a) => (a as HTMLAudioElement).src);
    expect(played()).toEqual([expect.stringContaining('match-start')]);
    play.mockClear();
    rerender({ version: 1 });
    expect(played()).toEqual([expect.stringContaining('card-play')]);
    updateSettings({ soundEnabled: false });
    rerender({ version: 2 });
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('plays a hit for attacks and the round sound when the round changes', () => {
    const lastAction: LastAction = { side: 'p1', type: 'ATTACK_BUG', cardId: 'a1', targetId: null, defId: 'mid-dev' };
    const { rerender, state } = setup({ table: [card('mid-dev', 'a1')], patch: { lastAction } });
    const played = () => play.mock.contexts.map((a) => (a as HTMLAudioElement).src);
    play.mockClear();
    rerender({ version: 1 });
    expect(played()).toEqual([expect.stringContaining('hit')]);
    play.mockClear();
    rerender({ state: { ...state, roundNumber: 2 }, version: 1 });
    expect(played()).toEqual([expect.stringContaining('round-change')]);
  });

  it('announces the round winner and advances to the next round', () => {
    const { dispatch } = setup({ patch: { gamePhase: 'round-end', lastAttacker: 'p1' } });
    expect(screen.getByText(tr.t('game.pointForPlayer', { name: 'Ana' }))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.nextRound') }));
    expect(dispatch).toHaveBeenCalledWith({ type: 'NEXT_ROUND' });
  });

  it('names the rival or the bot when they win the round', () => {
    const { unmount } = setup({ patch: { gamePhase: 'round-end', lastAttacker: 'p2' } }, { opponentName: 'Beto' });
    expect(screen.getByText(tr.t('game.pointForOpponent', { name: 'Beto' }))).toBeInTheDocument();
    unmount();
    setup({ patch: { gamePhase: 'round-end', lastAttacker: 'p2' } });
    expect(screen.getByText(tr.t('game.pointForBot'))).toBeInTheDocument();
  });

  const gameOver = (p1: number, p2: number): Setup => {
    const s = build();
    return { patch: { gamePhase: 'game-over', sides: { p1: { ...s.sides.p1, score: p1 }, p2: { ...s.sides.p2, score: p2 } } } };
  };

  it('records a vs-bot victory and shows the gold reward', async () => {
    mocks.rpc.mockResolvedValue({ data: 100, error: null });
    const { restart, onExit } = setup(gameOver(2, 0), { playerId: 'u1' });
    expect(screen.getByText(tr.t('game.victory'))).toBeInTheDocument();
    expect(await screen.findByText('+100 🪙')).toBeInTheDocument();
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith('record_bot_result', { p_won: true });
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.newMatch') }));
    expect(restart).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.backToMenu') }));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('records a defeat and explains the daily gold cap', async () => {
    mocks.rpc.mockResolvedValue({ data: 0, error: null });
    setup(gameOver(0, 2), { playerId: 'u1' });
    expect(screen.getByText(tr.t('game.defeat'))).toBeInTheDocument();
    expect(await screen.findByText(tr.t('game.dailyGoldLimit'))).toBeInTheDocument();
    expect(mocks.rpc).toHaveBeenCalledWith('record_bot_result', { p_won: false });
  });

  it('does not record anything without a player id', () => {
    setup(gameOver(2, 1));
    expect(screen.getByText(tr.t('game.victory'))).toBeInTheDocument();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('shows the fixed online reward without a rematch button', async () => {
    setup(gameOver(1, 2), { online: true, opponentName: 'Beto', playerId: 'u1' });
    expect(await screen.findByText('+50 🪙')).toBeInTheDocument();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: tr.t('game.newMatch') })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: tr.t('game.backToMenu') })).toBeInTheDocument();
  });
});

describe('GameBoard (vs bot)', () => {
  it('waits for the card catalog before starting', () => {
    mocks.cards.loading = true;
    render(<GameBoard onExit={vi.fn()} playerName="Ana" />);
    expect(screen.getByText(tr.t('common.loading'))).toBeInTheDocument();
  });

  it('starts a local match against the bot with the given deck', () => {
    const onExit = vi.fn();
    render(<GameBoard onExit={onExit} playerName="Ana" deckComposition={DECK} />);
    expect(screen.getAllByText('Ana').length).toBeGreaterThan(0);
    expect(screen.getAllByText(tr.t('game.bot')).length).toBeGreaterThan(0);
    expect(screen.getAllByText(tr.t('game.deck'))).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.leave.confirm') }));
    const buttons = screen.getAllByRole('button', { name: tr.t('game.leave.confirm') });
    fireEvent.click(buttons[buttons.length - 1]);
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
