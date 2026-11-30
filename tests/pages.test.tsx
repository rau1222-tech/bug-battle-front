import type { ReactNode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type SetupOutletContext } from '@/contexts/AuthContext';
import type { DeckSummary } from '@/hooks/useDecks';
import type { Profile } from '@/hooks/useProfile';
import { makeTranslator } from '@/i18n';
import { ROUTES } from '@/routes';
import CardCreatePage from '@/pages/CardCreatePage';
import DeckEditorPage from '@/pages/DeckEditorPage';
import DecksPage from '@/pages/DecksPage';
import GachaPage from '@/pages/GachaPage';
import HomePage from '@/pages/HomePage';
import LoginPage from '@/pages/LoginPage';
import NotFound from '@/pages/NotFound';
import PlayPage from '@/pages/PlayPage';
import SetupPage from '@/pages/SetupPage';

const m = vi.hoisted(() => ({
  auth: {} as Record<string, unknown>,
  decks: { decks: [] as unknown[], loading: false, error: null, refresh: vi.fn() },
  getActiveDeckId: vi.fn(),
  collection: { coins: 0, loading: false },
  hasSeenIntro: vi.fn(),
  markIntroSeen: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(), from: vi.fn(), auth: { updateUser: vi.fn() } } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => m.auth }));
vi.mock('@/hooks/useDecks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useDecks')>()),
  useDecks: () => m.decks,
  getActiveDeckId: m.getActiveDeckId,
}));
vi.mock('@/hooks/useCollection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useCollection')>()),
  useCollection: () => m.collection,
}));
vi.mock('@/lib/intro', () => ({ hasSeenIntro: m.hasSeenIntro, markIntroSeen: m.markIntroSeen }));

vi.mock('@/components/cards/CardCreatorScreen', () => ({
  default: ({ onBack }: { onBack: () => void }) => <div>CardCreatorScreen<button onClick={onBack}>creator-back</button></div>,
}));
vi.mock('@/components/gacha/GachaScreen', () => ({
  default: ({ onBack }: { onBack: () => void }) => <div>GachaScreen<button onClick={onBack}>gacha-back</button></div>,
}));
vi.mock('@/components/decks/DeckBuilderScreen', () => ({
  default: (p: { userId: string; editing: { id: string } | null; onBack: () => void; onSaved: () => Promise<void> }) => (
    <div>
      <p>DeckBuilder user={p.userId} editing={p.editing?.id ?? 'new'}</p>
      <button onClick={p.onBack}>builder-back</button>
      <button onClick={() => void p.onSaved()}>builder-save</button>
    </div>
  ),
}));
vi.mock('@/components/decks/DeckSelectorScreen', () => ({
  default: (p: { onBack: () => void; onPlay: (d: unknown) => void; onCreate: () => void; onEdit: (d: unknown) => void }) => {
    const full = { id: 'd1', name: 'Mazo 1', cards: [{ card_id: 'mid-dev', quantity: 2 }] };
    return (
      <div>
        DeckSelector
        <button onClick={p.onBack}>selector-back</button>
        <button onClick={() => p.onPlay({ ...full, cards: [] })}>play-empty</button>
        <button onClick={() => p.onPlay(full)}>play-full</button>
        <button onClick={p.onCreate}>create</button>
        <button onClick={() => p.onEdit(full)}>edit</button>
      </div>
    );
  },
}));
vi.mock('@/components/auth/AuthScreen', () => ({
  default: (p: Record<'onSignInEmail' | 'onSignUpEmail' | 'onSignInGoogle', (...a: string[]) => Promise<{ error: string | null }>>) => {
    const show = (r: { error: string | null }) => {
      document.getElementById('auth-result')!.textContent = r.error ?? 'ok';
    };
    return (
      <div>
        AuthScreen
        <button onClick={() => void p.onSignInEmail('a@b.c', 'pw').then(show)}>sign-in</button>
        <button onClick={() => void p.onSignUpEmail('a@b.c', 'pw').then(show)}>sign-up</button>
        <button onClick={() => void p.onSignInGoogle().then(show)}>google</button>
        <output id="auth-result" />
      </div>
    );
  },
}));
vi.mock('@/components/auth/PickNameScreen', () => ({
  default: (p: { suggestedName: string; avatarUrl: string | null; onConfirm: (n: string) => Promise<void> }) => (
    <div>
      <p>suggested={p.suggestedName}</p>
      <p>avatar={String(p.avatarUrl)}</p>
      <button onClick={() => void p.onConfirm('Ana')}>confirm-name</button>
    </div>
  ),
}));
vi.mock('@/components/game/GameBoard', () => ({
  default: (p: { deckComposition: unknown; playerId: string; playerName: string; onExit: () => void }) => (
    <div>
      <p>GameBoard {p.playerId} {p.playerName} {JSON.stringify(p.deckComposition)}</p>
      <button onClick={p.onExit}>board-exit</button>
    </div>
  ),
}));
vi.mock('@/components/auth/ProfileMenu', () => ({
  default: ({ onReplayIntro }: { onReplayIntro: () => void }) => <button onClick={onReplayIntro}>replay-intro</button>,
}));
vi.mock('@/components/tour/HomeTour', () => ({
  default: ({ steps, onClose }: { steps: { id: string; title: string }[]; onClose: () => void }) => (
    <div role="dialog" aria-label="tour">
      <p>steps={steps.map((s) => s.id).join(',')}</p>
      <p>{steps[0].title}</p>
      <button onClick={onClose}>close-tour</button>
    </div>
  ),
}));

const tr = makeTranslator('es');
const user = { id: 'u1', email: 'ana@test.dev', user_metadata: {} } as unknown as User;
const baseProfile: Profile = {
  id: 'u1', display_name: 'ana pérez', avatar_url: null, gold: 0, wins: 0, losses: 0, active_deck_id: null, admin: false,
};
const deck = (id: string, patch: Partial<DeckSummary> = {}): DeckSummary => ({
  id,
  name: `Mazo ${id}`,
  cover_emoji: '🐞',
  is_preset: false,
  user_id: 'u1',
  cards: [{ card_id: 'mid-dev', quantity: 2 }],
  total: 2,
  programadores: 2,
  qas: 0,
  consumibles: 0,
  ...patch,
});

function LocationProbe() {
  const loc = useLocation();
  return (
    <div data-testid="location" data-state={JSON.stringify(loc.state ?? null)}>
      {loc.pathname}
    </div>
  );
}
const location = () => screen.getByTestId('location');
const locationState = () => JSON.parse(location().dataset.state!);

function SetupOutlet({ ctx }: { ctx: SetupOutletContext }) {
  return <Outlet context={ctx} />;
}

interface RenderOpts {
  profile?: Partial<Profile>;
  state?: unknown;
  setupCtx?: SetupOutletContext;
}

function renderApp(path: string, { profile = {}, state, setupCtx }: RenderOpts = {}) {
  const value = { user, profile: { ...baseProfile, ...profile }, signOut: vi.fn(), updateProfile: vi.fn() };
  const page = (name: string) => <div>page:{name}</div>;
  const ui = (children: ReactNode) => (
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[{ pathname: path, state }]}>
        {children}
        <LocationProbe />
      </MemoryRouter>
    </AuthContext.Provider>
  );
  return render(ui(
    <Routes>
      <Route path={ROUTES.LOGIN} element={<LoginPage />} />
      <Route element={<SetupOutlet ctx={setupCtx ?? { user, createProfile: vi.fn() }} />}>
        <Route path={ROUTES.SETUP} element={<SetupPage />} />
      </Route>
      <Route path={ROUTES.HOME} element={<HomePage />} />
      <Route path={ROUTES.PLAY} element={<PlayPage />} />
      <Route path={ROUTES.DECKS} element={<DecksPage />} />
      <Route path={ROUTES.DECK_NEW} element={<DeckEditorPage />} />
      <Route path={ROUTES.DECK_EDIT} element={<DeckEditorPage />} />
      <Route path={ROUTES.GACHA} element={<GachaPage />} />
      <Route path={ROUTES.CARD_CREATE} element={<CardCreatePage />} />
      <Route path={ROUTES.ONLINE} element={page('online')} />
      <Route path={ROUTES.MATCH} element={page('match')} />
      <Route path="*" element={<NotFound />} />
    </Routes>,
  ));
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  m.auth = { user: null, loading: false, signInWithEmail: vi.fn(), signUpWithEmail: vi.fn(), signInWithGoogle: vi.fn() };
  m.decks = { decks: [], loading: false, error: null, refresh: vi.fn().mockResolvedValue(undefined) };
  m.getActiveDeckId.mockReset().mockResolvedValue(null);
  m.collection = { coins: 0, loading: false };
  m.hasSeenIntro.mockReset().mockReturnValue(true);
  m.markIntroSeen.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LoginPage', () => {
  it('shows the loading screen while the session resolves', () => {
    m.auth.loading = true;
    renderApp(ROUTES.LOGIN);
    expect(screen.getByText(tr.t('common.loading'))).toBeInTheDocument();
  });

  it('sends a signed-in user home', () => {
    m.auth.user = user;
    renderApp(ROUTES.LOGIN);
    expect(location()).toHaveTextContent(/^\/$/);
  });

  it('translates auth errors and passes successes through', async () => {
    m.auth.signInWithEmail = vi.fn().mockResolvedValue({ message: 'Invalid login credentials' });
    m.auth.signUpWithEmail = vi.fn().mockResolvedValue(null);
    m.auth.signInWithGoogle = vi.fn().mockResolvedValue({ message: 'something odd' });
    renderApp(ROUTES.LOGIN);

    click('sign-in');
    await waitFor(() => expect(document.getElementById('auth-result')).toHaveTextContent(tr.t('auth.errors.invalidCredentials')));
    expect(m.auth.signInWithEmail).toHaveBeenCalledWith('a@b.c', 'pw');

    click('sign-up');
    await waitFor(() => expect(document.getElementById('auth-result')).toHaveTextContent('ok'));
    expect(m.auth.signUpWithEmail).toHaveBeenCalledWith('a@b.c', 'pw');

    click('google');
    await waitFor(() => expect(document.getElementById('auth-result')).toHaveTextContent(tr.t('auth.errors.generic')));
  });
});

describe('SetupPage', () => {
  it('suggests the provider name and avatar and confirms with createProfile', () => {
    const createProfile = vi.fn().mockResolvedValue(undefined);
    const googleUser = { ...user, user_metadata: { name: 'Ana G', picture: 'https://img/pic.png' } } as unknown as User;
    renderApp(ROUTES.SETUP, { setupCtx: { user: googleUser, createProfile } });
    expect(screen.getByText('suggested=Ana G')).toBeInTheDocument();
    expect(screen.getByText('avatar=https://img/pic.png')).toBeInTheDocument();
    click('confirm-name');
    expect(createProfile).toHaveBeenCalledWith('Ana');
  });

  it('prefers full_name/avatar_url and falls back to empty values', () => {
    const u = { ...user, user_metadata: { full_name: 'Ana Full', name: 'x', avatar_url: 'a.png', picture: 'p.png' } } as unknown as User;
    const { unmount } = renderApp(ROUTES.SETUP, { setupCtx: { user: u, createProfile: vi.fn() } });
    expect(screen.getByText('suggested=Ana Full')).toBeInTheDocument();
    expect(screen.getByText('avatar=a.png')).toBeInTheDocument();
    unmount();
    renderApp(ROUTES.SETUP, { setupCtx: { user: { ...user, user_metadata: undefined } as unknown as User, createProfile: vi.fn() } });
    expect(screen.getByText('suggested=')).toBeInTheDocument();
    expect(screen.getByText('avatar=null')).toBeInTheDocument();
  });
});

describe('CardCreatePage', () => {
  it('redirects non-admins home', () => {
    renderApp(ROUTES.CARD_CREATE);
    expect(screen.queryByText('CardCreatorScreen')).not.toBeInTheDocument();
    expect(location()).toHaveTextContent(/^\/$/);
  });

  it('renders the creator for admins and goes back home', () => {
    renderApp(ROUTES.CARD_CREATE, { profile: { admin: true } });
    expect(screen.getByText('CardCreatorScreen')).toBeInTheDocument();
    click('creator-back');
    expect(location()).toHaveTextContent(/^\/$/);
  });
});

describe('GachaPage', () => {
  it('renders the gacha and goes back home', () => {
    renderApp(ROUTES.GACHA);
    expect(screen.getByText('GachaScreen')).toBeInTheDocument();
    click('gacha-back');
    expect(location()).toHaveTextContent(/^\/$/);
  });
});

describe('DecksPage', () => {
  it('ignores playing an empty deck and launches a full one with its composition', () => {
    renderApp(ROUTES.DECKS);
    click('play-empty');
    expect(location()).toHaveTextContent(ROUTES.DECKS);
    click('play-full');
    expect(location()).toHaveTextContent(ROUTES.PLAY);
    expect(screen.getByText(/GameBoard u1 ana pérez/)).toHaveTextContent('[{"card_id":"mid-dev","quantity":2}]');
  });

  it('navigates to create, edit (with the deck in state) and back home', () => {
    const { unmount } = renderApp(ROUTES.DECKS);
    click('create');
    expect(location()).toHaveTextContent(ROUTES.DECK_NEW);
    unmount();

    const second = renderApp(ROUTES.DECKS);
    click('edit');
    expect(location()).toHaveTextContent('/decks/edit/d1');
    expect(locationState().deck.id).toBe('d1');
    second.unmount();

    renderApp(ROUTES.DECKS);
    click('selector-back');
    expect(location()).toHaveTextContent(/^\/$/);
  });
});

describe('DeckEditorPage', () => {
  it('creates a new deck when there is no id', () => {
    renderApp(ROUTES.DECK_NEW);
    expect(screen.getByText('DeckBuilder user=u1 editing=new')).toBeInTheDocument();
    click('builder-back');
    expect(location()).toHaveTextContent(ROUTES.DECKS);
  });

  it('uses the deck passed in navigation state even while decks load', () => {
    m.decks.loading = true;
    renderApp('/decks/edit/d1', { state: { deck: deck('d1') } });
    expect(screen.getByText('DeckBuilder user=u1 editing=d1')).toBeInTheDocument();
  });

  it('shows the loading screen while looking the deck up', () => {
    m.decks.loading = true;
    renderApp('/decks/edit/d1');
    expect(screen.getByText(tr.t('common.loading'))).toBeInTheDocument();
  });

  it('finds the deck in the loaded list when the state does not match', () => {
    m.decks.decks = [deck('d2')];
    renderApp('/decks/edit/d2', { state: { deck: deck('d1') } });
    expect(screen.getByText('DeckBuilder user=u1 editing=d2')).toBeInTheDocument();
  });

  it('redirects to the deck list for unknown or preset decks', () => {
    const { unmount } = renderApp('/decks/edit/missing');
    expect(location()).toHaveTextContent(ROUTES.DECKS);
    expect(screen.getByText('DeckSelector')).toBeInTheDocument();
    unmount();
    m.decks.decks = [deck('preset', { is_preset: true })];
    renderApp('/decks/edit/preset');
    expect(location()).toHaveTextContent(ROUTES.DECKS);
  });

  it('refreshes the decks after saving and goes back to the list', async () => {
    m.decks.decks = [deck('d1')];
    renderApp('/decks/edit/d1');
    click('builder-save');
    await waitFor(() => expect(location()).toHaveTextContent(ROUTES.DECKS));
    expect(m.decks.refresh).toHaveBeenCalledTimes(1);
  });
});

describe('PlayPage', () => {
  it('redirects to the decks without a composition', () => {
    const { unmount } = renderApp(ROUTES.PLAY);
    expect(location()).toHaveTextContent(ROUTES.DECKS);
    unmount();
    renderApp(ROUTES.PLAY, { state: { composition: [] } });
    expect(location()).toHaveTextContent(ROUTES.DECKS);
  });

  it('starts the board with the player profile and exits home', () => {
    renderApp(ROUTES.PLAY, { state: { composition: [{ card_id: 'intern', quantity: 1 }] } });
    expect(screen.getByText(/GameBoard u1 ana pérez/)).toHaveTextContent('[{"card_id":"intern","quantity":1}]');
    click('board-exit');
    expect(location()).toHaveTextContent(/^\/$/);
  });
});

describe('NotFound', () => {
  it('shows the missing path, logs it and links home', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderApp('/nope/here');
    expect(screen.getByRole('heading', { name: '404' })).toBeInTheDocument();
    expect(screen.getByText(/cd \/nope\/here/)).toBeInTheDocument();
    expect(screen.getByText(tr.t('home.notFound.title'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tr.t('home.notFound.back') })).toHaveAttribute('href', '/');
    expect(error).toHaveBeenCalledWith(expect.stringContaining('404'), '/nope/here');
  });
});

describe('HomePage', () => {
  it('shows the player summary with initials, email, coins and deck count', async () => {
    m.collection = { coins: 1234, loading: false };
    m.decks.decks = [deck('d1'), deck('d2')];
    renderApp(ROUTES.HOME);
    expect(screen.getByText('ana pérez')).toBeInTheDocument();
    expect(screen.getByText('AP')).toBeInTheDocument();
    expect(screen.getByText('ana@test.dev')).toBeInTheDocument();
    expect(screen.getByText('1234')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText(tr.t('home.noActiveDeck'))).toBeInTheDocument();
    await waitFor(() => expect(m.getActiveDeckId).toHaveBeenCalledWith('u1'));
  });

  it('shows the avatar and a placeholder while coins load', () => {
    m.collection = { coins: 0, loading: true };
    const { container } = renderApp(ROUTES.HOME, { profile: { avatar_url: 'https://img/me.png' } });
    expect(container.querySelector('img[src="https://img/me.png"]')).toBeInTheDocument();
    expect(screen.queryByText('AP')).not.toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('plays with the active deck', async () => {
    m.decks.decks = [deck('d1'), deck('d2', { cards: [{ card_id: 'intern', quantity: 2 }] })];
    m.getActiveDeckId.mockResolvedValue('d2');
    renderApp(ROUTES.HOME);
    expect(await screen.findByText('Mazo d2')).toBeInTheDocument();
    click(new RegExp(tr.t('home.playVsAi')));
    expect(location()).toHaveTextContent(ROUTES.PLAY);
    expect(screen.getByText(/GameBoard/)).toHaveTextContent('"intern"');
  });

  it('sends the player to the decks when there is no active deck', async () => {
    renderApp(ROUTES.HOME);
    await waitFor(() => expect(m.getActiveDeckId).toHaveBeenCalled());
    click(new RegExp(tr.t('home.playVsAi')));
    expect(location()).toHaveTextContent(ROUTES.DECKS);
  });

  it.each([
    [/ONLINE PvP/, ROUTES.ONLINE],
    [new RegExp(tr.t('home.recruit')), ROUTES.GACHA],
    [new RegExp(tr.t('home.myDecks')), ROUTES.DECKS],
    [new RegExp(`^${tr.t('home.change')}$`), ROUTES.DECKS],
  ])('menu button %s navigates to %s', (name, path) => {
    renderApp(ROUTES.HOME);
    click(name);
    expect(location()).toHaveTextContent(path);
  });

  it('shows the card creator tile only to admins', () => {
    const { unmount } = renderApp(ROUTES.HOME);
    expect(screen.queryByRole('button', { name: new RegExp(tr.t('home.createCard')) })).not.toBeInTheDocument();
    unmount();
    renderApp(ROUTES.HOME, { profile: { admin: true } });
    click(new RegExp(tr.t('home.createCard')));
    expect(location()).toHaveTextContent(ROUTES.CARD_CREATE);
  });

  it('opens the intro tour for new players and marks it seen on close', async () => {
    vi.useFakeTimers();
    try {
      m.hasSeenIntro.mockReturnValue(false);
      renderApp(ROUTES.HOME);
      expect(screen.queryByRole('dialog', { name: 'tour' })).not.toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(900);
      });
      expect(screen.getByRole('dialog', { name: 'tour' })).toBeInTheDocument();
      expect(screen.getByText('steps=welcome,player,activeDeck,play,online,recruit,decks,profile,end')).toBeInTheDocument();
      expect(screen.getByText(tr.t('tour.welcome.title', { name: 'ana pérez' }))).toBeInTheDocument();
      click('close-tour');
      expect(screen.queryByRole('dialog', { name: 'tour' })).not.toBeInTheDocument();
      expect(m.markIntroSeen).toHaveBeenCalledWith(user);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not open the tour for returning players but lets them replay it (with the admin step)', async () => {
    renderApp(ROUTES.HOME, { profile: { admin: true } });
    await new Promise((r) => setTimeout(r, 950));
    expect(screen.queryByRole('dialog', { name: 'tour' })).not.toBeInTheDocument();
    click('replay-intro');
    expect(screen.getByText(/steps=.*decks,createCard,profile,end/)).toBeInTheDocument();
  });
});
