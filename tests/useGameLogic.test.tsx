import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CARD_DEFINITIONS, DECK_SIZE, type DeckComposition } from '@/constants';
import { mulberry32 } from '@/game/onlineEngine';
import { useGameLogic } from '@/hooks/useGameLogic';

type Game = ReturnType<typeof useGameLogic>;

const COMPOSITION: DeckComposition[] = ['senior-dev', 'architect', 'mid-dev', 'fullstack', 'devops', 'junior-dev', 'intern', 'pr-aprobado', 'hotfix', 'qa-tester'].map(
  (card_id) => ({ card_id, quantity: 2 }),
);

const step = () =>
  act(() => {
    vi.advanceTimersByTime(900);
  });

/** Lets the bot play until it is the player's turn (or the round ends). */
function playBot(get: () => Game) {
  for (let i = 0; i < 60 && get().turn === 'bot' && get().gamePhase === 'playing'; i++) step();
}

beforeEach(() => {
  vi.useFakeTimers();
  // Deterministic seed and bot deck
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(1234));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useGameLogic', () => {
  it('starts a match with a default 20-card deck when the player has none', () => {
    const { result } = renderHook(() => useGameLogic(undefined, CARD_DEFINITIONS, 'Ana'));
    const g = result.current;
    expect(g.gamePhase).toBe('playing');
    expect(g.roundNumber).toBe(1);
    expect(g.playerHand).toHaveLength(4);
    expect(g.playerHand.length + g.playerDeckCount).toBe(DECK_SIZE);
    expect(g.botHandCount).toBe(4);
    expect(g.actionKey).toBe(0);
    expect(g.busy).toBe(false);
    expect(g.turnDeadline).toBeNull();
  });

  it('deals only cards from the player composition', () => {
    const { result } = renderHook(() => useGameLogic(COMPOSITION, CARD_DEFINITIONS, 'Ana'));
    const ids = new Set(COMPOSITION.map((c) => c.card_id));
    expect(result.current.playerHand.every((c) => ids.has(c.definition.id))).toBe(true);
    expect(result.current.playerHand.length + result.current.playerDeckCount).toBe(DECK_SIZE);
  });

  it('lets the bot play its turn step by step, then hands it back to the player', () => {
    const { result } = renderHook(() => useGameLogic(COMPOSITION, CARD_DEFINITIONS, 'Ana'));
    if (result.current.turn === 'player') {
      act(() => result.current.skipTurn());
    }
    expect(result.current.turn).toBe('bot');
    const key = result.current.actionKey;

    act(() => {
      vi.advanceTimersByTime(899);
    });
    expect(result.current.actionKey).toBe(key);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.actionKey).toBe(key + 1);
    expect(result.current.lastAction?.side).toBe('bot');

    playBot(() => result.current);
    expect(result.current.turn === 'player' || result.current.gamePhase !== 'playing').toBe(true);
  });

  it('shows rule errors without applying the action', () => {
    const { result } = renderHook(() => useGameLogic(COMPOSITION, CARD_DEFINITIONS, 'Ana'));
    playBot(() => result.current);
    expect(result.current.turn).toBe('player');
    const key = result.current.actionKey;
    const handSize = result.current.playerHand.length;

    act(() => result.current.playCardToTable('does-not-exist', 0));
    expect(result.current.message).toMatch(/^⚠️ /);
    expect(result.current.actionKey).toBe(key);
    expect(result.current.playerHand).toHaveLength(handSize);
    const firstKey = result.current.messageKey;

    // The same error again still produces a new message key
    act(() => result.current.playCardToTable('does-not-exist', 0));
    expect(result.current.messageKey).not.toBe(firstKey);
  });

  it('rejects player actions during the bot turn', () => {
    const { result } = renderHook(() => useGameLogic(COMPOSITION, CARD_DEFINITIONS, 'Ana'));
    if (result.current.turn === 'player') act(() => result.current.skipTurn());
    const key = result.current.actionKey;
    act(() => result.current.skipTurn());
    expect(result.current.message).toContain('No es tu turno');
    expect(result.current.actionKey).toBe(key);
  });

  it('applies a valid player action and clears the previous error', () => {
    const { result } = renderHook(() => useGameLogic(COMPOSITION, CARD_DEFINITIONS, 'Ana'));
    playBot(() => result.current);
    act(() => result.current.playCardToTable('does-not-exist', 0));
    expect(result.current.message).toMatch(/^⚠️/);
    const key = result.current.actionKey;
    act(() => result.current.skipTurn());
    expect(result.current.actionKey).toBe(key + 1);
    expect(result.current.message).not.toMatch(/^⚠️/);
    expect(result.current.turn).toBe('bot');
  });

  it('restarts with a fresh match', () => {
    const { result } = renderHook(() => useGameLogic(COMPOSITION, CARD_DEFINITIONS, 'Ana'));
    playBot(() => result.current);
    act(() => result.current.skipTurn());
    const key = result.current.actionKey;
    act(() => result.current.restartGame());
    expect(result.current.actionKey).toBe(key + 1);
    expect(result.current.roundNumber).toBe(1);
    expect(result.current.playerScore).toBe(0);
    expect(result.current.botScore).toBe(0);
    expect(result.current.playerHand).toHaveLength(4);
    expect(result.current.lastAction).toBeNull();
  });

  it('stops the bot when unmounted', () => {
    const { result, unmount } = renderHook(() => useGameLogic(COMPOSITION, CARD_DEFINITIONS, 'Ana'));
    if (result.current.turn === 'player') act(() => result.current.skipTurn());
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
