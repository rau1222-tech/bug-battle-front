import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GachaScreen from '@/components/gacha/GachaScreen';
import { CARD_DEFINITIONS } from '@/constants';
import { makeTranslator } from '@/i18n';
import type { Banner } from '@/lib/banners';

const { t, cardNameById } = makeTranslator('es');

const g = vi.hoisted(() => ({
  admin: false,
  coins: 300,
  collectionLoading: false,
  collection: {} as Record<string, number>,
  buyPack: vi.fn(),
  banners: [] as unknown[],
  bannersLoading: false,
  bannersError: null as string | null,
  saveBanner: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/contexts/AuthContext', () => ({ useAuthContext: () => ({ user: { id: 'u1' }, profile: { admin: g.admin } }) }));
vi.mock('@/hooks/useCards', async () => {
  const { CARD_DEFINITIONS: cards } = await import('@/constants');
  return { useCards: () => ({ cards, loading: false }) };
});
vi.mock('@/hooks/useBanners', () => ({
  useBanners: () => ({ banners: g.banners, loading: g.bannersLoading, error: g.bannersError, saveBanner: g.saveBanner, refresh: vi.fn() }),
}));
vi.mock('@/hooks/useCollection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useCollection')>()),
  useCollection: () => ({ collection: g.collection, coins: g.coins, loading: g.collectionLoading, error: null, refresh: vi.fn(), buyPack: g.buyPack }),
}));
vi.mock('@/hooks/useLocalAiStatus', () => ({
  useLocalAiStatus: () => ({ health: null, unreachable: false, busy: false, prepare: vi.fn(), cancel: vi.fn(), refresh: vi.fn() }),
}));
// The banner chat has its own tests (BannerChatSheet.test.tsx)
vi.mock('@/components/gacha/BannerChatSheet', () => ({ default: () => null }));

const banner = (id: string, titulo: string, cards: [string, number][], patch: Partial<Banner> = {}): Banner => ({
  id,
  titulo,
  fechaInicio: '2026-01-01T00:00:00Z',
  fechaFin: '2099-01-01T00:00:00Z',
  coste: 100,
  cartasPorSobre: 3,
  cards: cards.map(([cardId, pesoAparicion]) => ({ cardId, pesoAparicion })),
  ...patch,
});
const BACKEND = banner('b-back', 'Backend', [['senior-dev', 1], ['hotfix', 3]]);
const QA = banner('b-qa', 'QA Team', [['qa-lead', 1]], { coste: 250, cartasPorSobre: 5 });
const FUTURE = banner('b-future', 'Futuro', [['architect', 1]], { fechaInicio: '2098-01-01T00:00:00Z' });
const PAST = banner('b-past', 'Pasado', [['architect', 1]], { fechaInicio: '2020-01-01T00:00:00Z', fechaFin: '2020-02-01T00:00:00Z' });
const EMPTY = banner('b-empty', 'Vacío', []);

const renderScreen = () => {
  const onBack = vi.fn();
  render(
    <>
      <Toaster />
      <GachaScreen onBack={onBack} />
    </>,
  );
  return onBack;
};
const bannerButton = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title}`) });
const packButton = (b: Banner) => screen.getByText(t('gacha.packInfo', { cost: b.coste, count: b.cartasPorSobre })).closest('button')!;
const pool = () => screen.getByText(t('gacha.bannerCards')).nextElementSibling as HTMLElement;

beforeEach(() => {
  g.admin = false;
  g.coins = 300;
  g.collectionLoading = false;
  g.collection = { 'senior-dev': 2, hotfix: 1 };
  g.buyPack.mockReset();
  g.banners = [BACKEND, QA, FUTURE, PAST];
  g.bannersLoading = false;
  g.bannersError = null;
  g.saveBanner.mockReset().mockResolvedValue('b-back');
});

describe('GachaScreen shop', () => {
  it('shows coins and only active banners to players, selecting the first one', () => {
    renderScreen();
    expect(screen.getByText('300')).toBeInTheDocument();
    expect(bannerButton('Backend')).toBeInTheDocument();
    expect(bannerButton('QA Team')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Futuro/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pasado/ })).not.toBeInTheDocument();
    expect(screen.queryByText(t('gacha.newBanner'))).not.toBeInTheDocument();
    expect(packButton(BACKEND)).toBeEnabled();
  });

  it('lists the pool sorted by weight with probabilities and the max-copies badge', () => {
    renderScreen();
    const rows = within(pool()).getAllByText(/%$/).map((el) => el.parentElement!);
    expect(rows[0]).toHaveTextContent(cardNameById('hotfix'));
    expect(rows[0]).toHaveTextContent('75.0%');
    expect(rows[1]).toHaveTextContent(cardNameById('senior-dev'));
    expect(rows[1]).toHaveTextContent('25.0%');
    expect(within(rows[1]).getByTitle(t('gacha.maxedTitle', { max: 2 }))).toHaveTextContent(t('gacha.maxBadge'));
    expect(within(rows[0]).queryByText(t('gacha.maxBadge'))).not.toBeInTheDocument();
  });

  it('switches banners', () => {
    renderScreen();
    fireEvent.click(bannerButton('QA Team'));
    expect(packButton(QA)).toBeInTheDocument();
    expect(within(pool()).getByText(cardNameById('qa-lead'))).toBeInTheDocument();
    expect(within(pool()).getByText('100.0%')).toBeInTheDocument();
    expect(within(pool()).queryByText(cardNameById('hotfix'))).not.toBeInTheDocument();
  });

  it('keeps every card available when the banner contains more than six cards', () => {
    const available = CARD_DEFINITIONS.slice(0, 7);
    g.banners = [banner('large', 'Large pool', available.map((card) => [card.id, 1]))];
    renderScreen();

    expect(within(pool()).getAllByText(/%$/)).toHaveLength(7);
    for (const card of available) {
      expect(within(pool()).getByText(cardNameById(card.id))).toBeInTheDocument();
    }
  });

  it('blocks buying without enough gold', () => {
    g.coins = 150;
    renderScreen();
    expect(packButton(BACKEND)).toBeEnabled();
    fireEvent.click(bannerButton('QA Team'));
    expect(packButton(QA)).toBeDisabled();
    expect(within(packButton(QA)).getByText(t('gacha.notEnoughCoins'))).toBeInTheDocument();
    fireEvent.click(packButton(QA));
    expect(g.buyPack).not.toHaveBeenCalled();
  });

  it('does not report missing gold while the collection is loading, but still blocks buying', () => {
    g.coins = 0;
    g.collectionLoading = true;
    renderScreen();
    expect(screen.queryByText(t('gacha.notEnoughCoins'))).not.toBeInTheDocument();
    expect(packButton(BACKEND)).toBeDisabled();
  });

  it('shows loading, error and empty states for banners', () => {
    g.bannersLoading = true;
    const first = render(<GachaScreen onBack={vi.fn()} />);
    expect(screen.getByText(t('gacha.loadingBanners'))).toBeInTheDocument();
    first.unmount();

    g.bannersLoading = false;
    g.bannersError = 'boom';
    const second = render(<GachaScreen onBack={vi.fn()} />);
    expect(screen.getByText(t('gacha.loadError', { error: 'boom' }))).toBeInTheDocument();
    second.unmount();

    g.bannersError = null;
    g.banners = [FUTURE];
    render(<GachaScreen onBack={vi.fn()} />);
    expect(screen.getByText(t('gacha.noBanners'))).toBeInTheDocument();
    expect(screen.queryByText(t('gacha.bannerCards'))).not.toBeInTheDocument();
  });

  it('shows the collection with owned quantities and calls onBack', () => {
    const onBack = renderScreen();
    const summary = screen.getByText(t('gacha.collection')).parentElement!.nextElementSibling as HTMLElement;
    expect(within(summary).getAllByText(/^×\d$/)).toHaveLength(CARD_DEFINITIONS.length);
    expect(within(summary).getByText(cardNameById('senior-dev')).parentElement!.parentElement).toHaveTextContent('×2');
    fireEvent.click(screen.getByRole('button', { name: /cd \.\./ }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('GachaScreen for admins', () => {
  beforeEach(() => {
    g.admin = true;
    g.banners = [BACKEND, FUTURE, PAST, EMPTY];
  });

  it('shows every banner with its status and explains why it cannot be bought', () => {
    renderScreen();
    expect(within(bannerButton('Backend')).getByText(t('gacha.status.activo'))).toBeInTheDocument();
    expect(within(bannerButton('Futuro')).getByText(t('gacha.status.programado'))).toBeInTheDocument();
    expect(within(bannerButton('Pasado')).getByText(t('gacha.status.finalizado'))).toBeInTheDocument();

    fireEvent.click(bannerButton('Futuro'));
    expect(within(packButton(FUTURE)).getByText(t('gacha.notStarted'))).toBeInTheDocument();
    expect(packButton(FUTURE)).toBeDisabled();
    fireEvent.click(bannerButton('Pasado'));
    expect(within(packButton(PAST)).getByText(t('gacha.ended'))).toBeInTheDocument();
    expect(packButton(PAST)).toBeDisabled();
    fireEvent.click(bannerButton('Vacío'));
    expect(within(packButton(EMPTY)).getByText(t('gacha.noCards'))).toBeInTheDocument();
    expect(packButton(EMPTY)).toBeDisabled();
  });

  it('opens the editor for a new banner', async () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: t('gacha.newBanner') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(t('gacha.editor.newTitle'))).toBeInTheDocument();
  });

  it('edits the selected banner and saves it', async () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: t('gacha.editBanner') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByDisplayValue('Backend')).toBeInTheDocument();
    fireEvent.submit(within(dialog).getByRole('button', { name: t('gacha.editor.save') }).closest('form')!);
    expect(await screen.findByText(t('gacha.bannerUpdated'))).toBeInTheDocument();
    expect(g.saveBanner).toHaveBeenCalledWith('b-back', expect.objectContaining({ titulo: 'Backend', coste: 100, cartasPorSobre: 3 }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

describe('GachaScreen pack opening', () => {
  it('opens a pack, reveals cards one by one, reports duplicate gold and returns to the shop', async () => {
    g.buyPack.mockResolvedValue([
      { cardId: 'hotfix', repetida: false, oro: 0 },
      { cardId: 'senior-dev', repetida: true, oro: 40 },
      { cardId: 'unknown-card', repetida: false, oro: 0 },
    ]);
    renderScreen();
    fireEvent.click(packButton(BACKEND));
    expect(g.buyPack).toHaveBeenCalledWith('b-back');
    expect(await screen.findByText(t('gacha.opening'))).toBeInTheDocument();

    expect(await screen.findByText(t('gacha.newRecruits'), undefined, { timeout: 4000 })).toBeInTheDocument();
    // Unknown cards are skipped, the first card is face up and the next one is hidden
    expect(screen.getAllByText('❓')).toHaveLength(1);
    expect(screen.getByAltText(cardNameById('hotfix'))).toBeInTheDocument();
    expect(screen.queryByText(t('gacha.duplicateGold', { max: 2 }), { exact: false })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: t('gacha.revealNext') }));
    expect(screen.queryByText('❓')).not.toBeInTheDocument();
    expect(screen.getByText(t('gacha.duplicate'))).toBeInTheDocument();
    expect(screen.getAllByText('+40 🪙')).toHaveLength(2);
    expect(screen.getByText(t('gacha.duplicateGold', { max: 2 }), { exact: false })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: t('gacha.collect') }));
    expect(await screen.findByText(t('gacha.bannerCards'), undefined, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.queryByText(t('gacha.newRecruits'))).not.toBeInTheDocument();
  });

  it('shows the error and stays in the shop when buying fails', async () => {
    g.buyPack.mockRejectedValueOnce(new Error('Sin stock')).mockRejectedValueOnce('x');
    renderScreen();
    await act(async () => fireEvent.click(packButton(BACKEND)));
    expect(await screen.findByText('Sin stock')).toBeInTheDocument();
    expect(packButton(BACKEND)).toBeEnabled();
    await act(async () => fireEvent.click(packButton(BACKEND)));
    expect(await screen.findByText(t('gacha.openError'))).toBeInTheDocument();
    expect(screen.queryByText(t('gacha.opening'))).not.toBeInTheDocument();
  });

  it('ignores clicks while a purchase is in flight', async () => {
    g.buyPack.mockReturnValue(new Promise(() => {}));
    renderScreen();
    fireEvent.click(packButton(BACKEND));
    await waitFor(() => expect(packButton(BACKEND)).toBeDisabled());
    fireEvent.click(packButton(BACKEND));
    expect(g.buyPack).toHaveBeenCalledTimes(1);
  });
});
