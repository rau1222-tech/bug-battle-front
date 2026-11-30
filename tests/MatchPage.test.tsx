import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import type { User } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/contexts/AuthContext';
import type { Profile } from '@/hooks/useProfile';
import { makeTranslator } from '@/i18n';
import { ROUTES } from '@/routes';
import MatchPage from '@/pages/MatchPage';

const m = vi.hoisted(() => ({
  online: {} as Record<string, unknown>,
  useOnlineMatch: vi.fn(),
  leaveMatch: vi.fn(),
  deleteMatch: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useOnlineMatch', () => ({
  useOnlineMatch: m.useOnlineMatch,
  leaveMatch: m.leaveMatch,
  deleteMatch: m.deleteMatch,
}));
vi.mock('@/components/game/GameBoard', () => ({
  default: () => null,
  GameBoardView: (p: { online: boolean; playerName: string; opponentName: string; banner: React.ReactNode; onExit: () => void }) => (
    <div>
      <p>Board online={String(p.online)} {p.playerName} vs {p.opponentName}</p>
      <div data-testid="banner">{p.banner}</div>
      <button onClick={p.onExit}>board-exit</button>
    </div>
  ),
}));

const tr = makeTranslator('es');
const user = { id: 'u1', email: 'ana@test.dev', user_metadata: {} } as unknown as User;
const profile: Profile = { id: 'u1', display_name: 'Ana', avatar_url: null, gold: 0, wins: 0, losses: 0, active_deck_id: null, admin: false };
const match = (patch: Record<string, unknown> = {}) => ({
  id: 'm1', code: 'ABC234', status: 'active', host_id: 'u1', guest_id: 'u2', host_name: 'Ana', guest_name: 'Beto', winner_id: null, ...patch,
});
const playing = { gamePhase: 'playing' };

function LocationProbe() {
  return <div data-testid="location">{useLocation().pathname}</div>;
}
const location = () => screen.getByTestId('location');

function renderMatch(path = '/match/m1') {
  return render(
    <AuthContext.Provider value={{ user, profile, signOut: vi.fn(), updateProfile: vi.fn() }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={ROUTES.MATCH} element={<MatchPage />} />
          <Route path="/no-param" element={<MatchPage />} />
          <Route path={ROUTES.ONLINE} element={<p>page:online</p>} />
          <Route path={ROUTES.HOME} element={<p>page:home</p>} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

const setOnline = (patch: Record<string, unknown>) => {
  m.online = { match: null, loadError: null, game: null, opponentName: null, opponentOnline: true, ...patch };
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const writeText = vi.fn();

beforeEach(() => {
  setOnline({});
  m.useOnlineMatch.mockReset().mockImplementation(() => m.online);
  m.leaveMatch.mockReset().mockResolvedValue('m1');
  m.deleteMatch.mockReset().mockResolvedValue(undefined);
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('MatchPage', () => {
  it('redirects to the lobby without a match id', () => {
    renderMatch('/no-param');
    expect(location()).toHaveTextContent(ROUTES.ONLINE);
    expect(m.useOnlineMatch).not.toHaveBeenCalled();
  });

  it('subscribes to the match from the URL for the current user', () => {
    renderMatch('/match/xyz');
    expect(m.useOnlineMatch).toHaveBeenCalledWith('xyz', 'u1');
  });

  it('shows load errors with a way back to the lobby', () => {
    setOnline({ loadError: 'Error al cargar la partida' });
    renderMatch();
    expect(screen.getByText('⚠️ Error al cargar la partida')).toBeInTheDocument();
    click(tr.t('game.match.back'));
    expect(location()).toHaveTextContent(ROUTES.ONLINE);
  });

  it('shows the preparing screen while the match loads', () => {
    renderMatch();
    expect(screen.getByText(tr.t('game.match.preparing'))).toBeInTheDocument();
    expect(screen.getByText(tr.t('game.match.startingSoon'))).toBeInTheDocument();
  });

  it('shows the rival while the first hand is dealt', () => {
    setOnline({ match: match(), opponentName: 'Beto' });
    renderMatch();
    expect(screen.getByText(tr.t('game.match.rivalFound'))).toBeInTheDocument();
    expect(screen.getByText('Beto')).toBeInTheDocument();
  });

  it('reports matches that are gone', () => {
    setOnline({ match: match({ status: 'finished' }) });
    renderMatch();
    expect(screen.getByText(tr.t('game.match.unavailable'))).toBeInTheDocument();
    click(tr.t('game.match.back'));
    expect(location()).toHaveTextContent(ROUTES.ONLINE);
  });

  describe('waiting room', () => {
    beforeEach(() => setOnline({ match: match({ status: 'waiting', guest_id: null, guest_name: null }) }));

    it('shows the share code and copies the code and the invite link', async () => {
      renderMatch();
      expect(screen.getByText(tr.t('game.match.waiting'))).toBeInTheDocument();
      await act(async () => click('ABC234'));
      expect(writeText).toHaveBeenCalledWith('ABC234');
      expect(await screen.findByRole('button', { name: tr.t('game.match.copied') })).toBeInTheDocument();

      await act(async () => click(tr.t('game.match.copyLink')));
      expect(writeText).toHaveBeenLastCalledWith(`${window.location.origin}${ROUTES.ONLINE}?code=ABC234`);
    });

    it('keeps working when the clipboard is blocked', async () => {
      writeText.mockRejectedValue(new Error('denied'));
      renderMatch();
      click(tr.t('game.match.copyCode'));
      await waitFor(() => expect(writeText).toHaveBeenCalled());
      expect(screen.getByRole('button', { name: tr.t('game.match.copyCode') })).toBeInTheDocument();
      expect(screen.getByText('ABC234')).toBeInTheDocument();
    });

    it('cancels: leaves, deletes the match and returns to the lobby', async () => {
      renderMatch();
      click(tr.t('game.match.cancel'));
      await waitFor(() => expect(location()).toHaveTextContent(ROUTES.ONLINE));
      expect(m.leaveMatch).toHaveBeenCalledWith('m1');
      expect(m.deleteMatch).toHaveBeenCalledWith('m1');
    });

    it('still deletes and leaves the page if leaving fails', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      m.leaveMatch.mockRejectedValue(new Error('network'));
      renderMatch();
      click(tr.t('game.match.cancel'));
      await waitFor(() => expect(location()).toHaveTextContent(ROUTES.ONLINE));
      expect(m.deleteMatch).toHaveBeenCalledWith('m1');
      expect(error).toHaveBeenCalledWith('Failed to leave match:', expect.any(Error));
    });
  });

  describe('in game', () => {
    it('renders the online board against the rival', () => {
      setOnline({ match: match(), game: playing, opponentName: 'Beto' });
      renderMatch();
      expect(screen.getByText('Board online=true Ana vs Beto')).toBeInTheDocument();
      expect(screen.getByTestId('banner')).toBeEmptyDOMElement();
    });

    it('falls back to a generic rival name', () => {
      setOnline({ match: match(), game: playing, opponentName: null });
      renderMatch();
      expect(screen.getByText(`Board online=true Ana vs ${tr.t('game.rival')}`)).toBeInTheDocument();
    });

    it('warns when the rival disconnects', () => {
      setOnline({ match: match(), game: playing, opponentName: 'Beto', opponentOnline: false });
      renderMatch();
      expect(screen.getByTestId('banner')).toHaveTextContent(tr.t('game.match.opponentDisconnected', { name: 'Beto' }));
    });

    it('forfeits when exiting an ongoing match', async () => {
      setOnline({ match: match(), game: playing, opponentName: 'Beto' });
      renderMatch();
      click('board-exit');
      await waitFor(() => expect(location()).toHaveTextContent(ROUTES.ONLINE));
      expect(m.leaveMatch).toHaveBeenCalledWith('m1');
      expect(m.deleteMatch).toHaveBeenCalledWith('m1');
    });

    it('does not forfeit when exiting a finished game', async () => {
      setOnline({ match: match({ status: 'finished', winner_id: 'u1' }), game: { gamePhase: 'game-over' }, opponentName: 'Beto', opponentOnline: false });
      renderMatch();
      expect(screen.getByTestId('banner')).toBeEmptyDOMElement();
      click('board-exit');
      await waitFor(() => expect(location()).toHaveTextContent(ROUTES.ONLINE));
      expect(m.leaveMatch).not.toHaveBeenCalled();
      expect(m.deleteMatch).toHaveBeenCalledWith('m1');
    });

    it('announces a win when the rival abandons', () => {
      setOnline({ match: match({ status: 'abandoned', winner_id: 'u1' }), game: playing, opponentName: 'Beto' });
      renderMatch();
      expect(screen.getByText(tr.t('game.victory'))).toBeInTheDocument();
      expect(screen.getByText(tr.t('game.match.rivalLeft', { name: 'Beto' }))).toBeInTheDocument();
      click(tr.t('game.backToMenu'));
      expect(location()).toHaveTextContent(/^\/$/);
    });

    it('shows a closed match to the player who did not win', () => {
      setOnline({ match: match({ status: 'abandoned', winner_id: 'u2' }), game: playing, opponentName: 'Beto' });
      renderMatch();
      expect(screen.getByText(tr.t('game.match.finished'))).toBeInTheDocument();
      expect(screen.getByText(tr.t('game.match.closed'))).toBeInTheDocument();
    });
  });
});
