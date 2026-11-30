import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProfileMenu from '@/components/auth/ProfileMenu';
import { getSettings, updateSettings } from '@/lib/settings';
import { makeTranslator } from '@/i18n';

const { t } = makeTranslator('es');

const ctx = vi.hoisted(() => ({
  value: {} as {
    user: { id: string; email?: string; identities?: { provider: string }[]; user_metadata?: Record<string, unknown> };
    profile: { id: string; display_name: string; avatar_url: string | null; gold: number; wins: number; losses: number; active_deck_id: null; admin: boolean };
    signOut: ReturnType<typeof vi.fn>;
    updateProfile: ReturnType<typeof vi.fn>;
  },
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: {}, functions: {} } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuthContext: () => ctx.value }));

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  ctx.value = {
    user: { id: 'u1', email: 'ada@x.dev', identities: [{ provider: 'email' }], user_metadata: {} },
    profile: { id: 'u1', display_name: 'Ada Lovelace', avatar_url: null, gold: 0, wins: 3, losses: 1, active_deck_id: null, admin: false },
    signOut: vi.fn(async () => undefined),
    updateProfile: vi.fn(),
  };
  updateSettings({ soundEnabled: true, theme: 'cyan', volume: 0.8, reduceMotion: false });
});

const trigger = () => screen.getByRole('button', { name: t('auth.openMenu') });
const openMenu = async () => {
  fireEvent.keyDown(trigger(), { key: 'Enter' });
  return screen.findByRole('menu');
};
const item = (name: string | RegExp) => screen.getByRole('menuitem', { name });

describe('ProfileMenu', () => {
  it('shows the player name and initials on the trigger', () => {
    render(<ProfileMenu />);
    expect(trigger()).toHaveTextContent('AL');
    expect(trigger()).toHaveTextContent('Ada Lovelace');
  });

  it('opens with email, stats and menu options', async () => {
    render(<ProfileMenu />);
    const menu = await openMenu();
    expect(within(menu).getByText('ada@x.dev')).toBeInTheDocument();
    expect(within(menu).getByText('75%')).toBeInTheDocument();
    expect(within(menu).getByText(t('auth.statsWins')).previousSibling).toHaveTextContent('3');
    expect(within(menu).getByText(t('auth.statsLosses')).previousSibling).toHaveTextContent('1');
    expect(item(new RegExp(t('auth.myData')))).toBeInTheDocument();
    expect(item(new RegExp(t('auth.changePassword')))).toBeInTheDocument();
    expect(item(new RegExp(t('settings.title')))).toBeInTheDocument();
    expect(item(new RegExp(t('auth.signOut')))).toBeInTheDocument();
  });

  it('shows a dash win rate with no games, and "create password" for OAuth users', async () => {
    ctx.value.profile.wins = 0;
    ctx.value.profile.losses = 0;
    ctx.value.user.identities = [{ provider: 'google' }];
    render(<ProfileMenu />);
    const menu = await openMenu();
    expect(within(menu).getByText('—')).toBeInTheDocument();
    expect(item(new RegExp(t('auth.setPassword')))).toBeInTheDocument();
  });

  it('treats the has_password metadata flag as having a password', async () => {
    ctx.value.user.identities = [{ provider: 'google' }];
    ctx.value.user.user_metadata = { has_password: true };
    render(<ProfileMenu />);
    await openMenu();
    expect(item(new RegExp(t('auth.changePassword')))).toBeInTheDocument();
  });

  it('hides the password option for users without email', async () => {
    ctx.value.user.email = undefined;
    render(<ProfileMenu />);
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: new RegExp(t('auth.changePassword')) })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: new RegExp(t('auth.setPassword')) })).not.toBeInTheDocument();
  });

  it('toggles the sound setting without closing the menu', async () => {
    render(<ProfileMenu />);
    await openMenu();
    fireEvent.click(item(new RegExp(t('settings.soundEffects'))));
    expect(getSettings().soundEnabled).toBe(false);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.click(item(new RegExp(t('settings.soundEffects'))));
    expect(getSettings().soundEnabled).toBe(true);
  });

  it('opens the profile editor with the current data', async () => {
    render(<ProfileMenu />);
    await openMenu();
    fireEvent.click(item(new RegExp(t('auth.myData'))));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(t('auth.editTitle'))).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue('Ada Lovelace')).toBeInTheDocument();
    expect(within(dialog).getByText('ada@x.dev')).toBeInTheDocument();
  });

  it('opens settings and replays the intro, closing the dialog', async () => {
    const onReplayIntro = vi.fn();
    render(<ProfileMenu onReplayIntro={onReplayIntro} />);
    await openMenu();
    fireEvent.click(item(new RegExp(t('settings.title'))));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(t('settings.replayIntro')) }));
    expect(onReplayIntro).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('opens the password dialog', async () => {
    render(<ProfileMenu />);
    await openMenu();
    fireEvent.click(item(new RegExp(t('auth.changePassword'))));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(t('auth.changePasswordDesc', { email: 'ada@x.dev' }))).toBeInTheDocument();
  });

  it('asks for confirmation before signing out', async () => {
    render(<ProfileMenu />);
    await openMenu();
    fireEvent.click(item(new RegExp(t('auth.signOut'))));
    const alert = await screen.findByRole('alertdialog');
    expect(within(alert).getByText(t('auth.signOutConfirmTitle'))).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole('button', { name: t('auth.cancel') }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(ctx.value.signOut).not.toHaveBeenCalled();

    await openMenu();
    fireEvent.click(item(new RegExp(t('auth.signOut'))));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: t('auth.signOut') }));
    expect(ctx.value.signOut).toHaveBeenCalledTimes(1);
  });

  it('goes from the profile editor to the delete account dialog', async () => {
    render(<ProfileMenu />);
    await openMenu();
    fireEvent.click(item(new RegExp(t('auth.myData'))));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: t('auth.deleteAccount') }));
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent(t('auth.deleteAccountDesc')));
    expect(screen.getByText(t('auth.deleteAccountConfirmLabel', { name: 'Ada Lovelace' }))).toBeInTheDocument();
  });
});
