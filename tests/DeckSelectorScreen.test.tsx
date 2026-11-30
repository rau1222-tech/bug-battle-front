import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DeckSelectorScreen from '@/components/decks/DeckSelectorScreen';
import DeckCardThumb from '@/components/decks/DeckCardThumb';
import { CARD_DEFINITIONS, CARD_INSPECT_HOLD_MS, DEFAULT_CARD_IMAGE, type CardTemplate } from '@/constants';
import type { DeckSummary } from '@/hooks/useDecks';
import { makeTranslator } from '@/i18n';

const { t, cardName, cardDescription } = makeTranslator('es');

const m = vi.hoisted(() => ({
  auth: { user: { id: 'u1' } as { id: string } | null, loading: false },
  decks: [] as unknown[],
  loading: false,
  refresh: vi.fn(),
  getActiveDeckId: vi.fn(),
  setActiveDeckId: vi.fn(),
  deleteDeckRecord: vi.fn(),
  duplicateDeck: vi.fn(),
  useDecksArg: undefined as unknown,
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => m.auth }));
vi.mock('@/hooks/useDecks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useDecks')>()),
  useDecks: (userId: unknown) => {
    m.useDecksArg = userId;
    return { decks: m.decks, loading: m.loading, refresh: m.refresh };
  },
  getActiveDeckId: m.getActiveDeckId,
  setActiveDeckId: m.setActiveDeckId,
  deleteDeckRecord: m.deleteDeckRecord,
  duplicateDeck: m.duplicateDeck,
}));

const deck = (id: string, name: string, patch: Partial<DeckSummary> = {}): DeckSummary => ({
  id,
  name,
  cover_emoji: '🐞',
  is_preset: false,
  user_id: 'u1',
  cards: [],
  total: 20,
  programadores: 12,
  qas: 6,
  consumibles: 2,
  ...patch,
});
const PRESET = deck('p1', 'Preset Uno', { is_preset: true, user_id: null, consumibles: 0 });
const MINE = deck('d1', 'Mi Mazo');
const BROKEN = deck('d2', 'Incompleto', { total: 12 });

const card = (name: string) => screen.getByRole('heading', { name }).closest('div.relative') as HTMLElement;

const renderScreen = () => {
  const props = { onBack: vi.fn(), onPlay: vi.fn(), onCreate: vi.fn(), onEdit: vi.fn() };
  render(
    <>
      <Toaster />
      <DeckSelectorScreen {...props} />
    </>,
  );
  return props;
};

beforeEach(() => {
  m.auth = { user: { id: 'u1' }, loading: false };
  m.decks = [PRESET, MINE, BROKEN];
  m.loading = false;
  m.refresh.mockReset().mockResolvedValue(undefined);
  m.getActiveDeckId.mockReset().mockResolvedValue(null);
  m.setActiveDeckId.mockReset().mockResolvedValue(undefined);
  m.deleteDeckRecord.mockReset().mockResolvedValue(undefined);
  m.duplicateDeck.mockReset().mockResolvedValue(undefined);
  window.confirm = vi.fn(() => true);
});

describe('DeckSelectorScreen', () => {
  it('shows a spinner while loading', () => {
    m.loading = true;
    renderScreen();
    expect(screen.queryByText(t('decks.selector.presets'))).not.toBeInTheDocument();
    expect(document.querySelector('.animate-spin')).not.toBeNull();
  });

  it('splits presets and own decks, with stats and validity', async () => {
    renderScreen();
    expect(screen.getByText(t('decks.selector.presets'))).toBeInTheDocument();
    expect(screen.getByText(t('decks.selector.createdMany', { count: 2 }))).toBeInTheDocument();
    const preset = card('Preset Uno');
    expect(within(preset).getByText(t('decks.selector.badgePreset'))).toBeInTheDocument();
    expect(within(preset).queryByTitle(t('decks.selector.edit'))).not.toBeInTheDocument();
    expect(within(preset).queryByTitle(t('decks.selector.delete'))).not.toBeInTheDocument();
    expect(within(preset).queryByText(t('decks.stat.cons'))).not.toBeInTheDocument();

    const mine = card('Mi Mazo');
    expect(within(mine).getByText(t('decks.selector.badgeMine'))).toBeInTheDocument();
    expect(within(mine).getByText('20/20')).toBeInTheDocument();
    expect(within(mine).getByText(t('decks.stat.cons'))).toBeInTheDocument();

    const broken = card('Incompleto');
    expect(within(broken).getByText('12/20')).toHaveClass('text-red-400');
    expect(within(broken).getByRole('button', { name: t('decks.selector.play') })).toBeDisabled();
    expect(within(broken).getByTitle(t('decks.selector.setActive'))).toBeDisabled();
    await waitFor(() => expect(m.getActiveDeckId).toHaveBeenCalledWith('u1'));
    expect(m.useDecksArg).toBe('u1');
  });

  it('uses the singular subtitle with one deck', () => {
    m.decks = [MINE];
    renderScreen();
    expect(screen.getByText(t('decks.selector.createdOne', { count: 1 }))).toBeInTheDocument();
  });

  it('marks the stored active deck', async () => {
    m.getActiveDeckId.mockResolvedValue('d1');
    renderScreen();
    expect(await within(card('Mi Mazo')).findByText(t('decks.selector.active'))).toBeInTheDocument();
    expect(within(card('Mi Mazo')).queryByTitle(t('decks.selector.setActive'))).not.toBeInTheDocument();
  });

  it('wires back, create and edit', () => {
    const props = renderScreen();
    fireEvent.click(screen.getByRole('button', { name: /cd \.\./ }));
    fireEvent.click(screen.getByRole('button', { name: t('decks.selector.createNew') }));
    fireEvent.click(within(card('Mi Mazo')).getByTitle(t('decks.selector.edit')));
    expect(props.onBack).toHaveBeenCalledTimes(1);
    expect(props.onCreate).toHaveBeenCalledTimes(1);
    expect(props.onEdit).toHaveBeenCalledWith(MINE);
  });

  it('plays a deck after saving it as active', async () => {
    const props = renderScreen();
    fireEvent.click(within(card('Preset Uno')).getByRole('button', { name: t('decks.selector.play') }));
    await waitFor(() => expect(props.onPlay).toHaveBeenCalledWith(PRESET));
    expect(m.setActiveDeckId).toHaveBeenCalledWith('u1', 'p1');
  });

  it('still plays when saving the active deck fails, reporting the error', async () => {
    m.setActiveDeckId.mockRejectedValue(new Error('offline'));
    const props = renderScreen();
    fireEvent.click(within(card('Mi Mazo')).getByRole('button', { name: t('decks.selector.play') }));
    expect(await screen.findByText('offline')).toBeInTheDocument();
    expect(props.onPlay).toHaveBeenCalledWith(MINE);
  });

  it('sets a deck as active', async () => {
    renderScreen();
    // Let the initial active-deck lookup settle; a late answer would overwrite the selection
    await act(async () => undefined);
    fireEvent.click(within(card('Mi Mazo')).getByTitle(t('decks.selector.setActive')));
    expect(await screen.findByText(t('decks.selector.selected', { name: 'Mi Mazo' }))).toBeInTheDocument();
    expect(within(card('Mi Mazo')).getByText(t('decks.selector.active'))).toBeInTheDocument();
    expect(m.setActiveDeckId).toHaveBeenCalledWith('u1', 'd1');
  });

  it('duplicates a deck and refreshes', async () => {
    renderScreen();
    fireEvent.click(within(card('Preset Uno')).getByTitle(t('decks.selector.duplicate')));
    expect(await screen.findByText(t('decks.selector.duplicated', { name: 'Preset Uno' }))).toBeInTheDocument();
    expect(m.duplicateDeck).toHaveBeenCalledWith(PRESET);
    expect(m.refresh).toHaveBeenCalled();
  });

  it('reports duplicate errors and disables the deck while busy', async () => {
    let reject!: (e: unknown) => void;
    m.duplicateDeck.mockImplementation(() => new Promise((_, r) => (reject = r)));
    renderScreen();
    fireEvent.click(within(card('Mi Mazo')).getByTitle(t('decks.selector.duplicate')));
    await waitFor(() => expect(within(card('Mi Mazo')).getByTitle(t('decks.selector.delete'))).toBeDisabled());
    expect(within(card('Mi Mazo')).getByRole('button', { name: t('decks.selector.play') })).toBeDisabled();
    await act(async () => reject('nope'));
    expect(await screen.findByText(t('decks.selector.duplicateError'))).toBeInTheDocument();
    expect(within(card('Mi Mazo')).getByTitle(t('decks.selector.delete'))).toBeEnabled();
    expect(m.refresh).not.toHaveBeenCalled();
  });

  it('does not delete when the confirmation is cancelled', () => {
    window.confirm = vi.fn(() => false);
    renderScreen();
    fireEvent.click(within(card('Mi Mazo')).getByTitle(t('decks.selector.delete')));
    expect(window.confirm).toHaveBeenCalledWith(t('decks.selector.deleteConfirm', { name: 'Mi Mazo' }));
    expect(m.deleteDeckRecord).not.toHaveBeenCalled();
  });

  it('deletes the active deck and clears the active selection', async () => {
    m.getActiveDeckId.mockResolvedValue('d1');
    renderScreen();
    await within(card('Mi Mazo')).findByText(t('decks.selector.active'));
    fireEvent.click(within(card('Mi Mazo')).getByTitle(t('decks.selector.delete')));
    expect(await screen.findByText(t('decks.selector.deleted'))).toBeInTheDocument();
    expect(m.deleteDeckRecord).toHaveBeenCalledWith('d1');
    expect(m.setActiveDeckId).toHaveBeenCalledWith('u1', null);
    expect(m.refresh).toHaveBeenCalled();
  });

  it('deletes an inactive deck without touching the active one, and reports errors', async () => {
    m.deleteDeckRecord.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
    renderScreen();
    fireEvent.click(within(card('Incompleto')).getByTitle(t('decks.selector.delete')));
    expect(await screen.findByText(t('decks.selector.deleted'))).toBeInTheDocument();
    expect(m.setActiveDeckId).not.toHaveBeenCalled();
    fireEvent.click(within(card('Mi Mazo')).getByTitle(t('decks.selector.delete')));
    expect(await screen.findByText('denied')).toBeInTheDocument();
  });

  it('does not look up the active deck without a user', () => {
    m.auth = { user: null, loading: false };
    renderScreen();
    expect(m.getActiveDeckId).not.toHaveBeenCalled();
    expect(m.useDecksArg).toBeUndefined();
  });
});

describe('DeckCardThumb', () => {
  const def = CARD_DEFINITIONS.find((c) => c.potencia !== undefined)!;
  const consumable = CARD_DEFINITIONS.find((c) => c.tipo === 'consumible')!;

  it('renders a static thumb with name, cost, power, description and quantity', () => {
    render(<DeckCardThumb def={def} quantity={2} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByAltText(cardName(def))).toBeInTheDocument();
    expect(screen.getByText(`⚡${def.coste}`)).toBeInTheDocument();
    expect(screen.getByText(`⚔️${def.potencia}`)).toBeInTheDocument();
    expect(screen.getByText('×2')).toBeInTheDocument();
    expect(screen.getByText(cardDescription(def), { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText(t(`decks.typeShort.${def.tipo}`))).toBeInTheDocument();
  });

  it('hides power for consumables and description/rarity when small', () => {
    render(<DeckCardThumb def={consumable} small quantity={0} />);
    expect(screen.queryByText(/⚔️/)).not.toBeInTheDocument();
    expect(screen.queryByText(cardDescription(consumable), { selector: 'p' })).not.toBeInTheDocument();
    expect(screen.queryByText(/^×/)).not.toBeInTheDocument();
  });

  it('shows ownership and a locked state without copies', () => {
    const { rerender } = render(<DeckCardThumb def={def} owned={3} />);
    expect(screen.getByText(t('decks.thumb.owned', { count: 3 }))).toBeInTheDocument();
    rerender(<DeckCardThumb def={def} owned={0} />);
    expect(screen.getByText(t('decks.thumb.noCopies'))).toBeInTheDocument();
    expect(screen.getByTitle(t('decks.thumb.lockedTitle'))).toHaveClass('grayscale');
  });

  it('is a button when clickable, and respects disabled while staying inspectable', () => {
    const onClick = vi.fn();
    const onInspect = vi.fn();
    const { rerender } = render(<DeckCardThumb def={def} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<DeckCardThumb def={def} onClick={onClick} onInspect={onInspect} disabled />);
    // aria-disabled (not disabled) so the long press still reaches the element
    expect(screen.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button')).toBeEnabled();
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
    fireEvent.contextMenu(screen.getByRole('button'));
    expect(onInspect).toHaveBeenCalledWith(def);
  });

  it('opens the inspector on long press and swallows the release click', () => {
    vi.useFakeTimers();
    try {
      const onClick = vi.fn();
      const onInspect = vi.fn();
      render(<DeckCardThumb def={def} onClick={onClick} onInspect={onInspect} />);
      const button = screen.getByRole('button');
      fireEvent.pointerDown(button, { pointerType: 'touch', clientX: 0, clientY: 0 });
      act(() => vi.advanceTimersByTime(CARD_INSPECT_HOLD_MS));
      fireEvent.pointerUp(button);
      fireEvent.click(button);
      expect(onInspect).toHaveBeenCalledTimes(1);
      expect(onClick).not.toHaveBeenCalled();
      fireEvent.click(button);
      expect(onClick).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('has no inspect handlers without onInspect', () => {
    const onClick = vi.fn();
    render(<DeckCardThumb def={def} onClick={onClick} />);
    fireEvent.contextMenu(screen.getByRole('button'));
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('falls back to the default image once when the image fails', () => {
    const custom: CardTemplate = { ...def, image: 'https://broken/img.png' };
    render(<DeckCardThumb def={custom} />);
    const img = screen.getByAltText(cardName(custom)) as HTMLImageElement;
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe(DEFAULT_CARD_IMAGE);
    expect(img.dataset.fallbackApplied).toBe('true');
    img.src = 'https://other/x.png';
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe('https://other/x.png');
  });
});
