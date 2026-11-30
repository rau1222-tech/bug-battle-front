import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BugInspector from '@/components/game/BugInspector';
import CardInspector from '@/components/game/CardInspector';
import { CARD_DEFINITIONS } from '@/constants';
import { BUG_RULES } from '@/game/onlineEngine';
import { makeTranslator } from '@/i18n';

const { t } = makeTranslator('es');
const BUG = BUG_RULES[0];

const renderBug = (props: Partial<React.ComponentProps<typeof BugInspector>> = {}) => {
  const onClose = vi.fn();
  const view = render(<BugInspector bugId={BUG.id} complexity={7} maxComplexity={10} power={2} onClose={onClose} {...props} />);
  return { ...view, onClose };
};

describe('BugInspector', () => {
  it('describes the Bug with its name, tag, complexity and counterattack', () => {
    renderBug();
    const d = within(screen.getByRole('dialog', { name: BUG.nombre }));
    expect(d.getByRole('heading', { name: BUG.nombre })).toBeInTheDocument();
    expect(d.getByText(t('game.inspect.bugTag'))).toBeInTheDocument();
    expect(d.getByText(t('game.inspect.bugDesc'))).toBeInTheDocument();
    expect(d.getByText(t('game.inspect.complexity'))).toBeInTheDocument();
    expect(d.getByText('7/10')).toBeInTheDocument();
    expect(d.getByText(t('game.inspect.skills'))).toBeInTheDocument();
    expect(d.getByText(t('game.inspect.counterDesc', { value: 2 }))).toBeInTheDocument();
    expect(d.getByText(t('game.inspect.counterChip', { value: 2 }))).toBeInTheDocument();
    expect(d.getByText(t('game.inspect.counterTarget'))).toBeInTheDocument();
    expect(d.queryByText(t('game.inspect.noCounter'))).not.toBeInTheDocument();
    expect(d.getByText(t('game.inspect.close'))).toBeInTheDocument();
  });

  it('says the Bug does not counterattack when its power is 0', () => {
    renderBug({ power: 0 });
    expect(screen.getByText(t('game.inspect.noCounter'))).toBeInTheDocument();
    expect(screen.queryByText(t('game.inspect.counterTarget'))).not.toBeInTheDocument();
  });

  it('falls back to "Bug" for unknown ids and only tints known Bugs', () => {
    const { container, unmount } = renderBug({ bugId: 'mystery' });
    expect(screen.getByRole('dialog', { name: 'Bug' })).toBeInTheDocument();
    expect(container.ownerDocument.querySelector('video')).not.toHaveClass('hue-rotate-180');
    unmount();
    renderBug({ bugId: 'heisenbug' });
    const video = document.querySelector('video')!;
    expect(video).toHaveClass('hue-rotate-180');
    expect(video).toHaveAttribute('src', '/assets/Bug.webm');
    expect(video).toHaveAttribute('disablePictureInPicture');
  });

  it('closes with Escape and with a click after the open guard', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000);
    const { onClose } = renderBug();
    now.mockReturnValue(1_050);
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    now.mockReturnValue(5_000);
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });
});

describe('CardInspector outside a match', () => {
  it('shows no ally/rival tag when no side is given', () => {
    const definition = CARD_DEFINITIONS.find((c) => c.id === 'senior-dev')!;
    render(
      <CardInspector
        card={{ instanceId: 'x', definition, cordura: definition.corduraMax ?? 0, efectosActivos: [], disponible: true }}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText(t('game.inspect.ally'))).not.toBeInTheDocument();
    expect(screen.queryByText(t('game.inspect.enemy'))).not.toBeInTheDocument();
  });
});
