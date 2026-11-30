import { describe, expect, it } from 'vitest';
import { appearanceProbabilities } from '@/lib/bannerOdds';

describe('appearanceProbabilities', () => {
  it('splits probability proportionally to the weights, which need not add up to 100', () => {
    const p = appearanceProbabilities([
      { cardId: 'a', pesoAparicion: 1 },
      { cardId: 'b', pesoAparicion: 3 },
    ]);
    expect(p.a).toBeCloseTo(0.25);
    expect(p.b).toBeCloseTo(0.75);
  });

  it('sums to 1 when at least one weight is positive', () => {
    const p = appearanceProbabilities([
      { cardId: 'a', pesoAparicion: 7 },
      { cardId: 'b', pesoAparicion: 13 },
      { cardId: 'c', pesoAparicion: 0.5 },
    ]);
    expect(Object.values(p).reduce((s, v) => s + v, 0)).toBeCloseTo(1);
  });

  it('gives zero to non-positive weights and ignores them in the total', () => {
    const p = appearanceProbabilities([
      { cardId: 'a', pesoAparicion: 2 },
      { cardId: 'zero', pesoAparicion: 0 },
      { cardId: 'neg', pesoAparicion: -5 },
      { cardId: 'b', pesoAparicion: 2 },
    ]);
    expect(p).toEqual({ a: 0.5, zero: 0, neg: 0, b: 0.5 });
  });

  it('returns all zeros when no weight is positive, without dividing by zero', () => {
    expect(appearanceProbabilities([
      { cardId: 'a', pesoAparicion: 0 },
      { cardId: 'b', pesoAparicion: -1 },
    ])).toEqual({ a: 0, b: 0 });
  });

  it('returns an empty object for an empty banner', () => {
    expect(appearanceProbabilities([])).toEqual({});
  });

  it('gives a single positive card certainty', () => {
    expect(appearanceProbabilities([{ cardId: 'only', pesoAparicion: 42 }])).toEqual({ only: 1 });
  });
});
