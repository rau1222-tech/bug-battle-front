import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));

import { useGameStats } from '@/hooks/useGameStats';

beforeEach(() => rpc.mockReset());

describe('useGameStats', () => {
  it('records a win and returns the gold awarded', async () => {
    rpc.mockResolvedValue({ data: 25, error: null });
    const { result } = renderHook(() => useGameStats('u1'));
    await expect(result.current.recordResult('win')).resolves.toBe(25);
    expect(rpc).toHaveBeenCalledWith('record_bot_result', { p_won: true });
  });

  it('records a loss, defaulting to 0 gold when the server returns nothing', async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useGameStats('u1'));
    await expect(result.current.recordResult('loss')).resolves.toBe(0);
    expect(rpc).toHaveBeenCalledWith('record_bot_result', { p_won: false });
  });

  it.each([null, undefined, ''])('does not record anything without a user (%o)', async (userId) => {
    const { result } = renderHook(() => useGameStats(userId));
    await expect(result.current.recordResult('win')).resolves.toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('throws the server error', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'daily cap' } });
    const { result } = renderHook(() => useGameStats('u1'));
    await expect(result.current.recordResult('win')).rejects.toThrow('daily cap');
  });

  it('keeps a stable callback for the same user', () => {
    const { result, rerender } = renderHook(({ id }) => useGameStats(id), { initialProps: { id: 'u1' } });
    const first = result.current.recordResult;
    rerender({ id: 'u1' });
    expect(result.current.recordResult).toBe(first);
    rerender({ id: 'u2' });
    expect(result.current.recordResult).not.toBe(first);
  });
});
