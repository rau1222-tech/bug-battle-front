import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const STORAGE_KEY = 'bug-battle.settings';
const DEFAULTS = { theme: 'cyan', soundEnabled: true, volume: 0.8, reduceMotion: false };

/** Settings are read once at import time, so each scenario loads a fresh module. */
async function loadSettings(stored?: string) {
  if (stored !== undefined) localStorage.setItem(STORAGE_KEY, stored);
  vi.resetModules();
  return import('@/lib/settings');
}

let store: Map<string, string>;
let failWrites: boolean;

beforeEach(() => {
  store = new Map();
  failWrites = false;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (failWrites) throw new Error('QuotaExceeded');
      store.set(k, v);
    },
  });
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.reduceMotion;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('settings loading', () => {
  it('uses defaults when nothing is stored', async () => {
    const { getSettings } = await loadSettings();
    expect(getSettings()).toEqual(DEFAULTS);
  });

  it('restores valid stored settings', async () => {
    const stored = { theme: 'rose', soundEnabled: false, volume: 0.25, reduceMotion: true };
    const { getSettings } = await loadSettings(JSON.stringify(stored));
    expect(getSettings()).toEqual(stored);
  });

  it('falls back to defaults on corrupt JSON', async () => {
    const { getSettings } = await loadSettings('{not json');
    expect(getSettings()).toEqual(DEFAULTS);
  });

  it('replaces each invalid field with its default but keeps the valid ones', async () => {
    const { getSettings } = await loadSettings(JSON.stringify({ theme: 'pink', soundEnabled: 'yes', volume: 0.5, reduceMotion: 1 }));
    expect(getSettings()).toEqual({ ...DEFAULTS, volume: 0.5 });
  });

  it('rejects volumes outside 0..1 or not numbers, and accepts both bounds', async () => {
    for (const volume of [-0.1, 1.5, '0.5', null]) {
      const { getSettings } = await loadSettings(JSON.stringify({ volume }));
      expect(getSettings().volume).toBe(DEFAULTS.volume);
    }
    for (const volume of [0, 1]) {
      const { getSettings } = await loadSettings(JSON.stringify({ volume }));
      expect(getSettings().volume).toBe(volume);
    }
  });

  it('falls back to defaults when storage holds a non-object JSON value', async () => {
    const { getSettings } = await loadSettings('null');
    expect(getSettings()).toEqual(DEFAULTS);
  });

  it('applies the loaded theme and motion preference to the document', async () => {
    await loadSettings(JSON.stringify({ theme: 'violet', reduceMotion: true }));
    expect(document.documentElement.dataset.theme).toBe('violet');
    expect(document.documentElement.dataset.reduceMotion).toBe('true');
  });
});

describe('updateSettings', () => {
  it('merges changes, persists them and syncs the document', async () => {
    const { getSettings, updateSettings } = await loadSettings();
    updateSettings({ theme: 'amber', reduceMotion: true });
    expect(getSettings()).toEqual({ ...DEFAULTS, theme: 'amber', reduceMotion: true });
    expect(JSON.parse(store.get(STORAGE_KEY)!)).toEqual(getSettings());
    expect(document.documentElement.dataset.theme).toBe('amber');
    expect(document.documentElement.dataset.reduceMotion).toBe('true');
  });

  it('persisted changes survive a reload', async () => {
    const first = await loadSettings();
    first.updateSettings({ soundEnabled: false, volume: 0.3 });
    const second = await loadSettings();
    expect(second.getSettings()).toEqual({ ...DEFAULTS, soundEnabled: false, volume: 0.3 });
  });

  it('returns a new object so snapshot consumers detect the change', async () => {
    const { getSettings, updateSettings } = await loadSettings();
    const before = getSettings();
    updateSettings({ volume: 0.1 });
    expect(getSettings()).not.toBe(before);
    expect(before.volume).toBe(DEFAULTS.volume);
  });

  it('still applies the change for the session when storage is unavailable', async () => {
    const { getSettings, updateSettings } = await loadSettings();
    failWrites = true;
    expect(() => updateSettings({ theme: 'lime' })).not.toThrow();
    expect(getSettings().theme).toBe('lime');
    expect(document.documentElement.dataset.theme).toBe('lime');
  });
});

describe('useSettings', () => {
  it('re-renders subscribers with the updated settings', async () => {
    const { updateSettings, useSettings } = await loadSettings();
    const { result, unmount } = renderHook(() => useSettings());
    expect(result.current).toEqual(DEFAULTS);
    act(() => updateSettings({ theme: 'rose' }));
    expect(result.current.theme).toBe('rose');
    unmount();
  });
});
