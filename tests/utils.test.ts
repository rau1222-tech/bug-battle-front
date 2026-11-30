import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/utils';

describe('cn', () => {
  it('joins truthy class values and drops falsy ones', () => {
    expect(cn('a', false, null, undefined, 0, '', 'b')).toBe('a b');
  });

  it('accepts conditional objects and nested arrays', () => {
    expect(cn({ active: true, hidden: false }, ['x', ['y', { z: true }]])).toBe('active x y z');
  });

  it('lets later conflicting tailwind classes win', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4');
    expect(cn('text-red-500', 'text-blue-500')).toBe('text-blue-500');
    expect(cn('px-2 py-1', 'p-3')).toBe('p-3');
  });

  it('keeps non-conflicting tailwind classes together', () => {
    expect(cn('p-2', 'm-2', 'text-sm', 'text-red-500')).toBe('p-2 m-2 text-sm text-red-500');
  });

  it('resolves conflicts coming from conditional values', () => {
    const disabled = true;
    expect(cn('bg-primary', disabled && 'bg-muted')).toBe('bg-muted');
  });

  it('returns an empty string with no classes', () => {
    expect(cn()).toBe('');
  });
});
