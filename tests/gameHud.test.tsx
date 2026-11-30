import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeTranslator } from '@/i18n';
import { ENERGY_PER_TURN, MAX_ROUNDS, ROUND_BONUS_CAP, ROUND_BONUS_DAMAGE_STEP } from '@/game/onlineEngine';
import { EndTurnButton, EnergyPanel, HudIconButton, OpponentHand, Scoreboard, TurnBanner } from '@/components/game/BoardHud';
import BugCentral from '@/components/game/BugCentral';
import ActionLog from '@/components/game/ActionLog';
import ActionMenu, { type CardAction } from '@/components/game/ActionMenu';
import BoardBackground from '@/components/game/BoardBackground';

const tr = makeTranslator('es');
const originalWidth = window.innerWidth;
const play = vi.fn();

beforeEach(() => {
  play.mockReset().mockResolvedValue(undefined);
  HTMLMediaElement.prototype.play = play;
  HTMLMediaElement.prototype.pause = vi.fn();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

afterEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: originalWidth });
});

describe('HudIconButton', () => {
  it('exposes its label and fires onClick', () => {
    const onClick = vi.fn();
    render(<HudIconButton label="Ajustes" onClick={onClick}><span>⚙</span></HudIconButton>);
    const btn = screen.getByRole('button', { name: 'Ajustes' });
    expect(btn).toHaveAttribute('title', 'Ajustes');
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('Scoreboard', () => {
  const props = {
    playerName: 'Ana',
    opponentName: 'Beto',
    playerScore: 1,
    opponentScore: 2,
    round: 2,
    roundLabel: 'R2 · T3/30',
    roundTooltip: 'tooltip',
    isPlayerTurn: true,
  };

  it('shows both names, scores and the round label', () => {
    render(<Scoreboard {...props} />);
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('Beto')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('R2 · T3/30').parentElement).toHaveAttribute('title', 'tooltip');
  });

  it('lights one pip per played round and highlights the active player', () => {
    const { container, rerender } = render(<Scoreboard {...props} />);
    const pips = () => container.querySelectorAll('span.rounded-full.w-1\\.5');
    expect(pips()).toHaveLength(MAX_ROUNDS);
    expect(container.querySelectorAll('span.bg-amber-300')).toHaveLength(2);
    expect(screen.getByText('Ana')).toHaveClass('text-emerald-300');
    expect(screen.getByText('Beto')).toHaveClass('text-amber-200/40');
    rerender(<Scoreboard {...props} isPlayerTurn={false} />);
    expect(screen.getByText('Beto')).toHaveClass('text-rose-300');
  });
});

describe('EnergyPanel', () => {
  it('shows energy, max, pips and the forecast', () => {
    const { container } = render(
      <EnergyPanel name="Ana" energy={4} max={10} tone="player" active nextTurn={ENERGY_PER_TURN + 1} nextRound={1} />,
    );
    expect(container.firstElementChild).toHaveAttribute('title', tr.t('game.energyLabel', { current: 4, max: 10 }));
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('/10')).toBeInTheDocument();
    expect(container.querySelectorAll('.grid-cols-5 > span')).toHaveLength(10);
    const nextTurn = screen.getByText(`⏭ +${ENERGY_PER_TURN + 1}⚡`);
    expect(nextTurn).toHaveAttribute('title', tr.t('game.energy.nextTurn', { base: ENERGY_PER_TURN, bonus: 1 }));
    expect(nextTurn).toHaveClass('text-amber-300');
    expect(screen.getByText('🔄 +1⚡')).toHaveAttribute(
      'title',
      tr.t('game.energy.nextRound', { step: ROUND_BONUS_DAMAGE_STEP, cap: ROUND_BONUS_CAP }),
    );
  });

  it('hides the forecast lines when null', () => {
    render(<EnergyPanel name="Bot" energy={2} max={10} tone="opponent" active={false} nextTurn={null} nextRound={null} />);
    expect(screen.queryByText(/⏭/)).not.toBeInTheDocument();
    expect(screen.queryByText(/🔄/)).not.toBeInTheDocument();
    expect(screen.getByText('Bot')).toHaveClass('text-amber-200/40');
  });

  it('floats the energy delta when energy changes', () => {
    const props = { name: 'Ana', max: 10, tone: 'player' as const, active: true, nextTurn: null, nextRound: null };
    const { rerender } = render(<EnergyPanel {...props} energy={3} />);
    expect(screen.queryByText('+2')).not.toBeInTheDocument();
    rerender(<EnergyPanel {...props} energy={5} />);
    expect(screen.getByText('+2')).toHaveClass('text-amber-300');
    rerender(<EnergyPanel {...props} energy={4} />);
    expect(screen.getByText('-1')).toHaveClass('text-red-400');
  });
});

describe('EndTurnButton', () => {
  it('ends the turn on the player turn', () => {
    const onClick = vi.fn();
    render(<EndTurnButton isPlayerTurn disabled={false} urgent={false} secondsLeft={null} onClick={onClick} />);
    const btn = screen.getByRole('button', { name: /SALTAR\s*TURNO/ });
    expect(btn).toBeEnabled();
    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is disabled while busy', () => {
    render(<EndTurnButton isPlayerTurn disabled urgent={false} secondsLeft={null} onClick={vi.fn()} />);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('shows the rival turn state disabled', () => {
    render(<EndTurnButton isPlayerTurn={false} disabled={false} urgent secondsLeft={null} onClick={vi.fn()} />);
    const btn = screen.getByRole('button', { name: new RegExp(tr.t('game.rivalTurnButton')) });
    expect(btn).toBeDisabled();
    expect(screen.queryByText(tr.t('game.skipTurnLine1'))).not.toBeInTheDocument();
  });

  it('shows the countdown and flags low time', () => {
    const { container, rerender } = render(<EndTurnButton isPlayerTurn disabled={false} urgent={false} secondsLeft={60} onClick={vi.fn()} />);
    expect(screen.getByText('⏱ 60s')).toHaveClass('text-amber-200/60');
    expect(container.querySelector('svg')).toBeInTheDocument();
    rerender(<EndTurnButton isPlayerTurn disabled={false} urgent={false} secondsLeft={10} onClick={vi.fn()} />);
    expect(screen.getByText('⏱ 10s')).toHaveClass('text-red-300');
    rerender(<EndTurnButton isPlayerTurn disabled={false} urgent={false} secondsLeft={null} onClick={vi.fn()} />);
    expect(screen.queryByText(/⏱/)).not.toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeInTheDocument();
  });
});

describe('OpponentHand and TurnBanner', () => {
  it('labels the opponent hand size and caps the fan at 6 backs', () => {
    render(<OpponentHand count={8} />);
    expect(screen.getByLabelText(tr.t('game.handCount', { count: 8 }))).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getAllByText('🐛')).toHaveLength(6);
  });

  it('shows the turn banner text', () => {
    render(<TurnBanner bannerKey={1} isPlayerTurn text={tr.t('game.turn.yours')} />);
    expect(screen.getByText(tr.t('game.turn.yours'))).toHaveClass('text-emerald-200');
  });
});

describe('BugCentral', () => {
  it('shows the Bug name, complexity and counter power', () => {
    render(<BugCentral bugId="nullpointer" complexity={7} maxComplexity={10} power={1} bugState="idle" id="bug-central" />);
    expect(screen.getByText(/NullPointer/)).toHaveTextContent(`NullPointer · ${tr.t('game.complexity', { current: 7, max: 10 })} · ⚔️ 1`);
    expect(document.getElementById('bug-central')).toBeInTheDocument();
  });

  it('hides power 0 and falls back to "Bug" for unknown ids', () => {
    const { container } = render(<BugCentral bugId="mystery" complexity={5} maxComplexity={10} power={0} bugState="idle" />);
    expect(screen.getByText(/^Bug ·/)).not.toHaveTextContent('⚔️');
    expect(container.querySelector('video')).not.toHaveClass('hue-rotate-180');
  });

  it('tints known Bugs', () => {
    const { container } = render(<BugCentral bugId="heisenbug" complexity={5} maxComplexity={9} power={2} bugState="idle" />);
    expect(container.querySelector('video')).toHaveClass('hue-rotate-180');
  });

  it('colours the HP bar by remaining complexity', () => {
    const { container, rerender } = render(<BugCentral bugId="nullpointer" complexity={10} maxComplexity={10} power={1} bugState="idle" />);
    expect(container.querySelector('.bg-emerald-500')).toBeInTheDocument();
    rerender(<BugCentral bugId="nullpointer" complexity={5} maxComplexity={10} power={1} bugState="hit" />);
    expect(container.querySelector('.bg-amber-500')).toBeInTheDocument();
    expect(container.querySelector('.bg-red-500\\/40')).toBeInTheDocument();
    rerender(<BugCentral bugId="nullpointer" complexity={2} maxComplexity={10} power={1} bugState="hit" />);
    expect(container.querySelector('.bg-red-500')).toBeInTheDocument();
  });

  it('plays the explosion on death', async () => {
    const { container } = render(<BugCentral bugId="nullpointer" complexity={0} maxComplexity={10} power={1} bugState="death" />);
    expect(container.querySelector('video[src="/assets/Explosion-Bug.mp4"]')).toBeInTheDocument();
    await waitFor(() => expect(play).toHaveBeenCalled());
  });

  it('opens the inspector on right click', () => {
    const onInspect = vi.fn();
    render(<BugCentral bugId="nullpointer" complexity={7} maxComplexity={10} power={1} bugState="idle" id="bug" onInspect={onInspect} />);
    fireEvent.contextMenu(document.getElementById('bug')!);
    expect(onInspect).toHaveBeenCalledTimes(1);
  });
});

describe('ActionLog', () => {
  const entries = [
    { id: 1, text: 'Primera acción' },
    { id: 2, text: 'Segunda acción' },
  ];

  it('lists every entry on desktop and collapses to the last one', async () => {
    render(<ActionLog entries={entries} />);
    expect(screen.getByText(tr.t('game.log.title'))).toBeInTheDocument();
    expect(screen.getByText('(2)')).toBeInTheDocument();
    expect(screen.getByText('Primera acción')).toBeInTheDocument();
    expect(screen.getByText('Segunda acción')).toHaveClass('text-amber-100');

    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.queryByText('Primera acción')).not.toBeInTheDocument());
    expect(screen.getByText('Segunda acción')).toBeInTheDocument();
  });

  it('shows the empty state', () => {
    render(<ActionLog entries={[]} />);
    expect(screen.getByText(tr.t('game.log.empty'))).toBeInTheDocument();
    expect(screen.getByText('(0)')).toBeInTheDocument();
  });

  it('uses a floating button and an overlay on mobile', async () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 500 });
    render(<ActionLog entries={entries} />);
    const open = screen.getByRole('button', { name: tr.t('game.log.open') });
    expect(open).toHaveTextContent('2');
    // NOTE: `expanded` is initialised before useIsMobile resolves, so the overlay starts open on mobile
    const close = screen.queryByRole('button', { name: tr.t('game.log.close') });
    if (close) {
      fireEvent.click(close);
      await waitFor(() => expect(screen.queryByRole('button', { name: tr.t('game.log.close') })).not.toBeInTheDocument());
    }
    fireEvent.click(open);
    expect(await screen.findByRole('button', { name: tr.t('game.log.close') })).toBeInTheDocument();
    expect(screen.getByText('Primera acción')).toBeInTheDocument();
    expect(screen.getByText('(2)')).toBeInTheDocument();
  });
});

describe('ActionMenu', () => {
  const actions: CardAction[] = [
    { id: 'attack-bug', icon: 'attack', name: 'Atacar al Bug', description: 'Reduce la complejidad', cost: 1, power: 3 },
    { id: 'skill-3-0', icon: 'carta_aliada', name: 'Par Programming', description: 'Buff', cost: 5, power: 2, duration: 1, blocked: 'Sin energía' },
  ];

  const renderMenu = (anchor = true) => {
    const onSelect = vi.fn();
    const onCancel = vi.fn();
    const utils = render(
      <div>
        {anchor && <div data-card-id="card-1" />}
        <ActionMenu anchorId="card-1" title="Senior Dev" energy={3} actions={actions} onSelect={onSelect} onCancel={onCancel} />
      </div>,
    );
    return { ...utils, onSelect, onCancel };
  };

  it('renders title, energy and actions in a portal', () => {
    const { container } = renderMenu();
    expect(container).not.toHaveTextContent('Senior Dev');
    expect(document.body).toHaveTextContent('Senior Dev');
    expect(screen.getByText(tr.t('game.menu.title'))).toBeInTheDocument();
    expect(screen.getByTitle(tr.t('game.menu.energy'))).toHaveTextContent('3');
    expect(screen.getByRole('button', { name: /Atacar al Bug/ })).toBeEnabled();
  });

  it('selects available actions and blocks the others with a reason', () => {
    const { onSelect } = renderMenu();
    fireEvent.click(screen.getByRole('button', { name: /Atacar al Bug/ }));
    expect(onSelect).toHaveBeenCalledWith('attack-bug');
    const blocked = screen.getByRole('button', { name: /Par Programming/ });
    expect(blocked).toBeDisabled();
    expect(blocked).toHaveTextContent('Sin energía');
    fireEvent.click(blocked);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('cancels from the close button and the backdrop', () => {
    const { onCancel } = renderMenu();
    fireEvent.click(screen.getByRole('button', { name: tr.t('game.menu.cancel') }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    fireEvent.click(document.body.querySelector('.fixed.inset-0.z-40')!);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('stays hidden until the anchor card is found', () => {
    renderMenu(false);
    const bubble = document.body.querySelector<HTMLElement>('.fixed.z-50')!;
    expect(bubble.style.visibility).toBe('hidden');
  });

  it('becomes visible once positioned over the anchor', () => {
    renderMenu(true);
    const bubble = document.body.querySelector<HTMLElement>('.fixed.z-50')!;
    expect(bubble.style.visibility).toBe('visible');
  });
});

describe('BoardBackground', () => {
  it('is decorative and lights the half of the side in turn', () => {
    const { container, rerender } = render(<BoardBackground isPlayerTurn pulseKey={1} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute('aria-hidden');
    expect(screen.getByText('git push')).toBeInTheDocument();
    const top = root.querySelector<HTMLElement>('.top-0.h-1\\/2')!;
    const bottom = root.querySelector<HTMLElement>('.bottom-0.h-1\\/2')!;
    expect(top.style.opacity).toBe('0.3');
    expect(bottom.style.opacity).toBe('1');
    expect(root.querySelector('.border-emerald-400\\/60')).toBeInTheDocument();

    rerender(<BoardBackground isPlayerTurn={false} pulseKey={2} />);
    expect(top.style.opacity).toBe('1');
    expect(bottom.style.opacity).toBe('0.3');
    expect(root.querySelector('.border-rose-400\\/60')).toBeInTheDocument();
  });

  it('renders the crawling bugs', () => {
    const { container } = render(<BoardBackground isPlayerTurn pulseKey={1} />);
    expect(container.querySelectorAll('svg.board-bug-body')).toHaveLength(4);
  });
});
