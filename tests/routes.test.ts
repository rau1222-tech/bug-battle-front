import { describe, expect, it } from 'vitest';
import { ROUTES, deckEditPath, matchPath } from '@/routes';

/** Builds a concrete path from a route pattern the same way react-router would. */
const fill = (pattern: string, params: Record<string, string>) => pattern.replace(/:(\w+)/g, (_, k: string) => params[k]);

describe('route builders', () => {
  it('matchPath fills the MATCH route pattern', () => {
    expect(matchPath('abc-123')).toBe('/match/abc-123');
    expect(matchPath('abc-123')).toBe(fill(ROUTES.MATCH, { matchId: 'abc-123' }));
  });

  it('deckEditPath fills the DECK_EDIT route pattern', () => {
    expect(deckEditPath('42')).toBe('/decks/edit/42');
    expect(deckEditPath('42')).toBe(fill(ROUTES.DECK_EDIT, { deckId: '42' }));
  });

  it('every route is an absolute, unique path', () => {
    const paths = Object.values(ROUTES);
    expect(new Set(paths).size).toBe(paths.length);
    for (const p of paths) expect(p.startsWith('/')).toBe(true);
  });
});
