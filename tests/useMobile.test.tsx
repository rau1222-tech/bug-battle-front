import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useIsMobile } from '@/hooks/use-mobile';

const originalMatchMedia = window.matchMedia;
const originalWidth = window.innerWidth;

function mockMatchMedia() {
  const listeners = new Set<() => void>();
  const mql = {
    matches: false,
    media: '',
    addEventListener: vi.fn((_: string, cb: () => void) => listeners.add(cb)),
    removeEventListener: vi.fn((_: string, cb: () => void) => listeners.delete(cb)),
  };
  const matchMedia = vi.fn((query: string) => ({ ...mql, media: query }));
  window.matchMedia = matchMedia as unknown as typeof window.matchMedia;
  return { matchMedia, mql, fire: () => listeners.forEach((cb) => cb()), listeners };
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  window.innerWidth = originalWidth;
});

describe('useIsMobile', () => {
  it('is true below the 768px breakpoint and queries the right media', () => {
    const { matchMedia } = mockMatchMedia();
    window.innerWidth = 500;
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith('(max-width: 767px)');
  });

  it('is false at exactly the breakpoint', () => {
    mockMatchMedia();
    window.innerWidth = 768;
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
  });

  it('updates when the media query changes', () => {
    const { fire } = mockMatchMedia();
    window.innerWidth = 1024;
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);

    window.innerWidth = 400;
    act(() => fire());
    expect(result.current).toBe(true);

    window.innerWidth = 900;
    act(() => fire());
    expect(result.current).toBe(false);
  });

  it('removes its listener on unmount', () => {
    const { mql, listeners } = mockMatchMedia();
    const { unmount } = renderHook(() => useIsMobile());
    expect(listeners.size).toBe(1);
    unmount();
    expect(mql.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
    expect(listeners.size).toBe(0);
  });
});
