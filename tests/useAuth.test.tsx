import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session, User } from '@supabase/supabase-js';

type AuthCallback = (event: string, session: Session | null) => void;

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
  unsubscribe: vi.fn(),
  callback: null as AuthCallback | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: auth.onAuthStateChange,
      getSession: auth.getSession,
      signInWithPassword: auth.signInWithPassword,
      signUp: auth.signUp,
      signInWithOAuth: auth.signInWithOAuth,
      signOut: auth.signOut,
    },
  },
}));

import { useAuth } from '@/hooks/useAuth';

const user = (patch: Partial<User> = {}) => ({ id: 'u1', email: 'a@b.c', ...patch }) as User;
const session = (u: User) => ({ user: u }) as Session;
const renderLoaded = async () => {
  const view = renderHook(() => useAuth());
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
};

beforeEach(() => {
  Object.values(auth).forEach((v) => typeof v === 'function' && 'mockReset' in v && v.mockReset());
  auth.callback = null;
  auth.onAuthStateChange.mockImplementation((cb: AuthCallback) => {
    auth.callback = cb;
    return { data: { subscription: { unsubscribe: auth.unsubscribe } } };
  });
  auth.getSession.mockResolvedValue({ data: { session: null } });
});

describe('useAuth', () => {
  it('starts loading and resolves to no user when there is no session', async () => {
    const { result } = renderHook(() => useAuth());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(result.current.isAnonymous).toBe(false);
  });

  it('loads the existing session user', async () => {
    auth.getSession.mockResolvedValue({ data: { session: session(user()) } });
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.user?.id).toBe('u1'));
    expect(result.current.loading).toBe(false);
  });

  it('flags anonymous users', async () => {
    auth.getSession.mockResolvedValue({ data: { session: session(user({ is_anonymous: true })) } });
    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.isAnonymous).toBe(true));
  });

  it('follows auth state changes (sign in and sign out)', async () => {
    auth.getSession.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useAuth());
    act(() => auth.callback!('SIGNED_IN', session(user({ id: 'u2' }))));
    expect(result.current.user?.id).toBe('u2');
    expect(result.current.loading).toBe(false);
    act(() => auth.callback!('SIGNED_OUT', null));
    expect(result.current.user).toBeNull();
  });

  it('unsubscribes and ignores a late session after unmount', async () => {
    let resolve!: (v: unknown) => void;
    auth.getSession.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result, unmount } = renderHook(() => useAuth());
    unmount();
    expect(auth.unsubscribe).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ data: { session: session(user()) } }));
    expect(result.current.user).toBeNull();
  });

  it('signs in and up with email, returning the error (or null)', async () => {
    const err = { message: 'Invalid login credentials' };
    auth.signInWithPassword.mockResolvedValue({ error: err });
    auth.signUp.mockResolvedValue({ error: null });
    const { result } = await renderLoaded();
    await expect(result.current.signInWithEmail('a@b.c', 'bad')).resolves.toBe(err);
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.c', password: 'bad' });
    await expect(result.current.signUpWithEmail('n@b.c', 'secret1')).resolves.toBeNull();
    expect(auth.signUp).toHaveBeenCalledWith({ email: 'n@b.c', password: 'secret1' });
  });

  it('signs in with Google redirecting back to the app', async () => {
    auth.signInWithOAuth.mockResolvedValue({ error: null });
    const { result } = await renderLoaded();
    await expect(result.current.signInWithGoogle()).resolves.toBeNull();
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: window.location.origin } });
  });

  it('signs out', async () => {
    auth.signOut.mockResolvedValue({ error: null });
    const { result } = await renderLoaded();
    await result.current.signOut();
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });
});
