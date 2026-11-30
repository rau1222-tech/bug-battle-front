import { describe, expect, it } from 'vitest';
import {
  CARD_DEFINITIONS,
  DECK_SIZE,
  DEFAULT_CARD_IMAGE,
  calcularPotenciaReal,
  createDeck,
  resolveCardImage,
  type CardInstance,
} from '@/constants/cards';
import { SKILLS } from '@/constants/skills';
import type { Effect } from '@/constants/effects';

const def = (id: string) => CARD_DEFINITIONS.find((c) => c.id === id)!;

const instance = (id: string, efectosActivos: Effect[] = []): CardInstance => ({
  instanceId: `${id}-0`,
  definition: def(id),
  cordura: def(id).corduraMax ?? 0,
  efectosActivos,
  disponible: true,
});

/** Deterministic PRNG so shuffles are reproducible. */
const seq = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe('card catalog integrity', () => {
  it('has unique card ids', () => {
    const ids = CARD_DEFINITIONS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only references existing skills', () => {
    for (const card of CARD_DEFINITIONS) {
      for (const [skillId] of card.habilidades) expect(SKILLS[skillId], `${card.id} -> skill ${skillId}`).toBeDefined();
    }
  });

  it('gives programmers and QA the combat stats they need', () => {
    for (const card of CARD_DEFINITIONS.filter((c) => c.tipo !== 'consumible')) {
      expect(card.potencia, card.id).toBeGreaterThanOrEqual(0);
      expect(card.ataqueCoste, card.id).toBeGreaterThanOrEqual(0);
      expect(card.corduraMax, card.id).toBeGreaterThan(0);
    }
  });

  it('makes every consumable do something', () => {
    for (const card of CARD_DEFINITIONS.filter((c) => c.tipo === 'consumible')) {
      expect(card.habilidades.length, card.id).toBeGreaterThan(0);
    }
  });

  it('uses non-negative integer skill tuples', () => {
    for (const card of CARD_DEFINITIONS) {
      for (const tuple of card.habilidades) {
        expect(tuple, card.id).toHaveLength(4);
        for (const n of tuple) expect(Number.isInteger(n) && n >= 0, `${card.id}: ${tuple}`).toBe(true);
      }
    }
  });
});

describe('skills integrity', () => {
  it('keys every skill by its own id', () => {
    for (const [key, skill] of Object.entries(SKILLS)) expect(skill.id).toBe(Number(key));
  });

  it('only state skills declare an effect type', () => {
    for (const skill of Object.values(SKILLS)) {
      expect(skill.efectoTipo !== undefined, skill.nombre).toBe(skill.accionTipo === 'APLICAR_ESTADO');
    }
  });

  it('targets match the kind of action', () => {
    for (const skill of Object.values(SKILLS)) {
      if (skill.accionTipo === 'DANIO_DIRECTO') expect(skill.objetivo).toBe('bug');
      if (skill.accionTipo === 'DEVOLVER_MANO') expect(skill.objetivo).toBe('carta_enemiga');
      if (skill.accionTipo === 'CURAR_CORDURA' || skill.accionTipo === 'APLICAR_ESTADO') expect(skill.objetivo).toBe('carta_aliada');
    }
  });
});

describe('resolveCardImage', () => {
  it('keeps a provided image', () => {
    expect(resolveCardImage('https://cdn/x.png')).toBe('https://cdn/x.png');
  });

  it('falls back to the default image when missing or blank', () => {
    expect(resolveCardImage()).toBe(DEFAULT_CARD_IMAGE);
    expect(resolveCardImage('')).toBe(DEFAULT_CARD_IMAGE);
    expect(resolveCardImage('   ')).toBe(DEFAULT_CARD_IMAGE);
  });
});

describe('calcularPotenciaReal', () => {
  it('returns the base power without effects', () => {
    expect(calcularPotenciaReal(instance('senior-dev'))).toBe(def('senior-dev').potencia);
  });

  it('adds buffs, subtracts debuffs and ignores shields', () => {
    const base = def('mid-dev').potencia!;
    const effects: Effect[] = [
      { tipo: 'buff_ataque', valor: 3, turnosRestantes: 1 },
      { tipo: 'debuff_ataque', valor: 1, turnosRestantes: 1 },
      { tipo: 'escudo', valor: 5, turnosRestantes: 1 },
    ];
    expect(calcularPotenciaReal(instance('mid-dev', effects))).toBe(base + 2);
  });

  it('never goes below zero', () => {
    expect(calcularPotenciaReal(instance('junior-dev', [{ tipo: 'debuff_ataque', valor: 10, turnosRestantes: 1 }]))).toBe(0);
  });

  it('treats cards without power as zero', () => {
    expect(calcularPotenciaReal(instance('hotfix', [{ tipo: 'buff_ataque', valor: 2, turnosRestantes: 1 }]))).toBe(2);
  });
});

describe('createDeck', () => {
  it('builds a default deck of DECK_SIZE cards cycling the catalog', () => {
    const deck = createDeck(undefined, { random: seq(1) });
    expect(deck).toHaveLength(DECK_SIZE);
    const counts = new Map<string, number>();
    for (const c of deck) counts.set(c.definition.id, (counts.get(c.definition.id) ?? 0) + 1);
    const values = [...counts.values()];
    expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
  });

  it('follows the composition and skips unknown cards', () => {
    const deck = createDeck([{ card_id: 'intern', quantity: 3 }, { card_id: 'ghost', quantity: 5 }, { card_id: 'hotfix', quantity: 1 }]);
    expect(deck.map((c) => c.definition.id).sort()).toEqual(['hotfix', 'intern', 'intern', 'intern']);
  });

  it('uses the default deck for an empty composition', () => {
    expect(createDeck([])).toHaveLength(DECK_SIZE);
  });

  it('creates fresh instances with full sanity and unique prefixed ids', () => {
    const deck = createDeck([{ card_id: 'senior-dev', quantity: 2 }, { card_id: 'cafe-maquina', quantity: 2 }], { idPrefix: 'p1-' });
    expect(new Set(deck.map((c) => c.instanceId)).size).toBe(deck.length);
    for (const c of deck) {
      expect(c.instanceId.startsWith('p1-')).toBe(true);
      expect(c.cordura).toBe(c.definition.corduraMax ?? 0);
      expect(c.efectosActivos).toEqual([]);
      expect(c.disponible).toBe(true);
    }
  });

  it('shuffles deterministically with the injected random source', () => {
    const ids = (d: CardInstance[]) => d.map((c) => c.instanceId);
    expect(ids(createDeck(undefined, { random: seq(7) }))).toEqual(ids(createDeck(undefined, { random: seq(7) })));
    expect(ids(createDeck(undefined, { random: seq(7) }))).not.toEqual(ids(createDeck(undefined, { random: seq(8) })));
  });

  it('keeps build order when random always returns just under 1', () => {
    const deck = createDeck([{ card_id: 'intern', quantity: 1 }, { card_id: 'hotfix', quantity: 1 }, { card_id: 'qa-lead', quantity: 1 }], { random: () => 0.999999 });
    expect(deck.map((c) => c.definition.id)).toEqual(['intern', 'hotfix', 'qa-lead']);
  });
});
