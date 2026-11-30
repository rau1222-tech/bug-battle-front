import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useOutletContext } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthGuard from '@/components/auth/AuthGuard';
import { useAuthContext, type SetupOutletContext } from '@/contexts/AuthContext';
import { makeTranslator } from '@/i18n';

const { t } = makeTranslator('es');

const state = vi.hoisted(() => ({
  auth: { user: null as null | { id: string }, loading: false, signOut: vi.fn() },
  profile: {
    profile: null as null | { id: string; display_name: string },
    needsSetup: false,
    loading: false,
    error: false,
    retry: vi.fn(),
    createProfile: vi.fn(),
    updateProfile: vi.fn(),
  },
  profileArg: undefined as unknown,
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => state.auth }));
vi.mock('@/hooks/useProfile', () => ({
  useProfile: (user: unknown) => {
    state.profileArg = user;
    return state.profile;
  },
}));

function LoginPage() {
  const location = useLocation();
  return <p>login page from={(location.state as { from?: string } | null)?.from}</p>;
}
function SetupPage() {
  const ctx = useOutletContext<SetupOutletContext>();
  return <button onClick={() => void ctx.createProfile('Neo')}>setup page {ctx.user.id}</button>;
}
function HomePage() {
  const { profile } = useAuthContext();
  return <p>home page {profile.display_name}</p>;
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<AuthGuard />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/decks" element={<p>decks page</p>} />
          <Route path="/setup" element={<SetupPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  state.auth = { user: { id: 'u1' }, loading: false, signOut: vi.fn() };
  state.profile = {
    profile: { id: 'u1', display_name: 'Ada' },
    needsSetup: false,
    loading: false,
    error: false,
    retry: vi.fn(),
    createProfile: vi.fn(),
    updateProfile: vi.fn(),
  };
});

describe('AuthGuard', () => {
  it('shows the loading screen while auth or profile are loading', () => {
    state.auth.loading = true;
    const { unmount } = renderAt('/');
    expect(screen.getByText(t('common.loading'))).toBeInTheDocument();
    unmount();

    state.auth.loading = false;
    state.profile.loading = true;
    renderAt('/');
    expect(screen.getByText(t('common.loading'))).toBeInTheDocument();
    expect(screen.queryByText(/home page/)).not.toBeInTheDocument();
  });

  it('redirects anonymous users to login remembering where they came from', () => {
    state.auth.user = null;
    renderAt('/decks');
    expect(screen.getByText('login page from=/decks')).toBeInTheDocument();
    expect(state.profileArg).toBeNull();
  });

  it('shows the profile error screen with a retry button', () => {
    state.profile.error = true;
    renderAt('/');
    expect(screen.getByText(t('auth.profileLoadError'))).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('auth.retry') }));
    expect(state.profile.retry).toHaveBeenCalledTimes(1);
  });

  it('sends users without a hunter name to setup and passes the setup context', () => {
    state.profile.needsSetup = true;
    renderAt('/decks');
    const button = screen.getByRole('button', { name: 'setup page u1' });
    fireEvent.click(button);
    expect(state.profile.createProfile).toHaveBeenCalledWith('Neo');
  });

  it('treats a missing profile as needing setup', () => {
    state.profile.profile = null;
    renderAt('/setup');
    expect(screen.getByRole('button', { name: 'setup page u1' })).toBeInTheDocument();
  });

  it('redirects away from setup once the profile exists', () => {
    renderAt('/setup');
    expect(screen.getByText('home page Ada')).toBeInTheDocument();
  });

  it('renders the protected route with the auth context', () => {
    renderAt('/');
    expect(screen.getByText('home page Ada')).toBeInTheDocument();
    expect(state.profileArg).toEqual({ id: 'u1' });
  });
});
