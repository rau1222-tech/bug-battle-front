import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AuthScreen from '@/components/auth/AuthScreen';
import { makeTranslator } from '@/i18n';

const { t } = makeTranslator('es');

const ok = () => vi.fn(async () => ({ error: null as string | null }));

function setup() {
  const props = { onSignInEmail: ok(), onSignUpEmail: ok(), onSignInGoogle: ok() };
  render(<AuthScreen {...props} />);
  return props;
}
const email = () => screen.getByPlaceholderText(t('auth.emailPlaceholder'));
const password = () => screen.getByPlaceholderText(t('auth.passwordPlaceholder'));
const fill = (e: string, p: string) => {
  fireEvent.change(email(), { target: { value: e } });
  fireEvent.change(password(), { target: { value: p } });
};
const submit = (label = t('auth.submitLogin')) => fireEvent.click(screen.getByRole('button', { name: label }));
const register = () => fireEvent.click(screen.getByRole('button', { name: t('auth.tabRegister') }));

describe('AuthScreen', () => {
  it('shows branding, tabs, google and login form', () => {
    setup();
    expect(screen.getByRole('heading', { name: 'BUG HUNTERS' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('auth.tabLogin') })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('auth.googleContinue') })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(t('auth.confirmPasswordPlaceholder'))).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Idioma' })).toBeInTheDocument();
  });

  it.each([
    ['', '', 'auth.errors.fillAllFields'],
    // Passes the browser's type="email" check but not the app's stricter one
    ['a@b', 'secret1', 'auth.errors.invalidEmail'],
    ['a@b.co', '123', 'auth.errors.passwordTooShort'],
  ])('validates login input (%s / %s)', (e, p, key) => {
    const props = setup();
    fill(e, p);
    submit();
    expect(screen.getByText(t(key))).toBeInTheDocument();
    expect(props.onSignInEmail).not.toHaveBeenCalled();
  });

  it('signs in with email and password', async () => {
    const props = setup();
    fill('a@b.co', 'secret1');
    submit();
    await waitFor(() => expect(props.onSignInEmail).toHaveBeenCalledWith('a@b.co', 'secret1'));
    expect(props.onSignUpEmail).not.toHaveBeenCalled();
  });

  it('translates a sign-in error and disables the buttons while loading', async () => {
    let resolve!: (v: { error: string | null }) => void;
    const props = setup();
    props.onSignInEmail.mockImplementation(() => new Promise((r) => (resolve = r)));
    fill('a@b.co', 'secret1');
    submit();
    expect(await screen.findByRole('button', { name: '...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: t('auth.googleContinue') })).toBeDisabled();
    await act(async () => resolve({ error: 'Invalid login credentials' }));
    expect(screen.getByText(t('auth.errors.invalidCredentials'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('auth.submitLogin') })).toBeEnabled();
  });

  it('requires matching passwords when registering', () => {
    const props = setup();
    register();
    expect(screen.getByRole('button', { name: t('auth.googleRegister') })).toBeInTheDocument();
    fill('a@b.co', 'secret1');
    fireEvent.change(screen.getByPlaceholderText(t('auth.confirmPasswordPlaceholder')), { target: { value: 'other1' } });
    submit(t('auth.submitRegister'));
    expect(screen.getByText(t('auth.errors.passwordsMismatch'))).toBeInTheDocument();
    expect(props.onSignUpEmail).not.toHaveBeenCalled();
  });

  it('registers and shows the confirmation message', async () => {
    const props = setup();
    register();
    fill('a@b.co', 'secret1');
    fireEvent.change(screen.getByPlaceholderText(t('auth.confirmPasswordPlaceholder')), { target: { value: 'secret1' } });
    submit(t('auth.submitRegister'));
    expect(await screen.findByText(t('auth.accountCreated'))).toBeInTheDocument();
    expect(props.onSignUpEmail).toHaveBeenCalledWith('a@b.co', 'secret1');
  });

  it('shows translated sign-up errors and clears messages when switching tabs', async () => {
    const props = setup();
    props.onSignUpEmail.mockResolvedValue({ error: 'User already registered' });
    register();
    fill('a@b.co', 'secret1');
    fireEvent.change(screen.getByPlaceholderText(t('auth.confirmPasswordPlaceholder')), { target: { value: 'secret1' } });
    submit(t('auth.submitRegister'));
    expect(await screen.findByText(t('auth.errors.userExists'))).toBeInTheDocument();
    expect(screen.queryByText(t('auth.accountCreated'))).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('auth.tabLogin') }));
    expect(screen.queryByText(t('auth.errors.userExists'))).not.toBeInTheDocument();
  });

  it('signs in with Google and shows its error', async () => {
    const props = setup();
    props.onSignInGoogle.mockResolvedValue({ error: 'boom' });
    fireEvent.click(screen.getByRole('button', { name: t('auth.googleContinue') }));
    expect(await screen.findByText(t('auth.errors.generic'))).toBeInTheDocument();
    expect(props.onSignInGoogle).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: t('auth.googleContinue') })).toBeEnabled();
  });
});
