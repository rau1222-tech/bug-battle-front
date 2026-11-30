import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import BannerEditorModal from '@/components/gacha/BannerEditorModal';
import { CARD_DEFINITIONS } from '@/constants';
import { makeTranslator } from '@/i18n';
import { toDateTimeLocal, type Banner } from '@/lib/banners';

const { t, cardName } = makeTranslator('es');

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

const [A, B, C] = CARD_DEFINITIONS;
const BANNER: Banner = {
  id: 'b1',
  titulo: 'Backend',
  fechaInicio: '2026-01-01T10:00:00.000Z',
  fechaFin: '2026-02-01T10:00:00.000Z',
  coste: 150,
  cartasPorSobre: 4,
  cards: [
    { cardId: A.id, pesoAparicion: 1 },
    { cardId: B.id, pesoAparicion: 3 },
  ],
};

const renderModal = (banner: Banner | null = null) => {
  const props = { onOpenChange: vi.fn(), onSave: vi.fn().mockResolvedValue(undefined) };
  render(<BannerEditorModal open banner={banner} cards={CARD_DEFINITIONS} {...props} />);
  return props;
};
const input = (key: string) => screen.getByLabelText(t(key)) as HTMLInputElement;
const save = () => fireEvent.submit(screen.getByRole('button', { name: t('gacha.editor.save') }).closest('form')!);
const addCard = (id: string) => {
  fireEvent.change(screen.getByLabelText(t('gacha.editor.cardToAdd')), { target: { value: id } });
  fireEvent.click(screen.getByRole('button', { name: t('gacha.editor.add') }));
};
const weight = (name: string) => screen.getByLabelText(t('gacha.editor.weightAria', { name })) as HTMLInputElement;

describe('BannerEditorModal', () => {
  it('starts a new banner with defaults and a one-week window', () => {
    renderModal();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(t('gacha.editor.newTitle'))).toBeInTheDocument();
    expect(input('gacha.editor.title').value).toBe('');
    expect(input('gacha.editor.costPerPack').value).toBe('100');
    expect(input('gacha.editor.cardsPerPack').value).toBe('3');
    const start = new Date(input('gacha.editor.startDate').value).getTime();
    const end = new Date(input('gacha.editor.endDate').value).getTime();
    expect(Math.round((end - start) / 86400000)).toBe(7);
    expect(screen.getByText(t('gacha.editor.empty'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('gacha.editor.add') })).toBeDisabled();
  });

  it('loads an existing banner with its cards and probabilities', () => {
    renderModal(BANNER);
    expect(screen.getByText(t('gacha.editor.editTitle'))).toBeInTheDocument();
    expect(input('gacha.editor.title').value).toBe('Backend');
    expect(input('gacha.editor.startDate').value).toBe(toDateTimeLocal(BANNER.fechaInicio));
    expect(input('gacha.editor.costPerPack').value).toBe('150');
    expect(input('gacha.editor.cardsPerPack').value).toBe('4');
    expect(screen.getByText(t('gacha.editor.bannerCards', { count: 2 }))).toBeInTheDocument();
    expect(weight(cardName(A)).value).toBe('1');
    expect(screen.getByText('25.0%')).toBeInTheDocument();
    expect(screen.getByText('75.0%')).toBeInTheDocument();
    // Cards already in the banner are not offered again
    const options = within(screen.getByLabelText(t('gacha.editor.cardToAdd'))).getAllByRole('option').map((o) => (o as HTMLOptionElement).value);
    expect(options).not.toContain(A.id);
    expect(options).toContain(C.id);
  });

  it('adds cards using their own weight, edits weights, recalculates and removes', () => {
    renderModal();
    addCard(A.id);
    expect(weight(cardName(A)).value).toBe(String(A.gachaPeso ?? 1));
    expect(screen.getByText('100.0%')).toBeInTheDocument();
    addCard(B.id);
    fireEvent.change(weight(cardName(A)), { target: { value: '1' } });
    fireEvent.change(weight(cardName(B)), { target: { value: '1' } });
    expect(screen.getAllByText('50.0%')).toHaveLength(2);
    fireEvent.change(weight(cardName(B)), { target: { value: '' } });
    expect(weight(cardName(B))).toHaveClass('border-red-500/60');
    fireEvent.click(screen.getByRole('button', { name: t('gacha.editor.removeAria', { name: cardName(B) }) }));
    expect(screen.queryByLabelText(t('gacha.editor.weightAria', { name: cardName(B) }))).not.toBeInTheDocument();
    expect(screen.getByText(t('gacha.editor.bannerCards', { count: 1 }))).toBeInTheDocument();
  });

  it.each([
    ['a missing title', () => undefined, 'gacha.validation.titleRequired', {}],
    ['an end before the start', () => fireEvent.change(input('gacha.editor.endDate'), { target: { value: '2000-01-01T00:00' } }), 'gacha.validation.endBeforeStart', {}],
    ['a zero cost', () => fireEvent.change(input('gacha.editor.costPerPack'), { target: { value: '0' } }), 'gacha.validation.costInvalid', {}],
    ['too many cards per pack', () => fireEvent.change(input('gacha.editor.cardsPerPack'), { target: { value: '11' } }), 'gacha.validation.cardsPerPackRange', { min: 1, max: 10 }],
    ['no cards', () => undefined, 'gacha.validation.noCards', {}],
  ])('rejects %s', (name, change, key, params) => {
    const props = renderModal();
    if (name !== 'a missing title') fireEvent.change(input('gacha.editor.title'), { target: { value: 'Nuevo' } });
    if (name !== 'no cards') addCard(A.id);
    change();
    save();
    expect(screen.getByText(t(key, params))).toBeInTheDocument();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('rejects an invalid appearance weight', () => {
    const props = renderModal(BANNER);
    fireEvent.change(weight(cardName(A)), { target: { value: '' } });
    save();
    expect(screen.getByText(t('gacha.validation.weightInvalid'))).toBeInTheDocument();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it('saves the draft and closes', async () => {
    const props = renderModal(BANNER);
    fireEvent.change(input('gacha.editor.title'), { target: { value: 'Backend v2' } });
    fireEvent.change(input('gacha.editor.costPerPack'), { target: { value: '200' } });
    save();
    await waitFor(() => expect(props.onOpenChange).toHaveBeenCalledWith(false));
    expect(props.onSave).toHaveBeenCalledWith({
      titulo: 'Backend v2',
      fechaInicio: '2026-01-01T10:00:00.000Z',
      fechaFin: '2026-02-01T10:00:00.000Z',
      coste: 200,
      cartasPorSobre: 4,
      cards: BANNER.cards,
    });
  });

  it('shows the save error (or a generic one) and keeps the dialog open', async () => {
    const props = renderModal(BANNER);
    props.onSave.mockRejectedValueOnce(new Error('Conflicto')).mockRejectedValueOnce('x');
    await act(async () => save());
    expect(await screen.findByText('Conflicto')).toBeInTheDocument();
    await act(async () => save());
    expect(await screen.findByText(t('gacha.editor.saveError'))).toBeInTheDocument();
    expect(props.onOpenChange).not.toHaveBeenCalled();
  });

  it('disables the buttons while saving and ignores closing', async () => {
    const props = renderModal(BANNER);
    props.onSave.mockReturnValue(new Promise(() => {}));
    save();
    expect(await screen.findByRole('button', { name: t('gacha.editor.saving') })).toBeDisabled();
    expect(screen.getByRole('button', { name: t('gacha.editor.cancel') })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(props.onOpenChange).not.toHaveBeenCalled();
  });

  it('cancels', () => {
    const props = renderModal();
    fireEvent.click(screen.getByRole('button', { name: t('gacha.editor.cancel') }));
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });
});
