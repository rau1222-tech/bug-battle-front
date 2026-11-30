import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BackButton from '@/components/ui/BackButton';

describe('BackButton', () => {
  it('renders the terminal "cd .." label and calls onClick when pressed', () => {
    const onClick = vi.fn();
    render(<BackButton onClick={onClick} />);
    const button = screen.getByRole('button', { name: /cd \.\./ });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['cyan', undefined],
    ['purple', 'purple'],
    ['emerald', 'emerald'],
  ] as const)('uses the %s color scheme', (expected, color) => {
    render(<BackButton onClick={vi.fn()} color={color} />);
    expect(screen.getByRole('button').className).toContain(`border-${expected}-500/15`);
  });
});
