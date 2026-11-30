import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_DEFINITIONS, SKILLS } from '@/constants';

type Result = { data: unknown; error: unknown };

const sb = vi.hoisted(() => ({ results: {} as Record<string, Result> }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const result = () => Promise.resolve(sb.results[table] ?? { data: [], error: null });
      const q = {
        select: () => q,
        order: () => q,
        then: (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => result().then(res, rej),
      };
      return q;
    },
  },
}));

import { useCards } from '@/hooks/useCards';

const cardRow = (id: string, patch: Record<string, unknown> = {}) => ({
  id,
  nombre: `Carta ${id}`,
  tipo: 'programador',
  potencia: 2,
  coste: 3,
  ataque_coste: 1,
  cordura_max: 4,
  descripcion: 'desc',
  image_url: null,
  audio_url: null,
  gacha_peso: 30,
  ...patch,
});

beforeEach(() => {
  sb.results = {};
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('useCards', () => {
  it('starts with the built-in cards and skills', async () => {
    const { result } = renderHook(() => useCards());
    expect(result.current.cards).toBe(CARD_DEFINITIONS);
    expect(result.current.skills).toBe(SKILLS);
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
  });

  it('loads cards with their skills, weights and the skill definitions', async () => {
    sb.results.cards = {
      data: [
        cardRow('custom-1', { image_url: 'https://img/1.png', descripcion: null }),
        cardRow('hotfix', { tipo: 'consumible', potencia: null, ataque_coste: null, cordura_max: null, gacha_peso: 5 }),
      ],
      error: null,
    };
    sb.results.card_skills = {
      data: [
        { card_id: 'custom-1', skill_id: 1, potencia: 2, coste: 1, duracion: 0, orden: 0 },
        { card_id: 'custom-1', skill_id: 3, potencia: 0, coste: 2, duracion: 1, orden: 1 },
      ],
      error: null,
    };
    sb.results.skills = {
      data: [{ id: 1, nombre: 'Refactor', descripcion: null, objetivo: 'bug', accion_tipo: 'DANIO_DIRECTO', efecto_tipo: null }],
      error: null,
    };
    const { result } = renderHook(() => useCards());
    await waitFor(() => expect(result.current.loading).toBe(false));

    const [custom, hotfix] = result.current.cards;
    expect(custom).toEqual({
      id: 'custom-1',
      nombre: 'Carta custom-1',
      tipo: 'programador',
      potencia: 2,
      coste: 3,
      ataqueCoste: 1,
      corduraMax: 4,
      descripcion: '',
      image: 'https://img/1.png',
      audio: undefined,
      gachaPeso: 30,
      habilidades: [
        [1, 2, 1, 0],
        [3, 0, 2, 1],
      ],
    });
    // Built-in art is kept for known cards without a stored image
    const builtinHotfix = CARD_DEFINITIONS.find((c) => c.id === 'hotfix')!;
    expect(hotfix).toMatchObject({ potencia: undefined, ataqueCoste: undefined, corduraMax: undefined, image: builtinHotfix.image, habilidades: [] });
    expect(result.current.gachaWeightById).toEqual({ 'custom-1': 30, hotfix: 5 });
    expect(result.current.skills).toEqual({
      1: { id: 1, nombre: 'Refactor', descripcion: '', objetivo: 'bug', accionTipo: 'DANIO_DIRECTO', efectoTipo: undefined },
    });
  });

  it('keeps the built-in skills when the DB has none', async () => {
    sb.results.cards = { data: [cardRow('a')], error: null };
    const { result } = renderHook(() => useCards());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.cards.map((c) => c.id)).toEqual(['a']);
    expect(result.current.skills).toBe(SKILLS);
  });

  it('keeps the built-in cards when the DB returns no cards', async () => {
    const { result } = renderHook(() => useCards());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.cards).toBe(CARD_DEFINITIONS);
    expect(result.current.gachaWeightById).toEqual({});
  });

  it('reloads from the database on demand', async () => {
    sb.results.cards = { data: [cardRow('a')], error: null };
    const { result } = renderHook(() => useCards());
    await waitFor(() => expect(result.current.cards.map((c) => c.id)).toEqual(['a']));
    sb.results.cards = { data: [cardRow('a'), cardRow('b')], error: null };
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.cards.map((c) => c.id)).toEqual(['a', 'b']));
  });

  it.each(['cards', 'card_skills', 'skills'])('falls back to the built-in data when %s fails', async (table) => {
    sb.results.cards = { data: [cardRow('a')], error: null };
    sb.results[table] = { data: null, error: { message: `${table} down` } };
    const { result } = renderHook(() => useCards());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.cards).toBe(CARD_DEFINITIONS);
    expect(result.current.skills).toBe(SKILLS);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('falling back'), expect.objectContaining({ message: `${table} down` }));
  });
});
