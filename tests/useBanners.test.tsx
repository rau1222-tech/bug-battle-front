import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '@/i18n';
import type { BannerDraft } from '@/lib/banners';

type Result = { data: unknown; error: unknown };

const sb = vi.hoisted(() => ({
  results: [] as Result[],
  select: vi.fn(),
  order: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const q = {
        select: (...args: unknown[]) => {
          sb.select(...args);
          return q;
        },
        order: (...args: unknown[]) => {
          sb.order(...args);
          return Promise.resolve(sb.results.shift() ?? { data: [], error: null });
        },
      };
      return q;
    },
    rpc: sb.rpc,
  },
}));

import { useBanners } from '@/hooks/useBanners';

const row = (id: string, cards: { card_id: string; peso_aparicion: number }[] | null = [{ card_id: 'hotfix', peso_aparicion: 3 }]) => ({
  id,
  titulo: `Banner ${id}`,
  fecha_inicio: '2026-01-01T00:00:00Z',
  fecha_fin: '2026-12-31T00:00:00Z',
  coste: 100,
  cartas_por_sobre: 3,
  banner_cards: cards,
});

const draft = (patch: Partial<BannerDraft> = {}): BannerDraft => ({
  titulo: '  Nuevo  ',
  fechaInicio: '2026-01-01T00:00:00Z',
  fechaFin: '2026-02-01T00:00:00Z',
  coste: 150,
  cartasPorSobre: 3,
  cards: [{ cardId: 'hotfix', pesoAparicion: 2 }],
  ...patch,
});

beforeEach(() => {
  sb.results = [];
  sb.select.mockReset();
  sb.order.mockReset();
  sb.rpc.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('useBanners', () => {
  it('loads banners newest first, mapped to the app model', async () => {
    sb.results.push({ data: [row('b1'), row('b2', null)], error: null });
    const { result } = renderHook(() => useBanners());
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(sb.order).toHaveBeenCalledWith('fecha_inicio', { ascending: false });
    expect(sb.select.mock.calls[0][0]).toContain('banner_cards(card_id, peso_aparicion)');
    expect(result.current.error).toBeNull();
    expect(result.current.banners).toEqual([
      {
        id: 'b1',
        titulo: 'Banner b1',
        fechaInicio: '2026-01-01T00:00:00Z',
        fechaFin: '2026-12-31T00:00:00Z',
        coste: 100,
        cartasPorSobre: 3,
        cards: [{ cardId: 'hotfix', pesoAparicion: 3 }],
      },
      expect.objectContaining({ id: 'b2', cards: [] }),
    ]);
  });

  it('reports load errors', async () => {
    sb.results.push({ data: null, error: { message: 'permission denied' } });
    const { result } = renderHook(() => useBanners());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('permission denied');
    expect(result.current.banners).toEqual([]);
  });

  it('refreshes and clears a previous error', async () => {
    sb.results.push({ data: null, error: { message: 'boom' } }, { data: [row('b1')], error: null });
    const { result } = renderHook(() => useBanners());
    await waitFor(() => expect(result.current.error).toBe('boom'));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.banners).toHaveLength(1));
    expect(result.current.error).toBeNull();
  });

  it('saves a valid banner through the RPC and reloads', async () => {
    sb.results.push({ data: [], error: null }, { data: [row('new')], error: null });
    sb.rpc.mockResolvedValue({ data: 'new', error: null });
    const { result } = renderHook(() => useBanners());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let id = '';
    await act(async () => {
      id = await result.current.saveBanner(null, draft());
    });
    expect(id).toBe('new');
    expect(sb.rpc).toHaveBeenCalledWith('save_banner', {
      p_banner_id: null,
      p_titulo: 'Nuevo',
      p_fecha_inicio: '2026-01-01T00:00:00Z',
      p_fecha_fin: '2026-02-01T00:00:00Z',
      p_coste: 150,
      p_cartas_por_sobre: 3,
      p_cards: [{ card_id: 'hotfix', peso_aparicion: 2 }],
    });
    await waitFor(() => expect(result.current.banners.map((b) => b.id)).toEqual(['new']));
  });

  it('rejects an invalid draft without calling the server', async () => {
    const { result } = renderHook(() => useBanners());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await expect(result.current.saveBanner('b1', draft({ titulo: '   ' }))).rejects.toThrow(t('gacha.validation.titleRequired'));
    await expect(result.current.saveBanner('b1', draft({ cards: [] }))).rejects.toThrow(t('gacha.validation.noCards'));
    expect(sb.rpc).not.toHaveBeenCalled();
  });

  it('surfaces server errors when saving', async () => {
    sb.rpc.mockResolvedValue({ data: null, error: { message: 'admin only' } });
    const { result } = renderHook(() => useBanners());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await expect(result.current.saveBanner('b1', draft())).rejects.toThrow('admin only');
    expect(sb.order).toHaveBeenCalledTimes(1);
  });
});
