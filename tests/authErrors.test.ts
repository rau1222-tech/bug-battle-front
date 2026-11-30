import { afterEach, describe, expect, it } from 'vitest';
import { LANGUAGES, setLanguage, t, translate } from '@/i18n';
import { translateAuthError } from '@/constants/authErrors';

afterEach(() => setLanguage('es'));

describe('translateAuthError', () => {
  it('maps known Supabase errors to their translated message', () => {
    expect(translateAuthError('Invalid login credentials')).toBe(t('auth.errors.invalidCredentials'));
    expect(translateAuthError('User already registered')).toBe(t('auth.errors.userExists'));
    expect(translateAuthError('Email rate limit exceeded')).toBe(t('auth.errors.rateLimit'));
  });

  it('matches case-insensitively, ignoring surrounding whitespace', () => {
    expect(translateAuthError('  EMAIL NOT CONFIRMED  ')).toBe(t('auth.errors.emailNotConfirmed'));
  });

  it('matches messages that only contain a known error', () => {
    expect(translateAuthError('AuthApiError: Password should be at least 6 characters.')).toBe(t('auth.errors.passwordTooShort'));
    expect(translateAuthError('Token has expired or is invalid')).toBe(t('auth.errors.invalidCode'));
    expect(translateAuthError('Invalid nonce provided')).toBe(t('auth.errors.invalidCode'));
    expect(translateAuthError('Reauthentication required')).toBe(t('auth.errors.invalidCode'));
  });

  it('falls back to the generic message for unknown or empty errors', () => {
    expect(translateAuthError('Something exploded')).toBe(t('auth.errors.generic'));
    expect(translateAuthError('')).toBe(t('auth.errors.generic'));
  });

  it('returns the message in the current language', () => {
    setLanguage('en');
    expect(translateAuthError('Invalid login credentials')).toBe(translate('en', 'auth.errors.invalidCredentials'));
  });

  it('is idempotent on already translated messages', () => {
    const once = translateAuthError('Email not confirmed');
    expect(translateAuthError(once)).toBe(once);
    const generic = translateAuthError('???');
    expect(translateAuthError(generic)).toBe(generic);
  });

  it('re-translates a message already translated into another language', () => {
    for (const { code } of LANGUAGES) {
      const foreign = translate(code, 'auth.errors.samePassword');
      expect(translateAuthError(foreign)).toBe(t('auth.errors.samePassword'));
    }
  });
});
