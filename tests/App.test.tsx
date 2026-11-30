import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useOutletContext } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SetupOutletContext } from '@/contexts/AuthContext';
import { useAuthContext } from '@/contexts/AuthContext';
import { makeTranslator } from '@/i18n';
import { ROUTES } from '@/routes';
import App from '@/App';

const m = vi.hoisted(() => ({
  auth: {} as Record<string, unknown>,
  profile: {} as Record<string, unknown>,
  useProfile: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => m.auth }));
vi.mock('@/hooks/useProfile', () => ({ useProfile: m.useProfile }));

/** Protected pages print the signed-in name to prove AuthGuard provided the context (hoisted for vi.mock). */
function guarded(name: string) {
  return {
    default: function GuardedPage() {
      const { profile } = useAuthContext();
      return <p>page:{name}:{profile.display_name}</p>;
    },
  };
}
vi.mock('@/pages/LoginPage', () => ({ default: () => <p>page:login</p> }));
vi.mock('@/pages/SetupPage', () => ({
  default: function SetupPageMock() {
    const { user } = useOutletContext<SetupOutletContext>();
    return <p>page:setup:{user.id}</p>;
  },
}));
vi.mock('@/pages/HomePage', () => guarded('home'));
vi.mock('@/pages/PlayPage', () => guarded('play'));
vi.mock('@/pages/DecksPage', () => guarded('decks'));
vi.mock('@/pages/DeckEditorPage', () => guarded('deck-editor'));
vi.mock('@/pages/GachaPage', () => guarded('gacha'));
vi.mock('@/pages/OnlinePage', () => guarded('online'));
vi.mock('@/pages/MatchPage', () => guarded('match'));
vi.mock('@/pages/CardCreatePage', () => guarded('card-create'));

const tr = makeTranslator('es');
const user = { id: 'u1', email: 'ana@test.dev', user_metadata: {} };
const profile = { id: 'u1', display_name: 'Ana', avatar_url: null, gold: 0, wins: 0, losses: 0, active_deck_id: null, admin: true };

function signedIn(patch: Record<string, unknown> = {}) {
  m.auth = { user, loading: false, signOut: vi.fn() };
  m.profile = { profile, needsSetup: false, loading: false, error: false, retry: vi.fn(), createProfile: vi.fn(), updateProfile: vi.fn(), ...patch };
}

function renderAt(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

beforeEach(() => {
  m.auth = { user: null, loading: false, signOut: vi.fn() };
  m.profile = { profile: null, needsSetup: false, loading: false, error: false, retry: vi.fn(), createProfile: vi.fn(), updateProfile: vi.fn() };
  m.useProfile.mockReset().mockImplementation(() => m.profile);
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/');
  vi.restoreAllMocks();
});

describe('App routing and AuthGuard', () => {
  it('serves the login page publicly', () => {
    renderAt(ROUTES.LOGIN);
    expect(screen.getByText('page:login')).toBeInTheDocument();
  });

  it('shows the loading screen while auth or profile load', () => {
    m.auth = { user: null, loading: true };
    const { unmount } = renderAt(ROUTES.HOME);
    expect(screen.getByText(tr.t('common.loading'))).toBeInTheDocument();
    unmount();
    signedIn({ loading: true });
    renderAt(ROUTES.HOME);
    expect(screen.getByText(tr.t('common.loading'))).toBeInTheDocument();
  });

  it('redirects anonymous visitors of protected pages to the login', () => {
    renderAt(ROUTES.DECKS);
    expect(screen.getByText('page:login')).toBeInTheDocument();
    expect(window.location.pathname).toBe(ROUTES.LOGIN);
  });

  it('loads the profile of the signed-in user', () => {
    signedIn();
    renderAt(ROUTES.HOME);
    expect(m.useProfile).toHaveBeenCalledWith(user);
    expect(screen.getByText('page:home:Ana')).toBeInTheDocument();
  });

  it.each([
    [ROUTES.PLAY, 'play'],
    [ROUTES.DECKS, 'decks'],
    [ROUTES.DECK_NEW, 'deck-editor'],
    ['/decks/edit/d1', 'deck-editor'],
    [ROUTES.GACHA, 'gacha'],
    [ROUTES.ONLINE, 'online'],
    ['/match/m1', 'match'],
  ])('routes %s to the %s page', (path, name) => {
    signedIn();
    renderAt(path);
    expect(screen.getByText(`page:${name}:Ana`)).toBeInTheDocument();
  });

  it('lazy-loads the card creator', async () => {
    signedIn();
    renderAt(ROUTES.CARD_CREATE);
    expect(await screen.findByText('page:card-create:Ana')).toBeInTheDocument();
  });

  it('shows a retryable error when the profile cannot load', () => {
    signedIn({ error: true, profile: null });
    renderAt(ROUTES.HOME);
    expect(screen.getByText(tr.t('auth.profileLoadError'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: tr.t('auth.retry') }));
    expect(m.profile.retry).toHaveBeenCalledTimes(1);
  });

  it('sends players without a hunter name to the setup with the outlet context', () => {
    signedIn({ needsSetup: true, profile: null });
    renderAt(ROUTES.DECKS);
    expect(screen.getByText('page:setup:u1')).toBeInTheDocument();
    expect(window.location.pathname).toBe(ROUTES.SETUP);
  });

  it('sends players who already have a name away from the setup', () => {
    signedIn();
    renderAt(ROUTES.SETUP);
    expect(screen.getByText('page:home:Ana')).toBeInTheDocument();
    expect(window.location.pathname).toBe(ROUTES.HOME);
  });

  it('renders the 404 page for unknown routes, even when signed out', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderAt('/does/not/exist');
    expect(screen.getByRole('heading', { name: '404' })).toBeInTheDocument();
    expect(screen.getByText(tr.t('home.notFound.title'))).toBeInTheDocument();
  });
});
