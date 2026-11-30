import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { AuthContext, useAuthContext, type AuthContextValue } from '@/contexts/AuthContext';
import type { Profile } from '@/hooks/useProfile';

const profile: Profile = { id: 'u1', display_name: 'Ana', avatar_url: null, gold: 100, wins: 1, losses: 2, active_deck_id: null, admin: false };

describe('useAuthContext', () => {
  it('throws outside of the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useAuthContext())).toThrow('useAuthContext must be used inside AuthGuard');
    vi.restoreAllMocks();
  });

  it('returns the value from the provider', () => {
    const value: AuthContextValue = {
      user: { id: 'u1' } as User,
      profile,
      signOut: vi.fn(),
      updateProfile: vi.fn(),
    };
    const wrapper = ({ children }: { children: ReactNode }) => <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
    const { result } = renderHook(() => useAuthContext(), { wrapper });
    expect(result.current).toBe(value);
    expect(result.current.profile.display_name).toBe('Ana');
  });
});
