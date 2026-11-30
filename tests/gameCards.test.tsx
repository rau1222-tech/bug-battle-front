import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CARD_DEFINITIONS, DEFAULT_CARD_IMAGE, type CardInstance } from '@/constants';
import type { Effect } from '@/constants/effects';
import { makeTranslator } from '@/i18n';
import CardFrame from '@/components/game/CardFrame';
import GameCard from '@/components/game/GameCard';
import CardBack from '@/components/game/CardBack';
import CardInspector from '@/components/game/CardInspector';
import DeckPile from '@/components/game/DeckPile';

const tr = makeTranslator('es');
const def = (id: string) => CARD_DEFINITIONS.find((c) => c.id === id)!;
const makeCard = (id: string, patch: Partial<CardInstance> = {}): CardInstance => ({
  instanceId: `${id}-1`,
  definition: def(id),
  cordura: def(id).corduraMax ?? 0,
  efectosActivos: [],
  disponible: true,
  ...patch,
});
const nameOf = (id: string) => tr.cardName(def(id));
const buff = (valor: number, turnosRestantes = 1): Effect => ({ tipo: 'buff_ataque', valor, turnosRestantes });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('CardFrame', () => {
  it('shows the translated card name as image alt and ribbon text', () => {
    render(<CardFrame card={makeCard('architect')} />);
    const img = screen.getByAltText(nameOf('architect'));
    expect(img).toBeInTheDocument();
    expect(screen.getByText(nameOf('architect'))).toBeInTheDocument();
  });

  it('shows the cost only while the card is not on the board', () => {
    // Architect: cost 3, power 2, sanity 5 → "3" only comes from the cost badge
    const { rerender } = render(<CardFrame card={makeCard('architect')} />);
    expect(screen.getByText('3')).toBeInTheDocument();
    rerender(<CardFrame card={makeCard('architect')} onBoard />);
    expect(screen.queryByText('3')).not.toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
  });

  it('shows buffed power including active effects', () => {
    render(<CardFrame card={makeCard('architect', { efectosActivos: [buff(2)] })} onBoard />);
    expect(screen.getByText('4')).toHaveClass('text-emerald-200');
  });

  it('renders consumables without power or sanity', () => {
    // Hotfix: cost 3, no power, no sanity
    render(<CardFrame card={makeCard('hotfix')} onBoard />);
    expect(screen.getByAltText(nameOf('hotfix'))).toBeInTheDocument();
    expect(screen.queryByText(/^\d+$/)).not.toBeInTheDocument();
  });

  it('greys out the art of an exhausted card on the board only', () => {
    const used = makeCard('mid-dev', { disponible: false });
    const { rerender } = render(<CardFrame card={used} onBoard />);
    expect(screen.getByAltText(nameOf('mid-dev')).style.filter).toContain('grayscale');
    rerender(<CardFrame card={used} />);
    expect(screen.getByAltText(nameOf('mid-dev')).style.filter).toBe('');
  });

  it('falls back to the default image once when the art fails to load', () => {
    render(<CardFrame card={makeCard('mid-dev', { definition: { ...def('mid-dev'), image: 'https://broken/img.png' } })} />);
    const img = screen.getByAltText(nameOf('mid-dev')) as HTMLImageElement;
    expect(img.getAttribute('src')).toBe('https://broken/img.png');
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe(DEFAULT_CARD_IMAGE);
    expect(img.dataset.fallbackApplied).toBe('true');
    img.setAttribute('src', 'other.png');
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe('other.png');
  });

  it('floats the sanity delta when the sanity changes', () => {
    const card = makeCard('architect');
    const { rerender } = render(<CardFrame card={card} onBoard />);
    rerender(<CardFrame card={{ ...card, cordura: 3 }} onBoard />);
    expect(screen.getByText('-2')).toHaveClass('text-red-400');
    rerender(<CardFrame card={{ ...card, cordura: 4 }} onBoard />);
    expect(screen.getByText('+1')).toHaveClass('text-emerald-300');
  });
});

describe('GameCard', () => {
  it('selects a table card on click when enabled', () => {
    const onSelect = vi.fn();
    render(<GameCard card={makeCard('mid-dev')} onSelect={onSelect} />);
    fireEvent.click(screen.getByAltText(nameOf('mid-dev')));
    expect(onSelect).toHaveBeenCalledWith('mid-dev-1');
  });

  it('ignores clicks when disabled', () => {
    const onSelect = vi.fn();
    render(<GameCard card={makeCard('mid-dev')} disabled onSelect={onSelect} />);
    fireEvent.click(screen.getByAltText(nameOf('mid-dev')));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('only lets consumables be clicked from the hand', () => {
    const onSelect = vi.fn();
    const { unmount } = render(<GameCard card={makeCard('mid-dev')} inHand onSelect={onSelect} />);
    fireEvent.click(screen.getByAltText(nameOf('mid-dev')));
    expect(onSelect).not.toHaveBeenCalled();
    unmount();
    render(<GameCard card={makeCard('hotfix')} inHand onSelect={onSelect} />);
    fireEvent.click(screen.getByAltText(nameOf('hotfix')));
    expect(onSelect).toHaveBeenCalledWith('hotfix-1');
  });

  it('opens the inspector on right click', () => {
    const onInspect = vi.fn();
    const card = makeCard('mid-dev');
    render(<GameCard card={card} onInspect={onInspect} />);
    fireEvent.contextMenu(screen.getByAltText(nameOf('mid-dev')));
    expect(onInspect).toHaveBeenCalledWith(card);
  });

  it('opens the inspector on long press and swallows the release click', () => {
    vi.useFakeTimers();
    const onInspect = vi.fn();
    const onSelect = vi.fn();
    render(<GameCard card={makeCard('mid-dev')} onInspect={onInspect} onSelect={onSelect} />);
    const img = screen.getByAltText(nameOf('mid-dev'));
    fireEvent.pointerDown(img);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onInspect).toHaveBeenCalledTimes(1);
    fireEvent.pointerUp(img);
    fireEvent.click(img);
    expect(onSelect).not.toHaveBeenCalled();
    // A normal click afterwards still selects
    fireEvent.click(img);
    expect(onSelect).toHaveBeenCalledWith('mid-dev-1');
  });

  it('does not inspect when the press is released early', () => {
    vi.useFakeTimers();
    const onInspect = vi.fn();
    render(<GameCard card={makeCard('mid-dev')} onInspect={onInspect} />);
    const img = screen.getByAltText(nameOf('mid-dev'));
    fireEvent.pointerDown(img);
    fireEvent.pointerUp(img);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(onInspect).not.toHaveBeenCalled();
  });
});

describe('CardBack', () => {
  it('renders a face-down card in both sizes', () => {
    const { container, rerender } = render(<CardBack />);
    expect(screen.getByText('🐛')).toBeInTheDocument();
    expect(container.firstElementChild?.className).toContain('w-[3.6rem]');
    rerender(<CardBack size="sm" />);
    expect(container.firstElementChild?.className).toContain('w-[2.4rem]');
  });
});

describe('CardInspector', () => {
  it('describes an ally programmer with stats, attack and skills', () => {
    render(<CardInspector card={makeCard('senior-dev')} side="ally" onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: nameOf('senior-dev') });
    const d = within(dialog);
    expect(d.getByRole('heading', { name: nameOf('senior-dev') })).toBeInTheDocument();
    expect(d.getByText(tr.t('common.rarity.epico'))).toBeInTheDocument();
    expect(d.getByText(tr.t('common.cardType.programador'))).toBeInTheDocument();
    expect(d.getByText(tr.t('game.inspect.ally'))).toBeInTheDocument();
    expect(d.getByText(tr.cardDescription(def('senior-dev')))).toBeInTheDocument();
    expect(d.getByText(tr.t('game.inspect.sanity'))).toBeInTheDocument();
    expect(d.getByText('4/4')).toBeInTheDocument();
    expect(d.getByText(tr.t('game.inspect.attackBug'))).toBeInTheDocument();
    expect(d.getByText(tr.t('game.inspect.skills'))).toBeInTheDocument();
    expect(d.getByText(tr.skillNameById(3))).toBeInTheDocument();
    expect(d.getByText(tr.t('game.inspect.duration', { turns: 2 }))).toBeInTheDocument();
    expect(d.getByText(tr.t('game.inspect.target.carta_aliada'))).toBeInTheDocument();
    expect(d.queryByText(tr.t('game.inspect.used'))).not.toBeInTheDocument();
  });

  it('marks enemy, used cards and shows the QA attack', () => {
    render(<CardInspector card={makeCard('qa-lead', { disponible: false })} side="enemy" onClose={vi.fn()} />);
    expect(screen.getByText(tr.t('game.inspect.enemy'))).toBeInTheDocument();
    expect(screen.getByText(tr.t('game.inspect.used'))).toBeInTheDocument();
    expect(screen.getByText(tr.t('game.inspect.attackEnemy'))).toBeInTheDocument();
  });

  it('shows "no skills" for a vanilla card and the power change with active effects', () => {
    render(<CardInspector card={makeCard('junior-dev', { efectosActivos: [buff(2, 2)] })} side="ally" onClose={vi.fn()} />);
    expect(screen.getByText(tr.t('game.inspect.noSkills'))).toBeInTheDocument();
    expect(screen.getByText('(1)')).toBeInTheDocument();
    expect(screen.getByText(tr.t('game.inspect.activeEffects'))).toBeInTheDocument();
    expect(screen.getByText(tr.t('game.inspect.effectType.buff_ataque', { value: 2 }))).toBeInTheDocument();
    expect(screen.getByText(`· ${tr.t('game.inspect.turnsLeft', { turns: 2 })}`)).toBeInTheDocument();
  });

  it('shows the effect section and no combat stats for consumables', () => {
    render(<CardInspector card={makeCard('hotfix')} side="ally" onClose={vi.fn()} />);
    expect(screen.getByText(tr.t('game.inspect.effect'))).toBeInTheDocument();
    expect(screen.queryByText(tr.t('game.inspect.power'))).not.toBeInTheDocument();
    expect(screen.queryByText(tr.t('game.inspect.attack'))).not.toBeInTheDocument();
    expect(screen.getByText(tr.t('game.inspect.target.bug'))).toBeInTheDocument();
  });

  it('closes with Escape', () => {
    const onClose = vi.fn();
    render(<CardInspector card={makeCard('mid-dev')} side="ally" onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores the click right after opening, then closes on click', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    const onClose = vi.fn();
    render(<CardInspector card={makeCard('mid-dev')} side="ally" onClose={onClose} />);
    const dialog = screen.getByRole('dialog');
    now.mockReturnValue(1_100);
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();
    now.mockReturnValue(1_400);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('DeckPile', () => {
  it('shows the label and count with at most 6 stacked backs', () => {
    const { rerender } = render(<DeckPile count={14} label="Mazo" />);
    expect(screen.getByText('Mazo')).toBeInTheDocument();
    expect(screen.getByText('14')).toBeInTheDocument();
    expect(screen.getAllByText('🐛')).toHaveLength(6);
    rerender(<DeckPile count={2} label="Mazo" side="opponent" />);
    expect(screen.getByText('2')).toBeInTheDocument();
  });

  it('shows no backs for an empty deck', () => {
    render(<DeckPile count={0} label="Mazo" />);
    expect(screen.queryByText('🐛')).not.toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('animates a card flying out when the count drops', async () => {
    const { rerender } = render(<DeckPile count={3} label="Mazo" />);
    expect(screen.getAllByText('🐛')).toHaveLength(3);
    rerender(<DeckPile count={2} label="Mazo" />);
    // 2 stacked backs + the card being drawn
    expect(screen.getAllByText('🐛')).toHaveLength(3);
    await waitFor(() => expect(screen.getAllByText('🐛')).toHaveLength(2), { timeout: 2000 });
  });

  it('does not animate when the count grows', () => {
    const { rerender } = render(<DeckPile count={2} label="Mazo" />);
    rerender(<DeckPile count={3} label="Mazo" />);
    expect(screen.getAllByText('🐛')).toHaveLength(3);
  });
});
