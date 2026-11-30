import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import BrandHero from '@/components/layout/BrandHero';
import FeatureList from '@/components/layout/FeatureList';
import TerminalPanel from '@/components/layout/TerminalPanel';
import { makeTranslator } from '@/i18n';

const { t } = makeTranslator('es');

describe('BrandHero', () => {
  it('shows the title, optional tagline and children', () => {
    render(
      <BrandHero tagline="Mi lema" className="extra">
        <p>hijo</p>
      </BrandHero>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'BUG HUNTERS' })).toBeInTheDocument();
    expect(screen.getByText('Mi lema')).toBeInTheDocument();
    expect(screen.getByText('hijo')).toBeInTheDocument();
  });

  it('omits the tagline when not provided', () => {
    const { container } = render(<BrandHero />);
    expect(container.querySelector('p')).toBeNull();
  });
});

describe('FeatureList', () => {
  it('lists the three translated game features', () => {
    render(<FeatureList />);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent(t('auth.feature.collect'));
    expect(items[1]).toHaveTextContent(t('auth.feature.decks'));
    expect(items[2]).toHaveTextContent(t('auth.feature.battle'));
  });
});

describe('TerminalPanel', () => {
  it('renders path, actions, body and footer', () => {
    render(
      <TerminalPanel path="~/ruta" actions={<button>accion</button>} footer="pie" bodyClassName="body-x">
        <p>contenido</p>
      </TerminalPanel>,
    );
    expect(screen.getByText('~/ruta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'accion' })).toBeInTheDocument();
    expect(screen.getByText('contenido').parentElement).toHaveClass('body-x');
    expect(screen.getByText(/pie/)).toBeInTheDocument();
  });

  it('omits footer and actions when not provided and applies the accent', () => {
    const { container } = render(
      <TerminalPanel path="p" accent="purple">
        <p>c</p>
      </TerminalPanel>,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(container.querySelectorAll('.border-t')).toHaveLength(0);
    expect(container.firstElementChild).toHaveClass('border-purple-500/20');
  });
});
