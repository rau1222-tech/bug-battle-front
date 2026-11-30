import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { NavLink } from '@/components/NavLink';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <NavLink to="/decks" className="base" activeClassName="is-active" pendingClassName="is-pending">
        Mazos
      </NavLink>
      <NavLink to="/gacha" className="base" activeClassName="is-active">
        Gacha
      </NavLink>
      <Routes>
        <Route path="/decks" element={<p>decks page</p>} />
        <Route path="/gacha" element={<p>gacha page</p>} />
        <Route path="*" element={<p>home page</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('NavLink', () => {
  it('adds the active class only to the link matching the current route', () => {
    renderAt('/decks');
    const decks = screen.getByRole('link', { name: 'Mazos' });
    const gacha = screen.getByRole('link', { name: 'Gacha' });
    expect(decks).toHaveClass('base', 'is-active');
    expect(decks).not.toHaveClass('is-pending');
    expect(gacha).toHaveClass('base');
    expect(gacha).not.toHaveClass('is-active');
    expect(decks).toHaveAttribute('href', '/decks');
  });

  it('moves the active class when navigating', () => {
    renderAt('/');
    expect(screen.getByText('home page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mazos' })).not.toHaveClass('is-active');
    fireEvent.click(screen.getByRole('link', { name: 'Gacha' }));
    expect(screen.getByText('gacha page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gacha' })).toHaveClass('is-active');
    expect(screen.getByRole('link', { name: 'Mazos' })).not.toHaveClass('is-active');
  });

  it('forwards the ref to the anchor element', () => {
    const ref = createRef<HTMLAnchorElement>();
    render(
      <MemoryRouter>
        <NavLink ref={ref} to="/x">
          X
        </NavLink>
      </MemoryRouter>,
    );
    expect(ref.current).toBe(screen.getByRole('link', { name: 'X' }));
  });
});
