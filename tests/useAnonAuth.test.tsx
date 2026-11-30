import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session, User } from '@supabase/supabase-js';

type AuthCallback = (event: string, session: Session | null) => void;

const auth = vi.hoisted(() => ({
  onAuthStateChange: vi.fn(),
  getSession: vi.fn(),
  signInAnonymously: vi.fn(),
  unsubscribe: vi.fn(),
  callback: null as AuthCallback | null,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: auth.onAuthStateChange,
      getSession: auth.getSession,
      signInAnonymously: auth.signInAnonymously,
    },
  },
}));

import { useAnonAuth } from '@/hooks/useAnonAuth';

const user = (id: string) => ({ id, is_anonymous: true }) as User;

beforeEach(() => {
  auth.onAuthStateChange.mockReset().mockImplementation((cb: AuthCallback) => {
    auth.callback = cb;
    return { data: { subscription: { unsubscribe: auth.unsubscribe } } };
  });
  auth.getSession.mockReset().mockResolvedValue({ data: { session: null } });
  auth.signInAnonymously.mockReset().mockResolvedValue({ data: { user: user('anon') }, error: null });
  auth.unsubscribe.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useAnonAuth', () => {
  it('reuses an existing session without signing in again', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: user('u1') } } });
    const { result } = renderHook(() => useAnonAuth());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user?.id).toBe('u1');
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it('signs in anonymously when there is no session', async () => {
    const { result } = renderHook(() => useAnonAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(1);
    expect(result.current.user?.id).toBe('anon');
  });

  it('stops loading without a user when anonymous sign-in fails', async () => {
    auth.signInAnonymously.mockResolvedValue({ data: { user: null }, error: { message: 'disabled' } });
    const { result } = renderHook(() => useAnonAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(console.error).toHaveBeenCalledWith('Anon sign-in failed:', { message: 'disabled' });
  });

  it('stops loading when getting the session throws', async () => {
    auth.getSession.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useAnonAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.user).toBeNull();
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it('gives up waiting after 5 seconds', async () => {
    vi.useFakeTimers();
    auth.getSession.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useAnonAuth());
    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(result.current.loading).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.loading).toBe(false);
    expect(console.warn).toHaveBeenCalled();
  });

  it('follows auth state changes', async () => {
    const { result } = renderHook(() => useAnonAuth());
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => auth.callback!('SIGNED_IN', { user: user('u9') } as Session));
    expect(result.current.user?.id).toBe('u9');
  });

  it('unsubscribes on unmount and ignores late results', async () => {
    let resolve!: (v: unknown) => void;
    auth.getSession.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result, unmount } = renderHook(() => useAnonAuth());
    unmount();
    expect(auth.unsubscribe).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ data: { session: null } }));
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
    expect(result.current.user).toBeNull();
  });
});
