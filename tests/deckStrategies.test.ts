import { describe, expect, it } from 'vitest';
import { STRATEGIES } from '@/game/deckGenerator/contract';
import { STRATEGY_PROFILES, type CardKind } from '@/game/deckGenerator/strategies';

const KINDS: CardKind[] = ['programador', 'qa', 'consumible'];
const profiles = Object.entries(STRATEGY_PROFILES);

describe('STRATEGY_PROFILES', () => {
  it('defines exactly one profile per strategy in the contract', () => {
    expect(Object.keys(STRATEGY_PROFILES).sort()).toEqual([...STRATEGIES].sort());
  });

  it.each(profiles)('%s: type share ranges are valid and can build a full deck', (_, p) => {
    for (const kind of KINDS) {
      const [min, max] = p.typeShare[kind];
      expect(min).toBeGreaterThanOrEqual(0);
      expect(max).toBeLessThanOrEqual(1);
      expect(min).toBeLessThanOrEqual(max);
    }
    const mins = KINDS.reduce((s, k) => s + p.typeShare[k][0], 0);
    const maxs = KINDS.reduce((s, k) => s + p.typeShare[k][1], 0);
    expect(mins).toBeLessThanOrEqual(1);
    expect(maxs).toBeGreaterThanOrEqual(1);
  });

  it.each(profiles)('%s: the cost curve is a distribution', (_, p) => {
    expect(p.curve.every((v) => v >= 0)).toBe(true);
    expect(p.curve.reduce((s, v) => s + v, 0)).toBeCloseTo(1);
  });

  it.each(profiles)('%s: the minimum damage share is reachable with damage-capable types', (_, p) => {
    expect(p.minDamageShare).toBeGreaterThan(0);
    expect(p.minDamageShare).toBeLessThanOrEqual(p.typeShare.programador[1] + p.typeShare.consumible[1]);
  });

  it.each(profiles)('%s: weights, penalties and jitter are sane', (_, p) => {
    for (const w of Object.values(p.weights)) expect(w).toBeGreaterThanOrEqual(0);
    for (const v of Object.values(p.penalty)) expect(v).toBeGreaterThan(0);
    expect(p.jitter).toBeGreaterThanOrEqual(0);
    expect(p.jitter).toBeLessThan(0.5);
    expect(p.guidance.trim().length).toBeGreaterThan(0);
  });

  it('keeps each strategy recognisable', () => {
    const { aggressive, balanced, defensive } = STRATEGY_PROFILES;
    expect(aggressive.weights.attack).toBeGreaterThan(balanced.weights.attack);
    expect(balanced.weights.attack).toBeGreaterThan(defensive.weights.attack);
    expect(defensive.weights.control).toBeGreaterThan(balanced.weights.control);
    expect(balanced.weights.control).toBeGreaterThan(aggressive.weights.control);
    expect(aggressive.minDamageShare).toBeGreaterThan(defensive.minDamageShare);
    expect(defensive.typeShare.qa[0]).toBeGreaterThan(aggressive.typeShare.qa[1]);
    // Aggressive decks lean on cheap cards, defensive ones tolerate a heavier curve
    expect(aggressive.curve[0]).toBeGreaterThan(defensive.curve[0]);
  });
});
