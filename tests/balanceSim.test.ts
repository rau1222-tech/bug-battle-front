import { afterEach, describe, expect, it, vi } from 'vitest';

const originalArgv = [...process.argv];

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  process.argv.splice(0, process.argv.length, ...originalArgv);
});

describe('scripts/balance-sim.ts', () => {
  it('simulates the requested number of bot games and prints the summary tables', async () => {
    process.argv.splice(2, process.argv.length - 2, '6');
    // Without credentials the script falls back to the built-in cards (no network in tests).
    vi.stubEnv('VITE_SUPABASE_URL', '');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const table = vi.spyOn(console, 'table').mockImplementation(() => {});

    await import('../scripts/balance-sim');

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('usando las cartas locales'));
    const logs = log.mock.calls.map((c) => String(c[0]));
    const header = logs.find((l) => l.includes('partidas bot vs bot'));
    expect(header).toMatch(/== 6 partidas bot vs bot, \d+ rondas ==/);
    const rounds = Number(header!.match(/, (\d+) rondas/)![1]);
    // Every match lasts at least two rounds
    expect(rounds).toBeGreaterThanOrEqual(12);
    expect(logs.some((l) => l.includes('-- Por Bug --'))).toBe(true);
    expect(logs.some((l) => l.includes('-- Cartas'))).toBe(true);

    expect(table).toHaveBeenCalledTimes(4);
    const summary = table.mock.calls[0][0] as Record<string, string>;
    expect(Object.keys(summary)).toContain('Gana la ronda quien empieza');
    for (const key of ['Gana la ronda quien empieza', 'Ganador de R1 gana la partida', 'Rondas por límite de turnos', 'Bot prudente vs impaciente (partidas)']) {
      const value = Number(summary[key].replace('%', ''));
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }

    const byBug = table.mock.calls[1][0] as Record<string, { rondas: number }>;
    const bugRounds = Object.values(byBug).reduce((sum, b) => sum + b.rondas, 0);
    expect(bugRounds).toBe(rounds);

    const byCard = table.mock.calls[3][0] as Record<string, { rondas: number }>;
    expect(Object.keys(byCard).length).toBeGreaterThan(0);
  }, 15000);
});
