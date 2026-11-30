import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';

type Result = { data: unknown; error: unknown };

const sb = vi.hoisted(() => ({
  from: vi.fn(),
  updateUser: vi.fn(),
  /** Results returned by each terminal call (maybeSingle/single), in order. */
  results: [] as Result[],
  calls: [] as { method: string; args: unknown[] }[],
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: sb.from, auth: { updateUser: sb.updateUser } },
}));

import { clearCachedProfile, useProfile, type Profile } from '@/hooks/useProfile';

function builder() {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'update', 'upsert']) {
    q[m] = vi.fn((...args: unknown[]) => {
      sb.calls.push({ method: m, args });
      return q;
    });
  }
  const terminal = () => Promise.resolve(sb.results.shift() ?? { data: null, error: null });
  q.maybeSingle = vi.fn(terminal);
  q.single = vi.fn(terminal);
  return q;
}

const PROFILE: Profile = { id: 'u1', display_name: 'Ana', avatar_url: null, gold: 50, wins: 3, losses: 1, active_deck_id: null, admin: false };
const makeUser = (meta: Record<string, unknown> = { hunter_name: 'Ana' }, id = 'u1') => ({ id, user_metadata: meta }) as unknown as User;

beforeEach(() => {
  // Node's experimental global localStorage shadows jsdom's, so use an in-memory one
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  });
  sb.results = [];
  sb.calls = [];
  sb.from.mockReset().mockImplementation(() => builder());
  sb.updateUser.mockReset().mockResolvedValue({ error: null });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useProfile loading', () => {
  it('does nothing without a user', () => {
    const { result } = renderHook(() => useProfile(null));
    expect(result.current).toMatchObject({ profile: null, loading: false, needsSetup: false, error: false });
    expect(sb.from).not.toHaveBeenCalled();
  });

  it('loads the profile, caches it and needs no setup when the name is confirmed', async () => {
    sb.results.push({ data: PROFILE, error: null });
    const { result } = renderHook(() => useProfile(makeUser()));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.profile).toEqual(PROFILE);
    expect(result.current.needsSetup).toBe(false);
    expect(sb.from).toHaveBeenCalledWith('players');
    expect(sb.calls).toContainEqual({ method: 'eq', args: ['id', 'u1'] });
    expect(JSON.parse(localStorage.getItem('bb_profile_u1')!)).toEqual(PROFILE);
  });

  it('needs setup when there is no row (and clears a stale cache)', async () => {
    localStorage.setItem('bb_profile_u1', JSON.stringify(PROFILE));
    sb.results.push({ data: null, error: null });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.profile).toBeNull();
    expect(result.current.needsSetup).toBe(true);
    expect(localStorage.getItem('bb_profile_u1')).toBeNull();
  });

  it('needs setup when the row has a blank name', async () => {
    sb.results.push({ data: { ...PROFILE, display_name: '  ' }, error: null });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.needsSetup).toBe(true);
  });

  it('needs setup when the name was never confirmed in the account metadata', async () => {
    sb.results.push({ data: PROFILE, error: null });
    const { result } = renderHook(() => useProfile(makeUser({})));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.profile).toEqual(PROFILE);
    expect(result.current.needsSetup).toBe(true);
  });

  it('retries once and then falls back to the cached profile on errors', async () => {
    localStorage.setItem('bb_profile_u1', JSON.stringify(PROFILE));
    sb.results.push({ data: null, error: { message: 'down' } }, { data: null, error: { message: 'down' } });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 2000 });
    expect(sb.from).toHaveBeenCalledTimes(2);
    expect(result.current).toMatchObject({ profile: PROFILE, error: false, needsSetup: false });
  });

  it('recovers when the retry succeeds', async () => {
    sb.results.push({ data: null, error: { message: 'blip' } }, { data: PROFILE, error: null });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.profile).toEqual(PROFILE), { timeout: 2000 });
    expect(result.current.error).toBe(false);
  });

  it('reports an error (never setup) when both attempts fail and nothing is cached, and can retry', async () => {
    sb.results.push({ data: null, error: { message: 'down' } }, { data: null, error: { message: 'down' } });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.loading).toBe(false), { timeout: 2000 });
    expect(result.current).toMatchObject({ profile: null, error: true, needsSetup: false });

    sb.results.push({ data: PROFILE, error: null });
    act(() => result.current.retry());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.profile).toEqual(PROFILE));
    expect(result.current.error).toBe(false);
  });

  it('never shows the previous user profile while the next one loads', async () => {
    sb.results.push({ data: PROFILE, error: null });
    const { result, rerender } = renderHook(({ u }) => useProfile(u), { initialProps: { u: makeUser() } });
    await waitFor(() => expect(result.current.profile).toEqual(PROFILE));

    rerender({ u: makeUser({ hunter_name: 'Beto' }, 'u2') });
    expect(result.current.profile).toBeNull();
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
  });
});

describe('useProfile mutations', () => {
  it('creates the profile with name and avatar, then confirms the name in metadata', async () => {
    sb.results.push({ data: null, error: null });
    const user = makeUser({ picture: 'https://img/p.png' });
    const { result } = renderHook(() => useProfile(user));
    await waitFor(() => expect(result.current.needsSetup).toBe(true));

    const created = { ...PROFILE, display_name: 'Nueva', avatar_url: 'https://img/p.png' };
    sb.results.push({ data: created, error: null });
    await act(() => result.current.createProfile('Nueva'));

    expect(sb.calls).toContainEqual({
      method: 'upsert',
      args: [{ id: 'u1', display_name: 'Nueva', avatar_url: 'https://img/p.png' }, { onConflict: 'id' }],
    });
    expect(sb.updateUser).toHaveBeenCalledWith({ data: { hunter_name: 'Nueva' } });
    expect(result.current.profile).toEqual(created);
    expect(JSON.parse(localStorage.getItem('bb_profile_u1')!)).toEqual(created);
  });

  it('does not send an avatar it does not have', async () => {
    sb.results.push({ data: PROFILE, error: null });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    sb.results.push({ data: PROFILE, error: null });
    await act(() => result.current.createProfile('Ana'));
    expect(sb.calls.find((c) => c.method === 'upsert')!.args[0]).toEqual({ id: 'u1', display_name: 'Ana' });
  });

  it('throws when the upsert fails and does not touch the metadata', async () => {
    sb.results.push({ data: null, error: null });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const err = { message: 'duplicate' };
    sb.results.push({ data: null, error: err });
    await expect(result.current.createProfile('Ana')).rejects.toBe(err);
    expect(sb.updateUser).not.toHaveBeenCalled();
  });

  it('throws when saving the metadata fails', async () => {
    sb.results.push({ data: null, error: null });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const metaErr = { message: 'meta' };
    sb.updateUser.mockResolvedValue({ error: metaErr });
    sb.results.push({ data: PROFILE, error: null });
    await expect(result.current.createProfile('Ana')).rejects.toBe(metaErr);
    expect(result.current.profile).toBeNull();
  });

  it('rejects mutations without a user', async () => {
    const { result } = renderHook(() => useProfile(null));
    await expect(result.current.createProfile('x')).rejects.toThrow('No authenticated user');
    await expect(result.current.updateProfile({ display_name: 'x' })).rejects.toThrow();
  });

  it('updates the profile and returns the saved row', async () => {
    sb.results.push({ data: PROFILE, error: null });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.loading).toBe(false));

    const updated = { ...PROFILE, display_name: 'Ana B' };
    sb.results.push({ data: updated, error: null });
    let saved: Profile | undefined;
    await act(async () => {
      saved = await result.current.updateProfile({ display_name: 'Ana B' });
    });
    expect(saved).toEqual(updated);
    expect(sb.calls).toContainEqual({ method: 'update', args: [{ display_name: 'Ana B' }] });
    expect(result.current.profile).toEqual(updated);
  });

  it('propagates update errors keeping the previous profile', async () => {
    sb.results.push({ data: PROFILE, error: null });
    const { result } = renderHook(() => useProfile(makeUser()));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const err = { message: 'rls' };
    sb.results.push({ data: null, error: err });
    await expect(result.current.updateProfile({ avatar_url: 'x' })).rejects.toBe(err);
    expect(result.current.profile).toEqual(PROFILE);
  });
});

describe('clearCachedProfile', () => {
  it('removes the cached profile of that user only', () => {
    localStorage.setItem('bb_profile_u1', '{}');
    localStorage.setItem('bb_profile_u2', '{}');
    clearCachedProfile('u1');
    expect(localStorage.getItem('bb_profile_u1')).toBeNull();
    expect(localStorage.getItem('bb_profile_u2')).toBe('{}');
  });
});
