import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PickNameScreen from '@/components/auth/PickNameScreen';
import { makeTranslator } from '@/i18n';

const { t } = makeTranslator('es');

const input = () => screen.getByPlaceholderText(t('auth.namePlaceholder')) as HTMLInputElement;
const submit = () => fireEvent.click(screen.getByRole('button', { name: t('auth.confirm') }));

describe('PickNameScreen', () => {
  it('prefills the suggested name and shows the avatar', () => {
    const { container } = render(<PickNameScreen suggestedName="Ada" avatarUrl="https://x/a.png" onConfirm={vi.fn()} />);
    expect(screen.getByText(t('auth.welcome'))).toBeInTheDocument();
    expect(input().value).toBe('Ada');
    expect(input()).toHaveAttribute('maxLength', '40');
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://x/a.png');
  });

  it('renders no avatar without url and starts empty', () => {
    const { container } = render(<PickNameScreen onConfirm={vi.fn()} />);
    expect(input().value).toBe('');
    expect(container.querySelector('img')).toBeNull();
  });

  it.each(['', ' a '])('rejects too-short names (%j)', (value) => {
    const onConfirm = vi.fn();
    render(<PickNameScreen onConfirm={onConfirm} />);
    fireEvent.change(input(), { target: { value } });
    submit();
    expect(screen.getByText(t('auth.nameTooShort', { min: 2 }))).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('rejects names longer than 40 characters', () => {
    const onConfirm = vi.fn();
    render(<PickNameScreen onConfirm={onConfirm} />);
    fireEvent.change(input(), { target: { value: 'x'.repeat(41) } });
    submit();
    expect(screen.getByText(t('auth.nameTooLong', { max: 40 }))).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirms the trimmed name and shows the loading state', async () => {
    const onConfirm = vi.fn(() => new Promise<void>(() => {}));
    render(<PickNameScreen onConfirm={onConfirm} />);
    fireEvent.change(input(), { target: { value: '  Neo  ' } });
    submit();
    expect(onConfirm).toHaveBeenCalledWith('Neo');
    expect(await screen.findByRole('button', { name: '...' })).toBeDisabled();
  });

  it('shows a save error and re-enables the button when confirming fails', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('db'));
    render(<PickNameScreen onConfirm={onConfirm} />);
    fireEvent.change(input(), { target: { value: 'Neo' } });
    await act(async () => submit());
    await waitFor(() => expect(screen.getByText(t('auth.saveError'))).toBeInTheDocument());
    expect(screen.getByRole('button', { name: t('auth.confirm') })).toBeEnabled();
  });
});
