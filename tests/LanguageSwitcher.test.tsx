import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { getLanguage, setLanguage } from '@/i18n';

afterEach(() => act(() => setLanguage('es')));

describe('LanguageSwitcher', () => {
  it('renders one radio per language and marks the current one as checked', () => {
    render(<LanguageSwitcher />);
    expect(screen.getByRole('radiogroup', { name: 'Idioma' })).toBeInTheDocument();
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.textContent?.replace(/[^a-z]/g, ''))).toEqual(['es', 'en', 'fr']);
    expect(screen.getByTitle('Español')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTitle('English')).toHaveAttribute('aria-checked', 'false');
  });

  it('switches the app language app-wide', () => {
    render(<LanguageSwitcher />);
    fireEvent.click(screen.getByTitle('English'));
    expect(getLanguage()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByTitle('English')).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radiogroup', { name: 'Language' })).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Français'));
    expect(getLanguage()).toBe('fr');
    expect(screen.getByTitle('Français')).toHaveAttribute('aria-checked', 'true');
  });

  it('applies a custom className to the group', () => {
    render(<LanguageSwitcher className="custom-pos" />);
    expect(screen.getByRole('radiogroup')).toHaveClass('custom-pos');
  });
});
