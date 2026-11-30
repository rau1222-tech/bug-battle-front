import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ChangePasswordDialog from '@/components/auth/ChangePasswordDialog';
import DeleteAccountDialog from '@/components/auth/DeleteAccountDialog';
import EditProfileModal from '@/components/auth/EditProfileModal';
import SettingsDialog from '@/components/auth/SettingsDialog';
import type { Profile } from '@/hooks/useProfile';
import { getSettings, updateSettings } from '@/lib/settings';
import { makeTranslator } from '@/i18n';

const { t } = makeTranslator('es');

const sb = vi.hoisted(() => ({
  reauthenticate: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { reauthenticate: sb.reauthenticate, updateUser: sb.updateUser, signOut: sb.signOut },
    functions: { invoke: sb.invoke },
  },
}));

beforeEach(() => {
  Object.values(sb).forEach((fn) => fn.mockReset());
  sb.reauthenticate.mockResolvedValue({ error: null });
  sb.updateUser.mockResolvedValue({ error: null });
  sb.signOut.mockResolvedValue({ error: null });
  sb.invoke.mockResolvedValue({ error: null });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

const dialog = () => screen.getByRole('dialog');

describe('ChangePasswordDialog', () => {
  const renderDialog = (hasPassword = true) => {
    const onOpenChange = vi.fn();
    render(
      <>
        <Toaster />
        <ChangePasswordDialog open onOpenChange={onOpenChange} email="ada@x.dev" hasPassword={hasPassword} />
      </>,
    );
    return onOpenChange;
  };
  const [newPw, confirmPw] = [() => screen.getByLabelText(t('auth.newPasswordLabel')), () => screen.getByLabelText(t('auth.confirmPasswordLabel'))];
  const fillPasswords = (a: string, b: string) => {
    fireEvent.change(newPw(), { target: { value: a } });
    fireEvent.change(confirmPw(), { target: { value: b } });
  };
  const sendCode = () => fireEvent.submit(screen.getByRole('button', { name: t('auth.sendCode') }).closest('form')!);
  const codeInput = () => screen.getByLabelText(t('auth.codeLabel'), { exact: false });

  it('disables sending the code until both fields are filled', () => {
    renderDialog();
    expect(within(dialog()).getByText(t('auth.changePasswordDesc', { email: 'ada@x.dev' }))).toBeInTheDocument();
    const button = screen.getByRole('button', { name: t('auth.sendCode') });
    expect(button).toBeDisabled();
    fillPasswords('secret1', '');
    expect(button).toBeDisabled();
    fillPasswords('secret1', 'secret1');
    expect(button).toBeEnabled();
  });

  it.each([
    ['123', '123', 'auth.errors.passwordTooShort'],
    ['secret1', 'secret2', 'auth.errors.passwordsMismatch'],
  ])('validates passwords (%s / %s)', (a, b, key) => {
    renderDialog();
    fillPasswords(a, b);
    sendCode();
    expect(screen.getByText(t(key))).toBeInTheDocument();
    expect(sb.reauthenticate).not.toHaveBeenCalled();
  });

  it('shows the reauthentication error and stays on the first step', async () => {
    sb.reauthenticate.mockResolvedValue({ error: { message: 'Email rate limit exceeded' } });
    renderDialog();
    fillPasswords('secret1', 'secret1');
    sendCode();
    expect(await screen.findByText(t('auth.errors.rateLimit'))).toBeInTheDocument();
    expect(newPw()).toBeInTheDocument();
  });

  it('changes the password with the emailed code', async () => {
    const onOpenChange = renderDialog();
    fillPasswords('secret1', 'secret1');
    sendCode();
    await waitFor(() => expect(codeInput()).toBeInTheDocument());
    expect(sb.reauthenticate).toHaveBeenCalledTimes(1);
    const submit = screen.getByRole('button', { name: t('auth.updatePassword') });
    expect(submit).toBeDisabled();
    fireEvent.change(codeInput(), { target: { value: '12 34 56' } });
    expect(codeInput()).toHaveValue('123456');
    fireEvent.click(submit);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(sb.updateUser).toHaveBeenCalledWith({ password: 'secret1', nonce: '123456', data: { has_password: true } });
    expect(await screen.findByText(t('auth.passwordUpdated'))).toBeInTheDocument();
  });

  it('creates a password for OAuth users and reports invalid codes', async () => {
    sb.updateUser.mockResolvedValueOnce({ error: { message: 'Token has expired or is invalid' } }).mockResolvedValueOnce({ error: null });
    const onOpenChange = renderDialog(false);
    expect(within(dialog()).getByText(t('auth.setPassword'))).toBeInTheDocument();
    fillPasswords('secret1', 'secret1');
    sendCode();
    await waitFor(() => expect(codeInput()).toBeInTheDocument());
    fireEvent.change(codeInput(), { target: { value: '999' } });
    fireEvent.click(screen.getByRole('button', { name: t('auth.createPassword') }));
    expect(await screen.findByText(t('auth.errors.invalidCode'))).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: t('auth.createPassword') }));
    expect(await screen.findByText(t('auth.passwordCreated'))).toBeInTheDocument();
  });

  it('can resend the code and go back to the first step', async () => {
    renderDialog();
    fillPasswords('secret1', 'secret1');
    sendCode();
    await waitFor(() => expect(codeInput()).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: t('auth.resendCode') }));
    await waitFor(() => expect(sb.reauthenticate).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: t('auth.back') }));
    expect(newPw()).toHaveValue('secret1');
  });

  it('cancels from the first step', () => {
    const onOpenChange = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: t('auth.cancel') }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('DeleteAccountDialog', () => {
  const renderDialog = () => {
    const onOpenChange = vi.fn();
    render(<DeleteAccountDialog open onOpenChange={onOpenChange} userId="u1" displayName="Ada" />);
    return onOpenChange;
  };
  const confirmInput = () => screen.getByLabelText(t('auth.deleteAccountConfirmLabel', { name: 'Ada' }));
  const deleteButton = () => screen.getByRole('button', { name: t('auth.deleteForever') });

  it('only enables deletion when the exact name is typed', () => {
    renderDialog();
    expect(screen.getByText(t('auth.deleteAccountDesc'))).toBeInTheDocument();
    expect(deleteButton()).toBeDisabled();
    fireEvent.change(confirmInput(), { target: { value: 'ada' } });
    expect(deleteButton()).toBeDisabled();
    fireEvent.change(confirmInput(), { target: { value: ' Ada ' } });
    expect(deleteButton()).toBeEnabled();
  });

  it('deletes the account, clears the cached profile and signs out locally', async () => {
    localStorage?.setItem?.('bb_profile_u1', '{}');
    renderDialog();
    fireEvent.change(confirmInput(), { target: { value: 'Ada' } });
    fireEvent.click(deleteButton());
    expect(await screen.findByRole('button', { name: t('auth.deleting') })).toBeDisabled();
    await waitFor(() => expect(sb.signOut).toHaveBeenCalledWith({ scope: 'local' }));
    expect(sb.invoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
    expect(localStorage?.getItem?.('bb_profile_u1') ?? null).toBeNull();
  });

  it('shows an error and allows retrying when deletion fails', async () => {
    sb.invoke.mockResolvedValue({ error: new Error('500') });
    renderDialog();
    fireEvent.change(confirmInput(), { target: { value: 'Ada' } });
    fireEvent.click(deleteButton());
    expect(await screen.findByText(t('auth.deleteError'))).toBeInTheDocument();
    expect(sb.signOut).not.toHaveBeenCalled();
    expect(deleteButton()).toBeEnabled();
  });

  it('cancels', () => {
    const onOpenChange = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: t('auth.cancel') }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe('EditProfileModal', () => {
  const profile: Profile = { id: 'u1', display_name: 'Ada Lovelace', avatar_url: null, gold: 0, wins: 0, losses: 0, active_deck_id: null, admin: false };
  const renderModal = (p: Partial<Profile> = {}, email?: string) => {
    const props = { onOpenChange: vi.fn(), onSave: vi.fn().mockResolvedValue(undefined), onDeleteAccount: vi.fn() };
    render(<EditProfileModal open profile={{ ...profile, ...p }} email={email} {...props} />);
    return props;
  };
  const nameInput = () => screen.getByLabelText(t('auth.usernameLabel'));
  const urlInput = () => screen.getByLabelText(t('auth.avatarUrlLabel'), { exact: false });
  const save = () => fireEvent.submit(screen.getByRole('button', { name: t('auth.save') }).closest('form')!);

  it('prefills the profile and shows initials or the email', () => {
    renderModal({}, 'ada@x.dev');
    expect(nameInput()).toHaveValue('Ada Lovelace');
    expect(urlInput()).toHaveValue('');
    expect(within(dialog()).getByText('AL')).toBeInTheDocument();
    expect(within(dialog()).getByText('ada@x.dev')).toBeInTheDocument();
  });

  it('falls back to the description without email', () => {
    renderModal();
    expect(within(dialog()).getByText(t('auth.editDescription'))).toBeInTheDocument();
  });

  it('closes without saving when nothing changed', () => {
    const props = renderModal();
    save();
    expect(props.onSave).not.toHaveBeenCalled();
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('validates the display name', () => {
    const props = renderModal();
    fireEvent.change(nameInput(), { target: { value: 'A' } });
    save();
    expect(screen.getByText(t('auth.nameTooShort', { min: 2 }))).toBeInTheDocument();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('validates the avatar url inline and on save', () => {
    const props = renderModal();
    fireEvent.change(urlInput(), { target: { value: 'ftp://x/a.png' } });
    expect(screen.getByText(t('auth.avatarUrlProtocol'))).toBeInTheDocument();
    fireEvent.change(urlInput(), { target: { value: 'not a url' } });
    expect(screen.getByText(t('auth.avatarUrlInvalid'))).toBeInTheDocument();
    save();
    expect(screen.getAllByText(t('auth.avatarUrlInvalid'))).toHaveLength(2);
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('previews a valid avatar and blocks saving if it fails to load', () => {
    const props = renderModal();
    fireEvent.change(urlInput(), { target: { value: 'https://img.dev/a.png' } });
    const img = screen.getByAltText(t('auth.avatarPreviewAlt'));
    expect(img).toHaveAttribute('src', 'https://img.dev/a.png');
    fireEvent.error(img);
    expect(screen.queryByAltText(t('auth.avatarPreviewAlt'))).not.toBeInTheDocument();
    expect(screen.getByText(t('auth.imageLoadError'))).toBeInTheDocument();
    save();
    expect(props.onSave).not.toHaveBeenCalled();
    expect(screen.getAllByText(t('auth.imageLoadError'))).toHaveLength(2);
  });

  it('saves only the changed fields (trimmed) and closes', async () => {
    const props = renderModal({ avatar_url: 'https://img.dev/old.png' });
    fireEvent.change(nameInput(), { target: { value: '  Grace  ' } });
    fireEvent.change(urlInput(), { target: { value: '' } });
    save();
    await waitFor(() => expect(props.onOpenChange).toHaveBeenCalledWith(false));
    expect(props.onSave).toHaveBeenCalledWith({ display_name: 'Grace', avatar_url: null });
  });

  it('shows a save error and keeps the dialog open', async () => {
    const props = renderModal();
    props.onSave.mockRejectedValue(new Error('db'));
    fireEvent.change(nameInput(), { target: { value: 'Grace' } });
    await act(async () => save());
    expect(await screen.findByText(t('auth.saveError'))).toBeInTheDocument();
    expect(props.onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: t('auth.save') })).toBeEnabled();
  });

  it('hands off to account deletion', () => {
    const props = renderModal();
    fireEvent.click(screen.getByRole('button', { name: t('auth.deleteAccount') }));
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
    expect(props.onDeleteAccount).toHaveBeenCalledTimes(1);
  });
});

describe('SettingsDialog', () => {
  beforeEach(() => updateSettings({ theme: 'cyan', soundEnabled: true, volume: 0.8, reduceMotion: false }));

  it('changes the theme', () => {
    render(<SettingsDialog open onOpenChange={vi.fn()} />);
    const group = screen.getByRole('radiogroup', { name: t('settings.theme') });
    expect(within(group).getByRole('radio', { name: t('settings.theme.cyan') })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(group).getByRole('radio', { name: t('settings.theme.rose') }));
    expect(getSettings().theme).toBe('rose');
    expect(document.documentElement.dataset.theme).toBe('rose');
    expect(within(group).getByRole('radio', { name: t('settings.theme.rose') })).toHaveAttribute('aria-checked', 'true');
  });

  it('toggles sound (disabling the volume) and reduced motion', () => {
    render(<SettingsDialog open onOpenChange={vi.fn()} />);
    expect(screen.getByText('80')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: t('settings.soundEffects') }));
    expect(getSettings().soundEnabled).toBe(false);
    expect(screen.getByRole('slider')).toHaveAttribute('data-disabled');
    fireEvent.click(screen.getByRole('switch', { name: t('settings.reduceMotion') }));
    expect(getSettings().reduceMotion).toBe(true);
    expect(document.documentElement.dataset.reduceMotion).toBe('true');
  });

  it('hides the appearance section in game scope and the intro button without callback', () => {
    render(<SettingsDialog open onOpenChange={vi.fn()} scope="game" />);
    expect(screen.queryByText(t('settings.appearance'))).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    expect(screen.queryByText(t('settings.guide'))).not.toBeInTheDocument();
    expect(screen.getByText(t('settings.sound'))).toBeInTheDocument();
  });

  it('shows the replay intro button when a callback is given', () => {
    const onReplayIntro = vi.fn();
    render(<SettingsDialog open onOpenChange={vi.fn()} onReplayIntro={onReplayIntro} />);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t('settings.replayIntro')) }));
    expect(onReplayIntro).toHaveBeenCalledTimes(1);
  });

  it('closes via the dialog close button', () => {
    const onOpenChange = vi.fn();
    render(<SettingsDialog open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
