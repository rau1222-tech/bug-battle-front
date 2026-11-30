import { describe, expect, it } from 'vitest';
import {
  ENGINE_MESSAGES_ES,
  SKILL_RULES,
  initMatch,
  isPlayableCard,
  formatGameMessage,
  matchWinner,
  parseAction,
  potenciaReal,
  type CardRule,
  type EngineCard,
  type MessageFormatter,
} from '@/game/onlineEngine';
import { BUILTIN_CARDS } from '@/game/catalog';

const programmer: CardRule = {
  id: 'dev', nombre: 'Dev', tipo: 'programador', potencia: 2, coste: 1, ataqueCoste: 1, corduraMax: 3, descripcion: '', habilidades: [],
};
const consumable: CardRule = { id: 'pot', nombre: 'Pot', tipo: 'consumible', coste: 1, descripcion: '', habilidades: [[6, 3, 1, 0]] };

describe('isPlayableCard', () => {
  it('accepts well-formed programmers, QA and consumables', () => {
    expect(isPlayableCard(programmer)).toBe(true);
    expect(isPlayableCard({ ...programmer, tipo: 'qa', habilidades: [[4, 0, 2, 0]] })).toBe(true);
    expect(isPlayableCard(consumable)).toBe(true);
  });

  it('accepts the bounds of each numeric range', () => {
    expect(isPlayableCard({ ...programmer, coste: 0, potencia: 0, ataqueCoste: 0, corduraMax: 1 })).toBe(true);
    expect(isPlayableCard({ ...programmer, coste: 10, potencia: 20, ataqueCoste: 10, corduraMax: 50, habilidades: [[3, 20, 10, 10]] })).toBe(true);
  });

  it('rejects a missing id, unknown type or invalid cost', () => {
    expect(isPlayableCard({ ...programmer, id: '' })).toBe(false);
    expect(isPlayableCard({ ...programmer, tipo: 'jefe' as CardRule['tipo'] })).toBe(false);
    expect(isPlayableCard({ ...programmer, coste: 11 })).toBe(false);
    expect(isPlayableCard({ ...programmer, coste: -1 })).toBe(false);
    expect(isPlayableCard({ ...programmer, coste: 1.5 })).toBe(false);
  });

  it('rejects fighters with missing or out-of-range combat stats', () => {
    expect(isPlayableCard({ ...programmer, potencia: undefined })).toBe(false);
    expect(isPlayableCard({ ...programmer, potencia: 21 })).toBe(false);
    expect(isPlayableCard({ ...programmer, ataqueCoste: undefined })).toBe(false);
    expect(isPlayableCard({ ...programmer, corduraMax: 0 })).toBe(false);
    expect(isPlayableCard({ ...programmer, corduraMax: 51 })).toBe(false);
  });

  it('rejects unknown skills or out-of-range skill numbers', () => {
    expect(isPlayableCard({ ...programmer, habilidades: [[999, 1, 1, 0]] })).toBe(false);
    expect(isPlayableCard({ ...programmer, habilidades: [[3, 21, 1, 0]] })).toBe(false);
    expect(isPlayableCard({ ...programmer, habilidades: [[3, 1, 11, 0]] })).toBe(false);
    expect(isPlayableCard({ ...programmer, habilidades: [[3, 1, 1, -1]] })).toBe(false);
  });

  it('requires consumables to have a skill but not combat stats', () => {
    expect(isPlayableCard({ ...consumable, habilidades: [] })).toBe(false);
  });
});

const formatter: MessageFormatter = {
  template: (key) => ({ hello: 'Hi {name}, {card} hits {target} with {skill} ({n})' } as Record<string, string>)[key],
  cardName: (id) => `<${id}>`,
  skillName: (id) => `#${id}`,
};

describe('formatGameMessage', () => {
  it('fills params and resolves card, target and skill ids to names', () => {
    const text = formatGameMessage({ key: 'hello', params: { name: 'Ana', card: 'dev', target: 'qa', skill: 3, n: 0 } }, formatter);
    expect(text).toBe('Hi Ana, <dev> hits <qa> with #3 (0)');
  });

  it('leaves placeholders without a param untouched', () => {
    expect(formatGameMessage({ key: 'hello', params: { name: 'Ana' } }, formatter)).toBe('Hi Ana, {card} hits {target} with {skill} ({n})');
  });

  it('falls back to the key when there is no template', () => {
    expect(formatGameMessage({ key: 'unknown.key' }, formatter)).toBe('unknown.key');
  });

  it('chains follow-up messages', () => {
    const text = formatGameMessage({ key: 'a', then: { key: 'b', then: { key: 'c' } } }, formatter);
    expect(text.split(' · ')).toEqual(['a', 'b', 'c']);
  });

  it('renders Spanish engine templates', () => {
    const text = formatGameMessage({ key: 'error.needEnergySkill', params: { cost: 2, skill: 5 } }, {
      template: (key) => ENGINE_MESSAGES_ES[key],
      cardName: (id) => id,
      skillName: (id) => SKILL_RULES[id].nombre,
    });
    expect(text).toContain('2');
    expect(text).toContain(SKILL_RULES[5].nombre);
    expect(text).not.toMatch(/\{\w+\}/);
  });
});

const engineCard = (potencia: number | undefined, efectosActivos: EngineCard['efectosActivos'] = []): EngineCard => ({
  instanceId: 'x', definition: { ...programmer, potencia }, cordura: 3, efectosActivos, disponible: true,
});

describe('potenciaReal', () => {
  it('applies buffs and debuffs, ignoring shields', () => {
    expect(potenciaReal(engineCard(2, [
      { tipo: 'buff_ataque', valor: 2, turnosRestantes: 1 },
      { tipo: 'buff_ataque', valor: 1, turnosRestantes: 2 },
      { tipo: 'debuff_ataque', valor: 1, turnosRestantes: 1 },
      { tipo: 'escudo', valor: 9, turnosRestantes: 1 },
    ]))).toBe(4);
  });

  it('clamps at zero and treats missing power as zero', () => {
    expect(potenciaReal(engineCard(1, [{ tipo: 'debuff_ataque', valor: 5, turnosRestantes: 1 }]))).toBe(0);
    expect(potenciaReal(engineCard(undefined))).toBe(0);
  });
});

describe('parseAction edge cases', () => {
  it('rejects non-object or typeless input', () => {
    for (const input of [null, undefined, 0, true, [], {}]) expect(parseAction(input, 'p1')).toBeNull();
  });

  it('rejects empty, too long or non-string ids', () => {
    expect(parseAction({ type: 'ATTACK_BUG', cardId: '' }, 'p1')).toBeNull();
    expect(parseAction({ type: 'ATTACK_BUG', cardId: 'x'.repeat(65) }, 'p1')).toBeNull();
    expect(parseAction({ type: 'ATTACK_BUG', cardId: 7 }, 'p1')).toBeNull();
    expect(parseAction({ type: 'ATTACK_BUG', cardId: 'x'.repeat(64) }, 'p1')).toEqual({ type: 'ATTACK_BUG', side: 'p1', cardId: 'x'.repeat(64) });
  });

  it('only accepts small non-negative integer slots and skill indexes', () => {
    expect(parseAction({ type: 'PLACE_CARD', cardId: 'c', slot: 15 }, 'p1')).not.toBeNull();
    expect(parseAction({ type: 'PLACE_CARD', cardId: 'c', slot: 16 }, 'p1')).toBeNull();
    expect(parseAction({ type: 'PLACE_CARD', cardId: 'c', slot: 1.5 }, 'p1')).toBeNull();
    expect(parseAction({ type: 'PLACE_CARD', cardId: 'c', slot: '1' }, 'p1')).toBeNull();
    expect(parseAction({ type: 'USE_SKILL', cardId: 'c', skillIndex: NaN }, 'p1')).toBeNull();
  });

  it('requires both ids for card attacks', () => {
    expect(parseAction({ type: 'ATTACK_CARD', attackerId: 'a' }, 'p2')).toBeNull();
    expect(parseAction({ type: 'ATTACK_CARD', attackerId: 'a', targetId: 'b' }, 'p2')).toEqual({ type: 'ATTACK_CARD', side: 'p2', attackerId: 'a', targetId: 'b' });
  });

  it('treats a missing or null target as no target, but rejects invalid ones', () => {
    expect(parseAction({ type: 'USE_CONSUMABLE', cardId: 'c' }, 'p1')).toEqual({ type: 'USE_CONSUMABLE', side: 'p1', cardId: 'c', targetId: undefined });
    expect(parseAction({ type: 'USE_SKILL', cardId: 'c', skillIndex: 0, targetId: null }, 'p1')).toEqual({ type: 'USE_SKILL', side: 'p1', cardId: 'c', skillIndex: 0, targetId: undefined });
    expect(parseAction({ type: 'USE_CONSUMABLE', cardId: 'c', targetId: '' }, 'p1')).toBeNull();
  });

  it('strips unexpected fields', () => {
    expect(parseAction({ type: 'NEXT_ROUND', side: 'p2', hack: true }, 'p1')).toEqual({ type: 'NEXT_ROUND', side: 'p1' });
  });
});

describe('matchWinner', () => {
  const deck = [{ card_id: 'intern', quantity: 20 }];
  const base = initMatch(1, { p1: deck, p2: deck }, { p1: 'Ana', p2: 'Beto' }, BUILTIN_CARDS, 'p1');
  const withScores = (p1: number, p2: number, gamePhase = base.gamePhase) => ({
    ...base,
    gamePhase,
    sides: { p1: { ...base.sides.p1, score: p1 }, p2: { ...base.sides.p2, score: p2 } },
  });

  it('has no winner until the game is over', () => {
    expect(matchWinner(withScores(2, 0))).toBeNull();
    expect(matchWinner(withScores(2, 0, 'round-end'))).toBeNull();
  });

  it('returns the side with the higher score once the game is over', () => {
    expect(matchWinner(withScores(2, 1, 'game-over'))).toBe('p1');
    expect(matchWinner(withScores(0, 2, 'game-over'))).toBe('p2');
  });
});
