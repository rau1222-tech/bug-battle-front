import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Toaster } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CardCreatorScreen from '@/components/cards/CardCreatorScreen';
import CardPreview from '@/components/cards/CardPreview';
import SkillConfigurator from '@/components/cards/SkillConfigurator';
import { CARD_PLACEHOLDER_IMAGES, SKILLS, type CardTemplate } from '@/constants';
import type { SkillConfigInput } from '@/hooks/useCardCreate';
import { makeTranslator } from '@/i18n';

const { t, skillName, skillDescription, cardType } = makeTranslator('es');

const hook = vi.hoisted(() => ({ createCard: vi.fn(), updateCard: vi.fn(), saving: false }));
const cardsState = vi.hoisted(() => ({ cards: [] as unknown[], reload: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/hooks/useCards', async () => {
  const { SKILLS: skills } = await import('@/constants');
  return { useCards: () => ({ cards: cardsState.cards, skills, gachaWeightById: {}, loading: false, reload: cardsState.reload }) };
});
vi.mock('@/hooks/useCardCreate', () => ({ useCardCreate: () => hook }));

/** Form labels are not linked to their controls, so find the control next to the label. */
const field = <T extends HTMLElement = HTMLInputElement>(label: string, root: HTMLElement = document.body) =>
  within(root).getAllByText(label, { selector: 'label' })[0].parentElement!.querySelector('input, select, textarea') as unknown as T;

// Rare by weight (30 would be the default "raro" weight), with an image and one skill
const DUCK: CardTemplate = {
  id: 'duck',
  nombre: 'Rubber Duck',
  tipo: 'qa',
  potencia: 2,
  coste: 3,
  ataqueCoste: 1,
  corduraMax: 4,
  descripcion: 'Escucha',
  gachaPeso: 25,
  image: 'https://img.dev/duck.png',
  habilidades: [[3, 1, 2, 2]],
};
const ZEBRA: CardTemplate = { id: 'zebra', nombre: 'Zebra Bug', tipo: 'programador', potencia: 1, coste: 1, ataqueCoste: 1, corduraMax: 2, descripcion: '', gachaPeso: 60, habilidades: [] };

beforeEach(() => {
  hook.createCard.mockReset().mockResolvedValue('new-id');
  hook.updateCard.mockReset().mockResolvedValue('duck');
  hook.saving = false;
  cardsState.cards = [ZEBRA, DUCK];
  cardsState.reload.mockReset();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

describe('SkillConfigurator', () => {
  const base: SkillConfigInput = { skillId: null, accionTipo: 'DANIO_DIRECTO', potencia: 2, coste: 1, duracion: 3 };
  const renderSkill = (value: SkillConfigInput = base) => {
    const props = { onChange: vi.fn(), onRemove: vi.fn() };
    const { container } = render(<SkillConfigurator index={1} value={value} skills={SKILLS} {...props} />);
    return { ...props, root: container as HTMLElement };
  };

  it('lists the available skills and selects one with its action type', () => {
    const { onChange } = renderSkill();
    expect(screen.getByText(t('cards.skill.title', { n: 2 }))).toBeInTheDocument();
    const select = screen.getByRole('combobox');
    expect(within(select).getAllByRole('option')).toHaveLength(Object.keys(SKILLS).length + 1);
    fireEvent.change(select, { target: { value: '4' } });
    expect(onChange).toHaveBeenCalledWith({ ...base, skillId: 4, accionTipo: 'DEVOLVER_MANO' });
    fireEvent.change(select, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...base, skillId: null });
  });

  it('shows the description and enables only relevant inputs for the chosen skill', () => {
    const { root } = renderSkill({ ...base, skillId: 3, accionTipo: 'APLICAR_ESTADO' });
    expect(screen.getByText(skillDescription(SKILLS[3]))).toBeInTheDocument();
    expect(field(t('cards.power'), root)).toBeEnabled();
    expect(field(t('cards.skill.turns'), root)).toBeEnabled();
    expect(field(t('cards.skill.turns'), root)).toHaveValue(3);
  });

  it('disables power for "return to hand" skills and turns for non-status skills', () => {
    const { root } = renderSkill({ ...base, skillId: 4, accionTipo: 'DEVOLVER_MANO' });
    expect(field(t('cards.power'), root)).toBeDisabled();
    expect(field(t('cards.power'), root)).toHaveValue(0);
    expect(field(t('cards.skill.turns'), root)).toBeDisabled();
    expect(field(t('cards.skill.turns'), root)).toHaveValue(0);
  });

  it('reports numeric changes, treating invalid input as 0, and removal', () => {
    const { onChange, onRemove, root } = renderSkill({ ...base, skillId: 5, accionTipo: 'DANIO_DIRECTO' });
    fireEvent.change(field(t('cards.cost'), root), { target: { value: '4' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...base, skillId: 5, coste: 4 });
    fireEvent.change(field(t('cards.power'), root), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ ...base, skillId: 5, potencia: 0 });
    fireEvent.click(screen.getByRole('button', { name: t('cards.skill.remove') }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

describe('CardPreview', () => {
  const card: CardTemplate = { id: 'preview', nombre: '', tipo: 'programador', potencia: 2, coste: 1, ataqueCoste: 1, corduraMax: 2, descripcion: '', gachaPeso: 50, habilidades: [] };

  it('uses placeholders for an empty card', () => {
    render(<CardPreview card={card} />);
    expect(screen.getAllByText(t('cards.previewNewCard')).length).toBeGreaterThan(0);
    expect(screen.getByText(t('cards.descriptionPlaceholder'))).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows the name, description and skill stats (hiding zero power/duration)', () => {
    render(<CardPreview card={{ ...card, nombre: 'Rubber Duck', descripcion: 'Escucha todo', habilidades: [[3, 2, 1, 2], [4, 0, 3, 0]] }} />);
    expect(screen.getAllByText('Rubber Duck').length).toBeGreaterThan(0);
    expect(screen.getByText('Escucha todo')).toBeInTheDocument();
    const [first, second] = screen.getAllByRole('listitem');
    expect(first).toHaveTextContent(skillName(SKILLS[3]));
    expect(first).toHaveTextContent(/212$/);
    expect(second).toHaveTextContent(skillName(SKILLS[4]));
    expect(second.textContent?.endsWith('3')).toBe(true);
    expect(second.querySelectorAll('svg')).toHaveLength(1);
  });
});

describe('CardCreatorScreen', () => {
  const renderScreen = () => {
    const onBack = vi.fn();
    render(
      <>
        <Toaster />
        <CardCreatorScreen onBack={onBack} />
      </>,
    );
    return onBack;
  };
  const submit = (label = t('cards.create')) => fireEvent.click(screen.getByRole('button', { name: label }));
  const skillSelect = (n: number) => within(screen.getByText(t('cards.skill.title', { n })).closest('.rounded-md') as HTMLElement).getByRole('combobox');
  const cardSelect = () => field<HTMLSelectElement>(t('cards.editExisting'));

  it('renders the form with defaults and a live preview', () => {
    renderScreen();
    expect(screen.getByRole('heading', { name: t('cards.title') })).toBeInTheDocument();
    expect(field(t('cards.type'))).toHaveValue('programador');
    expect(field(t('cards.rarity'))).toHaveValue('comun');
    expect(screen.getByText(t('cards.noSkills'))).toBeInTheDocument();
    fireEvent.change(field(t('cards.name')), { target: { value: 'Rubber Duck' } });
    fireEvent.change(field(t('cards.description'), document.body), { target: { value: 'Escucha todo' } });
    expect(screen.getAllByText('Rubber Duck').length).toBeGreaterThan(0);
    expect(screen.getByText('Escucha todo', { selector: 'p' })).toBeInTheDocument();
  });

  it('calls onBack from the back button', () => {
    const onBack = renderScreen();
    fireEvent.click(screen.getByRole('button', { name: /cd \.\./ }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('disables combat stats for consumables', () => {
    renderScreen();
    fireEvent.change(field(t('cards.type')), { target: { value: 'consumible' } });
    for (const label of [t('cards.power'), t('cards.attackCost'), t('cards.maxSanity')]) {
      expect(field(label)).toBeDisabled();
      expect(field(label)).toHaveValue(0);
    }
    expect(within(field(t('cards.type'))).getByRole('option', { name: cardType('consumible') })).toBeInTheDocument();
  });

  it('adds, edits and removes skills', () => {
    renderScreen();
    fireEvent.click(screen.getByRole('button', { name: t('cards.addSkill') }));
    fireEvent.click(screen.getByRole('button', { name: t('cards.addSkill') }));
    expect(screen.getByText(t('cards.skill.title', { n: 1 }))).toBeInTheDocument();
    expect(screen.getByText(t('cards.skill.title', { n: 2 }))).toBeInTheDocument();
    fireEvent.change(skillSelect(1), { target: { value: '8' } });
    expect(screen.getByRole('listitem')).toHaveTextContent(skillName(SKILLS[8]));
    fireEvent.click(screen.getAllByRole('button', { name: t('cards.skill.remove') })[1]);
    expect(screen.queryByText(t('cards.skill.title', { n: 2 }))).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: t('cards.skill.remove') }));
    expect(screen.getByText(t('cards.noSkills'))).toBeInTheDocument();
  });

  it('creates a card with all the data, shows a toast and resets the form', async () => {
    renderScreen();
    fireEvent.change(field(t('cards.name')), { target: { value: '  Rubber Duck ' } });
    fireEvent.change(field(t('cards.rarity')), { target: { value: 'epico' } });
    fireEvent.change(field(t('cards.description')), { target: { value: 'Escucha' } });
    fireEvent.change(field(t('cards.cost')), { target: { value: '3' } });
    fireEvent.change(field(t('cards.power')), { target: { value: '4' } });
    fireEvent.change(field(t('cards.attackCost')), { target: { value: '2' } });
    fireEvent.change(field(t('cards.maxSanity')), { target: { value: '5' } });
    fireEvent.change(field(t('cards.imageUrl')), { target: { value: 'https://img.dev/duck.png' } });
    fireEvent.click(screen.getByRole('button', { name: t('cards.addSkill') }));
    fireEvent.change(skillSelect(1), { target: { value: '5' } });
    submit();

    expect(await screen.findByText(t('cards.created', { name: 'Rubber Duck' }))).toBeInTheDocument();
    expect(hook.createCard).toHaveBeenCalledWith({
      nombre: '  Rubber Duck ',
      tipo: 'programador',
      rareza: 'epico',
      potencia: 4,
      coste: 3,
      ataqueCoste: 2,
      corduraMax: 5,
      descripcion: 'Escucha',
      imageUrl: 'https://img.dev/duck.png',
      imageFile: null,
      habilidades: [{ skillId: 5, accionTipo: 'DANIO_DIRECTO', potencia: 0, coste: 1, duracion: 0 }],
    });
    await waitFor(() => expect(field(t('cards.name'))).toHaveValue(''));
    expect(field(t('cards.rarity'))).toHaveValue('comun');
    expect(screen.getByText(t('cards.noSkills'))).toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalled();
    expect(cardsState.reload).toHaveBeenCalledTimes(1);
  });

  it('sends consumables without combat stats and uploads a file', async () => {
    const createObjectURL = vi.fn(() => 'blob:duck');
    URL.createObjectURL = createObjectURL;
    renderScreen();
    fireEvent.change(field(t('cards.name')), { target: { value: 'Café' } });
    fireEvent.change(field(t('cards.type')), { target: { value: 'consumible' } });
    fireEvent.click(screen.getByRole('button', { name: t('cards.upload') }));
    const file = new File(['x'], 'duck.png', { type: 'image/png' });
    fireEvent.change(field(t('cards.imageFile')), { target: { files: [file] } });
    expect(createObjectURL).toHaveBeenCalledWith(file);
    submit();
    await waitFor(() => expect(hook.createCard).toHaveBeenCalled());
    expect(hook.createCard.mock.calls[0][0]).toMatchObject({ tipo: 'consumible', potencia: undefined, ataqueCoste: undefined, corduraMax: undefined, imageUrl: undefined, imageFile: file });
  });

  it('picks one of the project images from the gallery', async () => {
    renderScreen();
    fireEvent.change(field(t('cards.name')), { target: { value: 'Café' } });
    fireEvent.click(screen.getByRole('button', { name: t('cards.gallery') }));
    const coffee = screen.getByRole('button', { name: new RegExp(t('cards.placeholder.cafeMaquina')) });
    fireEvent.click(coffee);
    expect(coffee).toHaveAttribute('aria-pressed', 'true');
    submit();
    await waitFor(() => expect(hook.createCard).toHaveBeenCalled());
    expect(hook.createCard.mock.calls[0][0]).toMatchObject({ imageUrl: CARD_PLACEHOLDER_IMAGES.cafeMaquina, imageFile: null });
  });

  it('shows the error message and keeps the form when creation fails', async () => {
    hook.createCard.mockRejectedValueOnce(new Error(t('cards.error.nameRequired'))).mockRejectedValueOnce('weird');
    renderScreen();
    fireEvent.change(field(t('cards.name')), { target: { value: 'X' } });
    await act(async () => submit());
    expect(await screen.findByText(t('cards.error.nameRequired'))).toBeInTheDocument();
    expect(field(t('cards.name'))).toHaveValue('X');
    await act(async () => submit());
    expect(await screen.findByText(t('cards.createError'))).toBeInTheDocument();
  });

  it('disables the submit button while creating', () => {
    hook.saving = true;
    renderScreen();
    expect(screen.getByRole('button', { name: t('cards.creating') })).toBeDisabled();
  });

  describe('edit mode', () => {
    const editDuck = () => fireEvent.change(cardSelect(), { target: { value: 'duck' } });

    it('lists existing cards sorted by name after the "new card" option', () => {
      renderScreen();
      const options = within(cardSelect()).getAllByRole('option') as HTMLOptionElement[];
      expect(options.map((o) => o.textContent)).toEqual([t('cards.newCardOption'), 'Rubber Duck', 'Zebra Bug']);
      expect(cardSelect()).toHaveValue('');
      expect(screen.queryByRole('button', { name: t('cards.newCard') })).not.toBeInTheDocument();
    });

    it('loads the selected card into the form', () => {
      renderScreen();
      editDuck();
      expect(screen.getByRole('heading', { name: t('cards.editTitle') })).toBeInTheDocument();
      expect(field(t('cards.name'))).toHaveValue('Rubber Duck');
      expect(field(t('cards.type'))).toHaveValue('qa');
      expect(field(t('cards.rarity'))).toHaveValue('raro');
      expect(field(t('cards.description'))).toHaveValue('Escucha');
      expect(field(t('cards.cost'))).toHaveValue(3);
      expect(field(t('cards.power'))).toHaveValue(2);
      expect(field(t('cards.attackCost'))).toHaveValue(1);
      expect(field(t('cards.maxSanity'))).toHaveValue(4);
      expect(field(t('cards.imageUrl'))).toHaveValue('https://img.dev/duck.png');
      expect(skillSelect(1)).toHaveValue('3');
      expect(field(t('cards.skill.turns'), skillSelect(1).parentElement!)).toHaveValue(2);
      expect(screen.getByRole('listitem')).toHaveTextContent(skillName(SKILLS[3]));
      expect(screen.getByRole('button', { name: t('cards.save') })).toBeEnabled();
      expect(screen.queryByRole('button', { name: t('cards.create') })).not.toBeInTheDocument();
    });

    it('updates the card keeping its exact gacha weight when the rarity is unchanged', async () => {
      renderScreen();
      editDuck();
      fireEvent.change(field(t('cards.name')), { target: { value: 'Rubber Duck II ' } });
      submit(t('cards.save'));
      expect(await screen.findByText(t('cards.updated', { name: 'Rubber Duck II' }))).toBeInTheDocument();
      expect(hook.createCard).not.toHaveBeenCalled();
      expect(hook.updateCard).toHaveBeenCalledWith('duck', {
        nombre: 'Rubber Duck II ',
        tipo: 'qa',
        rareza: 'raro',
        potencia: 2,
        coste: 3,
        ataqueCoste: 1,
        corduraMax: 4,
        descripcion: 'Escucha',
        imageUrl: 'https://img.dev/duck.png',
        imageFile: null,
        habilidades: [{ skillId: 3, accionTipo: 'APLICAR_ESTADO', potencia: 1, coste: 2, duracion: 2 }],
        gachaPeso: 25,
      });
      expect(cardsState.reload).toHaveBeenCalledTimes(1);
      // The form stays on the edited card
      expect(field(t('cards.name'))).toHaveValue('Rubber Duck II ');
      expect(cardSelect()).toHaveValue('duck');
    });

    it('drops the stored weight when the rarity changes', async () => {
      renderScreen();
      editDuck();
      fireEvent.change(field(t('cards.rarity')), { target: { value: 'legendario' } });
      submit(t('cards.save'));
      await waitFor(() => expect(hook.updateCard).toHaveBeenCalled());
      expect(hook.updateCard.mock.calls[0][1]).toMatchObject({ rareza: 'legendario', gachaPeso: undefined });
    });

    it('keeps the current image when switching to upload without choosing a file', async () => {
      URL.createObjectURL = vi.fn(() => 'blob:x');
      renderScreen();
      editDuck();
      fireEvent.click(screen.getByRole('button', { name: t('cards.upload') }));
      submit(t('cards.save'));
      await waitFor(() => expect(hook.updateCard).toHaveBeenCalled());
      expect(hook.updateCard.mock.calls[0][1]).toMatchObject({ imageUrl: 'https://img.dev/duck.png', imageFile: null });
    });

    it('shows the update error (or a generic one) and does not reload', async () => {
      hook.updateCard.mockRejectedValueOnce(new Error('RLS')).mockRejectedValueOnce('weird');
      renderScreen();
      editDuck();
      await act(async () => submit(t('cards.save')));
      expect(await screen.findByText('RLS')).toBeInTheDocument();
      await act(async () => submit(t('cards.save')));
      expect(await screen.findByText(t('cards.updateError'))).toBeInTheDocument();
      expect(cardsState.reload).not.toHaveBeenCalled();
      expect(field(t('cards.name'))).toHaveValue('Rubber Duck');
    });

    it('shows the saving label while updating', () => {
      hook.saving = true;
      renderScreen();
      editDuck();
      expect(screen.getByRole('button', { name: t('cards.saving') })).toBeDisabled();
    });

    it('goes back to a blank new card with the button or the "new card" option', () => {
      renderScreen();
      editDuck();
      fireEvent.click(screen.getByRole('button', { name: t('cards.newCard') }));
      expect(screen.getByRole('heading', { name: t('cards.title') })).toBeInTheDocument();
      expect(cardSelect()).toHaveValue('');
      expect(field(t('cards.name'))).toHaveValue('');
      expect(field(t('cards.type'))).toHaveValue('programador');
      expect(screen.getByText(t('cards.noSkills'))).toBeInTheDocument();

      editDuck();
      fireEvent.change(cardSelect(), { target: { value: '' } });
      expect(field(t('cards.name'))).toHaveValue('');
      expect(screen.getByRole('button', { name: t('cards.create') })).toBeInTheDocument();
    });
  });
});
