import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DECK_SIZE, MAX_COPIES } from '@/constants';
import { AuthContext } from '@/contexts/AuthContext';
import type { DeckSummary } from '@/hooks/useDecks';
import type { Profile } from '@/hooks/useProfile';
import { makeTranslator } from '@/i18n';
import { ROUTES } from '@/routes';
import OnlinePage from '@/pages/OnlinePage';

const m = vi.hoisted(() => ({
  decks: { decks: [] as unknown[], loading: false },
  getActiveDeckId: vi.fn(),
  createMatch: vi.fn(),
  joinMatch: vi.fn(),
  findRandomMatch: vi.fn(),
  cancelRandomMatch: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useDecks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useDecks')>()),
  useDecks: () => m.decks,
  getActiveDeckId: m.getActiveDeckId,
}));
vi.mock('@/hooks/useOnlineMatch', () => ({
  createMatch: m.createMatch,
  joinMatch: m.joinMatch,
  findRandomMatch: m.findRandomMatch,
  cancelRandomMatch: m.cancelRandomMatch,
}));
// BackButton's framer-motion `steps()` easing is not supported in jsdom
vi.mock('@/components/ui/BackButton', () => ({ default: ({ onClick }: { onClick: () => void }) => <button onClick={onClick}>back</button> }));

const tr = makeTranslator('es');
const user = { id: 'u1', email: 'ana@test.dev', user_metadata: {} } as unknown as User;
const profile: Profile = { id: 'u1', display_name: 'Ana', avatar_url: null, gold: 0, wins: 0, losses: 0, active_deck_id: null, admin: false };
const deck = (id: string, patch: Partial<DeckSummary> = {}): DeckSummary => ({
  id,
  name: `Mazo ${id}`,
  cover_emoji: '🐞',
  is_preset: false,
  user_id: 'u1',
  cards: Array.from({ length: 10 }, (_, i) => ({ card_id: `c${i}`, quantity: 2 })),
  total: DECK_SIZE,
  programadores: 14,
  qas: 4,
  consumibles: 2,
  ...patch,
});

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}
const location = () => screen.getByTestId('location');

function renderOnline(path: string = ROUTES.ONLINE) {
  return render(
    <AuthContext.Provider value={{ user, profile, signOut: vi.fn(), updateProfile: vi.fn() }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={ROUTES.ONLINE} element={<OnlinePage />} />
          <Route path={ROUTES.MATCH} element={<p>page:match</p>} />
          <Route path={ROUTES.DECKS} element={<p>page:decks</p>} />
          <Route path={ROUTES.HOME} element={<p>page:home</p>} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const codeInput = () => screen.getByLabelText(tr.t('online.codeLabel')) as HTMLInputElement;
const createBtn = () => button(tr.t('online.createMatch'));
/** Wait until a deck is preselected (create becomes enabled). */
const deckReady = () => waitFor(() => expect(createBtn()).toBeEnabled());

beforeEach(() => {
  m.decks = { decks: [deck('d1'), deck('d2')], loading: false };
  m.getActiveDeckId.mockReset().mockResolvedValue('d2');
  m.createMatch.mockReset().mockResolvedValue({ id: 'm-new', code: 'ABC234' });
  m.joinMatch.mockReset().mockResolvedValue('m-join');
  m.findRandomMatch.mockReset().mockResolvedValue(null);
  m.cancelRandomMatch.mockReset().mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('OnlinePage — decks', () => {
  it('shows a loading message while decks load', () => {
    m.decks = { decks: [], loading: true };
    renderOnline();
    expect(screen.getByText(tr.t('online.loadingDecks'))).toBeInTheDocument();
    expect(createBtn()).toBeDisabled();
  });

  it('asks for a valid deck when none qualifies and links to the decks', () => {
    m.decks = {
      decks: [deck('short', { total: DECK_SIZE - 1 }), deck('copies', { cards: [{ card_id: 'x', quantity: MAX_COPIES + 1 }] })],
      loading: false,
    };
    renderOnline();
    expect(screen.getByText(new RegExp(tr.t('online.needDeck', { size: DECK_SIZE, copies: MAX_COPIES }).replace(/[.()]/g, '\\$&')))).toBeInTheDocument();
    expect(createBtn()).toBeDisabled();
    expect(button(tr.t('online.findRandom'))).toBeDisabled();
    fireEvent.click(button(tr.t('online.goToDecks')));
    expect(location()).toHaveTextContent(ROUTES.DECKS);
  });

  it('lists only valid decks with their stats', async () => {
    m.decks.decks = [deck('d1'), deck('bad', { total: 5 })];
    renderOnline();
    expect(screen.getByText('Mazo d1')).toBeInTheDocument();
    expect(screen.queryByText('Mazo bad')).not.toBeInTheDocument();
    expect(screen.getByText('⚡ 14')).toBeInTheDocument();
    expect(screen.getByText('🛡 4')).toBeInTheDocument();
    expect(screen.getByText('🧪 2')).toBeInTheDocument();
    await deckReady();
  });

  it('preselects the active deck when it is valid', async () => {
    renderOnline();
    await deckReady();
    fireEvent.click(createBtn());
    await waitFor(() => expect(m.createMatch).toHaveBeenCalledWith('d2'));
  });

  it('falls back to the first valid deck when the active one is not valid', async () => {
    m.getActiveDeckId.mockResolvedValue('unknown');
    renderOnline();
    await deckReady();
    fireEvent.click(createBtn());
    await waitFor(() => expect(m.createMatch).toHaveBeenCalledWith('d1'));
  });

  it('lets the player pick another deck', async () => {
    renderOnline();
    await deckReady();
    fireEvent.click(button(/Mazo d1/));
    fireEvent.click(createBtn());
    await waitFor(() => expect(m.createMatch).toHaveBeenCalledWith('d1'));
  });

  it('goes back home', async () => {
    renderOnline();
    await deckReady();
    fireEvent.click(button('back'));
    expect(location()).toHaveTextContent(/^\/$/);
  });
});

describe('OnlinePage — private matches', () => {
  it('creates a match and opens it', async () => {
    renderOnline();
    await deckReady();
    fireEvent.click(createBtn());
    await waitFor(() => expect(location()).toHaveTextContent('/match/m-new'));
  });

  it('translates known database errors and re-enables the buttons', async () => {
    m.createMatch.mockRejectedValue(new Error('No existe ninguna partida con ese código'));
    renderOnline();
    await deckReady();
    fireEvent.click(createBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent(tr.t('online.db.codeNotFound'));
    expect(createBtn()).toBeEnabled();
    expect(location()).toHaveTextContent(ROUTES.ONLINE);
  });

  it('shows unknown errors verbatim and non-Error failures as unexpected', async () => {
    m.createMatch.mockRejectedValueOnce(new Error('boom')).mockRejectedValueOnce('weird');
    renderOnline();
    await deckReady();
    fireEvent.click(createBtn());
    expect(await screen.findByRole('alert')).toHaveTextContent('⚠️ boom');
    fireEvent.click(createBtn());
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(tr.t('online.unexpectedError')));
  });

  it('sanitises the code and only allows joining with a valid one', async () => {
    renderOnline();
    await deckReady();
    const join = button(tr.t('online.join'));
    fireEvent.change(codeInput(), { target: { value: 'ab-c1' } });
    expect(codeInput().value).toBe('ABC1');
    expect(join).toBeDisabled();
    // 0, O, 1 and I are excluded from codes
    fireEvent.change(codeInput(), { target: { value: 'abc10o' } });
    expect(join).toBeDisabled();
    fireEvent.change(codeInput(), { target: { value: 'abc234xyz' } });
    expect(codeInput().value).toBe('ABC234');
    expect(join).toBeEnabled();
    fireEvent.click(join);
    await waitFor(() => expect(location()).toHaveTextContent('/match/m-join'));
    expect(m.joinMatch).toHaveBeenCalledWith('ABC234', 'd2');
  });

  it('prefills the code from the invite link and joins with Enter', async () => {
    renderOnline('/online?code=xyz789');
    expect(codeInput().value).toBe('XYZ789');
    await deckReady();
    fireEvent.keyDown(codeInput(), { key: 'Enter' });
    await waitFor(() => expect(m.joinMatch).toHaveBeenCalledWith('XYZ789', 'd2'));
  });

  it('ignores Enter with an invalid code', async () => {
    renderOnline();
    await deckReady();
    fireEvent.change(codeInput(), { target: { value: 'abc' } });
    fireEvent.keyDown(codeInput(), { key: 'Enter' });
    expect(m.joinMatch).not.toHaveBeenCalled();
  });
});

describe('OnlinePage — random matchmaking', () => {
  it('searches, keeps polling and opens the match once paired', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    m.findRandomMatch.mockResolvedValueOnce(null).mockResolvedValueOnce('m-rand');
    renderOnline();
    await deckReady();
    fireEvent.click(button(tr.t('online.findRandom')));
    expect(screen.getByText(tr.t('online.searching', { seconds: 0 }))).toBeInTheDocument();
    expect(createBtn()).toBeDisabled();
    expect(button(/Mazo d1/)).toBeDisabled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(m.findRandomMatch).toHaveBeenCalledTimes(1);
    expect(m.findRandomMatch).toHaveBeenCalledWith('d2');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(m.findRandomMatch).toHaveBeenCalledTimes(2);
    expect(location()).toHaveTextContent('/match/m-rand');
    // Paired: the queue is not cancelled
    expect(m.cancelRandomMatch).not.toHaveBeenCalled();
  });

  it('counts the seconds while searching', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderOnline();
    await deckReady();
    fireEvent.click(button(tr.t('online.findRandom')));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByText(tr.t('online.searching', { seconds: 3 }))).toBeInTheDocument();
  });

  it('leaves the queue on cancel', async () => {
    renderOnline();
    await deckReady();
    fireEvent.click(button(tr.t('online.findRandom')));
    fireEvent.click(button(tr.t('online.cancel')));
    await waitFor(() => expect(m.cancelRandomMatch).toHaveBeenCalledTimes(1));
    expect(button(tr.t('online.findRandom'))).toBeEnabled();
    expect(location()).toHaveTextContent(ROUTES.ONLINE);
  });

  it('follows a pairing made while cancelling', async () => {
    m.cancelRandomMatch.mockResolvedValue('m-late');
    renderOnline();
    await deckReady();
    fireEvent.click(button(tr.t('online.findRandom')));
    fireEvent.click(button(tr.t('online.cancel')));
    await waitFor(() => expect(location()).toHaveTextContent('/match/m-late'));
  });

  it('stops searching and shows the error when the queue fails', async () => {
    m.findRandomMatch.mockRejectedValue(new Error('Mazo no encontrado'));
    renderOnline();
    await deckReady();
    fireEvent.click(button(tr.t('online.findRandom')));
    expect(await screen.findByRole('alert')).toHaveTextContent(tr.t('online.db.deckNotFound'));
    expect(button(tr.t('online.findRandom'))).toBeEnabled();
  });

  it('leaves the queue when the page unmounts', async () => {
    const { unmount } = renderOnline();
    await deckReady();
    fireEvent.click(button(tr.t('online.findRandom')));
    unmount();
    await waitFor(() => expect(m.cancelRandomMatch).toHaveBeenCalledTimes(1));
  });
});
