import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '@/i18n';
import { RARITY_GACHA_WEIGHT } from '@/hooks/useCollection';

type Result = { data?: unknown; error: unknown };

const sb = vi.hoisted(() => ({
  insert: vi.fn(),
  del: vi.fn(),
  update: vi.fn(),
  select: vi.fn(),
  upload: vi.fn(),
  getPublicUrl: vi.fn(),
  remove: vi.fn(),
  bucket: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => ({
      insert: (rows: unknown) => sb.insert(table, rows),
      delete: () => ({ eq: (...args: unknown[]) => sb.del(table, ...args) }),
      update: (values: unknown) => ({ eq: (...args: unknown[]) => sb.update(table, values, ...args) }),
      select: () => {
        const q = {
          eq: () => q,
          single: () => sb.select(table),
          then: (res: (v: Result) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(sb.select(table)).then(res, rej),
        };
        return q;
      },
    }),
    storage: {
      from: (bucket: string) => {
        sb.bucket(bucket);
        return { upload: sb.upload, getPublicUrl: sb.getPublicUrl, remove: sb.remove };
      },
    },
  },
}));

import { useCardCreate, type CreateCardInput } from '@/hooks/useCardCreate';

const base = (patch: Partial<CreateCardInput> = {}): CreateCardInput => ({
  nombre: '  Débug Ñinja!  ',
  tipo: 'programador',
  rareza: 'raro',
  potencia: 2,
  coste: 3.7,
  ataqueCoste: 1,
  corduraMax: 4,
  descripcion: '  Arregla cosas  ',
  habilidades: [],
  ...patch,
});

const callsFor = (fn: ReturnType<typeof vi.fn>, table: string) => fn.mock.calls.filter((c) => c[0] === table);
const skill = (skillId: number) => ({ skillId, accionTipo: 'DANIO_DIRECTO' as const, potencia: 1, coste: 1, duracion: 0 });

const OLD_CARD = { nombre: 'Viejo', tipo: 'programador', potencia: 1, coste: 1, ataque_coste: 1, cordura_max: 2, descripcion: '', image_url: null, gacha_peso: 30 };
const OLD_SKILLS = [{ card_id: 'card-1', skill_id: 9, potencia: 1, coste: 1, duracion: 0, orden: 0 }];

beforeEach(() => {
  sb.insert.mockReset().mockResolvedValue({ error: null });
  sb.del.mockReset().mockResolvedValue({ error: null });
  sb.update.mockReset().mockResolvedValue({ error: null });
  sb.select.mockReset().mockImplementation(async (table: string) => (table === 'cards' ? { data: OLD_CARD, error: null } : { data: OLD_SKILLS, error: null }));
  sb.upload.mockReset().mockResolvedValue({ error: null });
  sb.getPublicUrl.mockReset().mockImplementation((path: string) => ({ data: { publicUrl: `https://cdn/${path}` } }));
  sb.remove.mockReset().mockResolvedValue({ error: null });
  sb.bucket.mockReset();
});

describe('useCardCreate validation', () => {
  it.each([
    [{ nombre: '   ' }, 'cards.error.nameRequired'],
    [{ coste: -1 }, 'cards.error.costNegative'],
    [{ potencia: -1 }, 'cards.error.powerNegative'],
    [{ corduraMax: 0 }, 'cards.error.maxSanityPositive'],
    [{ habilidades: [{ ...skill(1), skillId: null }] }, 'cards.error.invalidSkill'],
  ])('rejects %o on create and update', async (patch, key) => {
    const { result } = renderHook(() => useCardCreate());
    await expect(result.current.createCard(base(patch))).rejects.toThrow(t(key));
    await expect(result.current.updateCard('card-1', base(patch))).rejects.toThrow(t(key));
    expect(sb.insert).not.toHaveBeenCalled();
    expect(sb.update).not.toHaveBeenCalled();
    expect(result.current.saving).toBe(false);
  });

  it('does not require power or sanity for consumables', async () => {
    const { result } = renderHook(() => useCardCreate());
    await act(() => result.current.createCard(base({ tipo: 'consumible', potencia: -5, corduraMax: 0 })));
    expect(callsFor(sb.insert, 'cards')[0][1]).toMatchObject({ tipo: 'consumible', potencia: null, ataque_coste: null, cordura_max: null });
  });
});

describe('createCard', () => {
  it('inserts a card with a slugged unique id and normalized values', async () => {
    const { result } = renderHook(() => useCardCreate());
    let id = '';
    await act(async () => {
      id = await result.current.createCard(base({ imageUrl: '  https://img/x.png ' }));
    });
    expect(id).toMatch(/^d-bug-inja-[a-z0-9]+$/);
    expect(sb.insert).toHaveBeenCalledTimes(1);
    expect(sb.insert).toHaveBeenCalledWith('cards', {
      id,
      nombre: 'Débug Ñinja!',
      tipo: 'programador',
      potencia: 2,
      coste: 3,
      ataque_coste: 1,
      cordura_max: 4,
      descripcion: 'Arregla cosas',
      image_url: 'https://img/x.png',
      gacha_peso: RARITY_GACHA_WEIGHT.raro,
    });
  });

  it('keeps an explicit gacha weight', async () => {
    const { result } = renderHook(() => useCardCreate());
    await act(() => result.current.createCard(base({ gachaPeso: 17 })));
    expect(callsFor(sb.insert, 'cards')[0][1].gacha_peso).toBe(17);
  });

  it('uses a generic id when the name has no slug characters, and null image by default', async () => {
    const { result } = renderHook(() => useCardCreate());
    const id = await act(() => result.current.createCard(base({ nombre: '¡¿?!' })));
    expect(id).toMatch(/^card-/);
    expect(callsFor(sb.insert, 'cards')[0][1].image_url).toBeNull();
  });

  it('is saving while the request is in flight', async () => {
    let release!: (v: unknown) => void;
    sb.insert.mockReturnValueOnce(new Promise((r) => (release = r)));
    const { result } = renderHook(() => useCardCreate());
    let pending!: Promise<string>;
    act(() => {
      pending = result.current.createCard(base());
    });
    expect(result.current.saving).toBe(true);
    await act(async () => {
      release({ error: null });
      await pending;
    });
    expect(result.current.saving).toBe(false);
  });

  it('uploads the image and stores its public URL', async () => {
    const file = new File(['x'], 'foto.jpeg', { type: 'image/jpeg' });
    const { result } = renderHook(() => useCardCreate());
    const id = await act(() => result.current.createCard(base({ imageFile: file, imageUrl: 'ignored' })));
    expect(sb.bucket).toHaveBeenCalledWith('card-images');
    expect(sb.upload).toHaveBeenCalledWith(`${id}.jpeg`, file, { upsert: true });
    expect(callsFor(sb.insert, 'cards')[0][1].image_url).toBe(`https://cdn/${id}.jpeg`);
  });

  it('fails without inserting when the upload fails', async () => {
    sb.upload.mockResolvedValue({ error: { message: 'too big' } });
    const { result } = renderHook(() => useCardCreate());
    await act(() => expect(result.current.createCard(base({ imageFile: new File(['x'], 'a.png') }))).rejects.toThrow('too big'));
    expect(sb.insert).not.toHaveBeenCalled();
    expect(sb.remove).not.toHaveBeenCalled();
    expect(result.current.saving).toBe(false);
  });

  it('removes the uploaded image when inserting the card fails', async () => {
    sb.insert.mockResolvedValue({ error: { message: 'duplicate key' } });
    const { result } = renderHook(() => useCardCreate());
    await act(() => expect(result.current.createCard(base({ imageFile: new File(['x'], 'a.webp') }))).rejects.toThrow('duplicate key'));
    expect(sb.remove).toHaveBeenCalledWith([expect.stringMatching(/\.webp$/)]);
  });

  it('inserts skills in order with values normalized per action type', async () => {
    const { result } = renderHook(() => useCardCreate());
    const id = await act(() =>
      result.current.createCard(
        base({
          habilidades: [
            { skillId: 1, accionTipo: 'APLICAR_ESTADO', potencia: 2.9, coste: -1, duracion: 2.5 },
            { skillId: 2, accionTipo: 'DANIO_DIRECTO', potencia: 3, coste: 2, duracion: 4 },
            { skillId: 3, accionTipo: 'CURAR_CORDURA', potencia: 1, coste: 1, duracion: 9 },
            { skillId: 4, accionTipo: 'DEVOLVER_MANO', potencia: 5, coste: 3, duracion: 9 },
          ],
        }),
      ),
    );
    expect(sb.insert).toHaveBeenCalledWith('card_skills', [
      { card_id: id, skill_id: 1, potencia: 2, coste: 0, duracion: 2, orden: 0 },
      { card_id: id, skill_id: 2, potencia: 3, coste: 2, duracion: 0, orden: 1 },
      { card_id: id, skill_id: 3, potencia: 1, coste: 1, duracion: 0, orden: 2 },
      { card_id: id, skill_id: 4, potencia: 0, coste: 3, duracion: 0, orden: 3 },
    ]);
  });

  it('rolls back the card (and image) when inserting skills fails', async () => {
    sb.insert.mockImplementation(async (table: string) => (table === 'card_skills' ? { error: { message: 'bad skill' } } : { error: null }));
    const { result } = renderHook(() => useCardCreate());
    await act(() => expect(result.current.createCard(base({ imageFile: new File(['x'], 'a.png'), habilidades: [skill(1)] }))).rejects.toThrow('bad skill'));
    const cardId = callsFor(sb.insert, 'cards')[0][1].id;
    expect(sb.del).toHaveBeenCalledWith('cards', 'id', cardId);
    expect(sb.remove).toHaveBeenCalledWith([`${cardId}.png`]);
  });
});

describe('updateCard', () => {
  it('updates the card in place and replaces its skills', async () => {
    const { result } = renderHook(() => useCardCreate());
    let id = '';
    await act(async () => {
      id = await result.current.updateCard('card-1', base({ habilidades: [skill(2)] }));
    });
    expect(id).toBe('card-1');
    expect(sb.update).toHaveBeenCalledTimes(1);
    expect(sb.update).toHaveBeenCalledWith('cards', expect.objectContaining({ nombre: 'Débug Ñinja!', coste: 3 }), 'id', 'card-1');
    expect(sb.update.mock.calls[0][1]).not.toHaveProperty('id');
    expect(sb.del).toHaveBeenCalledWith('card_skills', 'card_id', 'card-1');
    expect(sb.insert).toHaveBeenCalledWith('card_skills', [{ card_id: 'card-1', skill_id: 2, potencia: 1, coste: 1, duracion: 0, orden: 0 }]);
    expect(result.current.saving).toBe(false);
  });

  it('only deletes the skills when the card has none now', async () => {
    const { result } = renderHook(() => useCardCreate());
    await act(() => result.current.updateCard('card-1', base()));
    expect(sb.del).toHaveBeenCalledWith('card_skills', 'card_id', 'card-1');
    expect(sb.insert).not.toHaveBeenCalled();
  });

  it('uploads a new image under a fresh name', async () => {
    const { result } = renderHook(() => useCardCreate());
    await act(() => result.current.updateCard('card-1', base({ imageFile: new File(['x'], 'n.png') })));
    const path = sb.upload.mock.calls[0][0] as string;
    expect(path).toMatch(/^card-1-[a-z0-9]+\.png$/);
    expect(sb.update.mock.calls[0][1].image_url).toBe(`https://cdn/${path}`);
  });

  it('fails before changing anything when the current card cannot be read', async () => {
    sb.select.mockImplementation(async (table: string) => (table === 'cards' ? { data: null, error: { message: 'not found' } } : { data: [], error: null }));
    const { result } = renderHook(() => useCardCreate());
    await act(() => expect(result.current.updateCard('card-1', base({ imageFile: new File(['x'], 'n.png') }))).rejects.toThrow('not found'));
    expect(sb.upload).not.toHaveBeenCalled();
    expect(sb.update).not.toHaveBeenCalled();
  });

  it('fails when the current skills cannot be read', async () => {
    sb.select.mockImplementation(async (table: string) => (table === 'cards' ? { data: OLD_CARD, error: null } : { data: null, error: { message: 'skills down' } }));
    const { result } = renderHook(() => useCardCreate());
    await act(() => expect(result.current.updateCard('card-1', base())).rejects.toThrow('skills down'));
    expect(sb.update).not.toHaveBeenCalled();
  });

  it('removes the new image when the card update fails', async () => {
    sb.update.mockResolvedValue({ error: { message: 'rls' } });
    const { result } = renderHook(() => useCardCreate());
    await act(() => expect(result.current.updateCard('card-1', base({ imageFile: new File(['x'], 'n.png') }))).rejects.toThrow('rls'));
    expect(sb.remove).toHaveBeenCalledWith([sb.upload.mock.calls[0][0]]);
    expect(sb.del).not.toHaveBeenCalled();
  });

  it('restores the previous card and skills when inserting the new skills fails', async () => {
    sb.insert.mockImplementation(async (_table: string, rows: unknown) => (rows === OLD_SKILLS ? { error: null } : { error: { message: 'bad skill' } }));
    const { result } = renderHook(() => useCardCreate());
    await act(() => expect(result.current.updateCard('card-1', base({ habilidades: [skill(2)] }))).rejects.toThrow('bad skill'));
    expect(sb.update).toHaveBeenLastCalledWith('cards', OLD_CARD, 'id', 'card-1');
    expect(sb.insert).toHaveBeenLastCalledWith('card_skills', OLD_SKILLS);
  });

  it('restores the card but does not re-insert skills when deleting them failed', async () => {
    sb.del.mockResolvedValue({ error: { message: 'delete failed' } });
    const { result } = renderHook(() => useCardCreate());
    await act(() => expect(result.current.updateCard('card-1', base({ habilidades: [skill(2)] }))).rejects.toThrow('delete failed'));
    expect(sb.update).toHaveBeenLastCalledWith('cards', OLD_CARD, 'id', 'card-1');
    expect(sb.insert).not.toHaveBeenCalled();
  });
});
