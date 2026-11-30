import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reducer } from '@/hooks/use-toast';

type ToastModule = typeof import('@/hooks/use-toast');
type State = Parameters<typeof reducer>[0];

const item = (id: string, patch: Record<string, unknown> = {}) => ({ id, title: `t${id}`, open: true, ...patch });

describe('toast reducer', () => {
  it('adds new toasts first and keeps only the limit (1)', () => {
    let state: State = { toasts: [] };
    state = reducer(state, { type: 'ADD_TOAST', toast: item('1') });
    state = reducer(state, { type: 'ADD_TOAST', toast: item('2') });
    expect(state.toasts.map((t) => t.id)).toEqual(['2']);
  });

  it('updates only the matching toast', () => {
    const state: State = { toasts: [item('1'), item('2')] };
    const next = reducer(state, { type: 'UPDATE_TOAST', toast: { id: '2', title: 'nuevo' } });
    expect(next.toasts).toEqual([item('1'), item('2', { title: 'nuevo' })]);
    expect(state.toasts[1].title).toBe('t2');
  });

  it('removes one toast by id or all when no id is given', () => {
    const state: State = { toasts: [item('1'), item('2')] };
    expect(reducer(state, { type: 'REMOVE_TOAST', toastId: '1' }).toasts.map((t) => t.id)).toEqual(['2']);
    expect(reducer(state, { type: 'REMOVE_TOAST' }).toasts).toEqual([]);
  });

  describe('DISMISS_TOAST', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('closes only the given toast', () => {
      const next = reducer({ toasts: [item('d1'), item('d2')] }, { type: 'DISMISS_TOAST', toastId: 'd1' });
      expect(next.toasts.map((t) => t.open)).toEqual([false, true]);
    });

    it('closes every toast when no id is given', () => {
      const next = reducer({ toasts: [item('d3'), item('d4')] }, { type: 'DISMISS_TOAST' });
      expect(next.toasts.every((t) => t.open === false)).toBe(true);
    });
  });
});

describe('toast() and useToast', () => {
  let mod: ToastModule;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    mod = await import('@/hooks/use-toast');
  });
  afterEach(() => vi.useRealTimers());

  it('shows a toast in every subscribed hook', () => {
    const a = renderHook(() => mod.useToast());
    const b = renderHook(() => mod.useToast());
    act(() => {
      mod.toast({ title: 'Hola' });
    });
    expect(a.result.current.toasts).toHaveLength(1);
    expect(a.result.current.toasts[0]).toMatchObject({ title: 'Hola', open: true });
    expect(b.result.current.toasts[0].id).toBe(a.result.current.toasts[0].id);
  });

  it('generates unique ids and replaces the previous toast (limit 1)', () => {
    const { result } = renderHook(() => mod.useToast());
    let first = '';
    let second = '';
    act(() => {
      first = mod.toast({ title: 'A' }).id;
      second = mod.toast({ title: 'B' }).id;
    });
    expect(first).not.toBe(second);
    expect(result.current.toasts.map((t) => t.title)).toEqual(['B']);
  });

  it('updates a toast through its handle', () => {
    const { result } = renderHook(() => mod.useToast());
    act(() => {
      const handle = mod.toast({ title: 'Cargando' });
      handle.update({ id: handle.id, title: 'Listo' });
    });
    expect(result.current.toasts[0].title).toBe('Listo');
  });

  it('dismisses, then removes the toast after the delay', () => {
    const { result } = renderHook(() => mod.useToast());
    act(() => {
      mod.toast({ title: 'Adiós' }).dismiss();
    });
    expect(result.current.toasts[0].open).toBe(false);
    act(() => {
      vi.advanceTimersByTime(1_000_000);
    });
    expect(result.current.toasts).toEqual([]);
  });

  it('dismisses when the toast reports it was closed', () => {
    const { result } = renderHook(() => mod.useToast());
    act(() => {
      mod.toast({ title: 'X' });
    });
    act(() => result.current.toasts[0].onOpenChange?.(false));
    expect(result.current.toasts[0].open).toBe(false);
  });

  it('dismisses all toasts from the hook', () => {
    const { result } = renderHook(() => mod.useToast());
    act(() => {
      mod.toast({ title: 'X' });
    });
    act(() => result.current.dismiss());
    expect(result.current.toasts[0].open).toBe(false);
  });

  it('stops updating an unmounted hook', () => {
    const { result, unmount } = renderHook(() => mod.useToast());
    unmount();
    act(() => {
      mod.toast({ title: 'Tarde' });
    });
    expect(result.current.toasts).toEqual([]);
  });
});
