import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import BackButton from '@/components/ui/BackButton';
import { useCards } from '@/hooks/useCards';
import { useCardCreate, type SkillConfigInput } from '@/hooks/useCardCreate';
import { getRarity, RARITY_COLORS, RARITY_GACHA_WEIGHT, RARITY_LABELS, type Rarity } from '@/hooks/useCollection';
import { useI18n } from '@/i18n';
import { CARD_PLACEHOLDER_IMAGES, resolveCardImage, type CardTemplate, type CardType } from '@/constants';
import CardPreview from './CardPreview';
import SkillConfigurator from './SkillConfigurator';

interface Props {
  onBack: () => void;
}

const EMPTY_SKILL: SkillConfigInput = {
  skillId: null,
  accionTipo: 'DANIO_DIRECTO',
  potencia: 0,
  coste: 1,
  duracion: 0,
};

/** Empty src = default card art. */
const GALLERY = [
  { id: 'default', src: '' },
  ...Object.entries(CARD_PLACEHOLDER_IMAGES).map(([id, src]) => ({ id, src })),
];
const isGalleryImage = (image?: string) => GALLERY.some((g) => g.src === (image ?? ''));

type ImageMode = 'url' | 'gallery' | 'upload';

export default function CardCreatorScreen({ onBack }: Props) {
  const { t, cardType, cardName } = useI18n();
  const { cards, skills, reload } = useCards();
  const { createCard, updateCard, saving } = useCardCreate();

  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = editingId ? cards.find((c) => c.id === editingId) ?? null : null;
  const sortedCards = useMemo(() => [...cards].sort((a, b) => cardName(a).localeCompare(cardName(b))), [cards, cardName]);
  const [fileInputKey, setFileInputKey] = useState(0);

  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<CardType>('programador');
  const [rareza, setRareza] = useState<Rarity>('comun');
  const [descripcion, setDescripcion] = useState('');
  const [coste, setCoste] = useState(1);
  const [potencia, setPotencia] = useState(1);
  const [ataqueCoste, setAtaqueCoste] = useState(1);
  const [corduraMax, setCorduraMax] = useState(2);
  const [imageMode, setImageMode] = useState<ImageMode>('url');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [habilidades, setHabilidades] = useState<SkillConfigInput[]>([]);

  const preview = useMemo<CardTemplate>(() => ({
    id: 'preview',
    nombre,
    tipo,
    potencia: tipo === 'consumible' ? undefined : potencia,
    coste,
    ataqueCoste: tipo === 'consumible' ? undefined : ataqueCoste,
    corduraMax: tipo === 'consumible' ? undefined : corduraMax,
    descripcion,
    gachaPeso: RARITY_GACHA_WEIGHT[rareza],
    image: imageMode !== 'upload' ? imageUrl : imageFile ? URL.createObjectURL(imageFile) : editing?.image,
    habilidades: habilidades
      .filter((h) => h.skillId !== null)
      .map((h) => [h.skillId as number, h.potencia, h.coste, h.duracion]),
  }), [nombre, tipo, rareza, potencia, coste, ataqueCoste, corduraMax, descripcion, imageMode, imageUrl, imageFile, habilidades, editing?.image]);

  const updateSkill = (index: number, next: SkillConfigInput) => {
    setHabilidades((current) => current.map((item, idx) => (idx === index ? next : item)));
  };

  const removeSkill = (index: number) => {
    setHabilidades((current) => current.filter((_, idx) => idx !== index));
  };

  const resetForm = () => {
    setEditingId(null);
    setNombre('');
    setTipo('programador');
    setRareza('comun');
    setDescripcion('');
    setCoste(1);
    setPotencia(1);
    setAtaqueCoste(1);
    setCorduraMax(2);
    setImageMode('url');
    setImageUrl('');
    setImageFile(null);
    setFileInputKey((k) => k + 1);
    setHabilidades([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadCard = (card: CardTemplate) => {
    setEditingId(card.id);
    setNombre(card.nombre);
    setTipo(card.tipo);
    setRareza(getRarity(card));
    setDescripcion(card.descripcion);
    setCoste(card.coste);
    setPotencia(card.potencia ?? 1);
    setAtaqueCoste(card.ataqueCoste ?? 1);
    setCorduraMax(card.corduraMax ?? 2);
    setImageMode(card.image && isGalleryImage(card.image) ? 'gallery' : 'url');
    setImageUrl(card.image ?? '');
    setImageFile(null);
    setFileInputKey((k) => k + 1);
    setHabilidades(card.habilidades.map(([skillId, potencia, coste, duracion]) => ({
      skillId,
      accionTipo: skills[skillId]?.accionTipo ?? EMPTY_SKILL.accionTipo,
      potencia,
      coste,
      duracion,
    })));
  };

  const handleSelectCard = (id: string) => {
    const card = cards.find((c) => c.id === id);
    if (card) loadCard(card);
    else resetForm();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = {
      nombre,
      tipo,
      rareza,
      potencia: tipo === 'consumible' ? undefined : potencia,
      coste,
      ataqueCoste: tipo === 'consumible' ? undefined : ataqueCoste,
      corduraMax: tipo === 'consumible' ? undefined : corduraMax,
      descripcion,
      // Upload mode without a new file keeps the current image
      imageUrl: imageMode !== 'upload' ? imageUrl : editing?.image,
      imageFile: imageMode === 'upload' ? imageFile : null,
      habilidades,
    };
    try {
      if (editing) {
        await updateCard(editing.id, {
          ...input,
          gachaPeso: getRarity(editing) === rareza ? editing.gachaPeso : undefined,
        });
        toast.success(t('cards.updated', { name: nombre.trim() }));
      } else {
        await createCard(input);
        toast.success(t('cards.created', { name: nombre.trim() }));
        resetForm();
      }
      reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t(editing ? 'cards.updateError' : 'cards.createError'));
    }
  };

  return (
    <div className="min-h-[100dvh] w-full relative bg-[hsl(220,20%,6%)] bg-grid-pattern">
      <div className="fixed top-1/4 left-1/3 w-72 h-72 bg-cyan-500/5 rounded-full blur-[120px] pointer-events-none" />
      <div className="fixed bottom-1/4 right-1/3 w-72 h-72 bg-blue-500/5 rounded-full blur-[120px] pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-3 py-4 sm:px-6 sm:py-6">
        <div className="flex items-center justify-between mb-3 gap-2">
          <BackButton onClick={onBack} color="cyan" />
          <h1 className="font-display text-sm sm:text-lg text-cyan-100 tracking-wider text-glow-blue">
            {editing ? t('cards.editTitle') : t('cards.title')}
          </h1>
          <div className="w-20" />
        </div>

        <div className="grid lg:grid-cols-[1.3fr_0.7fr] gap-4 items-start">
          <form onSubmit={handleSubmit} className="rounded-lg border border-cyan-500/20 bg-[hsl(220,20%,8%)]/90 backdrop-blur-md p-4 space-y-4">
            <div className="flex items-end gap-2 pb-3 border-b border-cyan-500/15">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.editExisting')}</label>
                <select
                  value={editingId ?? ''}
                  onChange={(e) => handleSelectCard(e.target.value)}
                  className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100"
                >
                  <option value="">{t('cards.newCardOption')}</option>
                  {sortedCards.map((c) => (
                    <option key={c.id} value={c.id}>{cardName(c)}</option>
                  ))}
                </select>
              </div>
              {editing && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="h-10 px-3 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 text-[10px] font-display tracking-wider text-cyan-200 hover:border-cyan-500/50"
                >
                  {t('cards.newCard')}
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.name')}</label>
                <input
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100"
                  placeholder={t('cards.namePlaceholder')}
                />
              </div>

              <div>
                <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.type')}</label>
                <select
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as CardType)}
                  className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100"
                >
                  <option value="programador">{cardType('programador')}</option>
                  <option value="qa">{cardType('qa')}</option>
                  <option value="consumible">{cardType('consumible')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.rarity')}</label>
                <select
                  value={rareza}
                  onChange={(e) => setRareza(e.target.value as Rarity)}
                  className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100"
                >
                  {(Object.keys(RARITY_LABELS) as Rarity[]).map((r) => (
                    <option key={r} value={r}>{t(`common.rarity.${r}`)}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.description')}</label>
              <textarea
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                className="w-full min-h-20 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 py-2 text-sm text-cyan-100"
                placeholder={t('cards.descriptionPlaceholder')}
              />
            </div>

            <div className="grid sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.cost')}</label>
                <input
                  type="number"
                  min={0}
                  value={coste}
                  onChange={(e) => setCoste(Number(e.target.value) || 0)}
                  className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100"
                />
              </div>
              <div>
                <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.power')}</label>
                <input
                  type="number"
                  min={0}
                  disabled={tipo === 'consumible'}
                  value={tipo === 'consumible' ? 0 : potencia}
                  onChange={(e) => setPotencia(Number(e.target.value) || 0)}
                  className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100 disabled:opacity-40"
                />
              </div>
              <div>
                <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.attackCost')}</label>
                <input
                  type="number"
                  min={0}
                  disabled={tipo === 'consumible'}
                  value={tipo === 'consumible' ? 0 : ataqueCoste}
                  onChange={(e) => setAtaqueCoste(Number(e.target.value) || 0)}
                  className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100 disabled:opacity-40"
                />
              </div>
              <div>
                <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.maxSanity')}</label>
                <input
                  type="number"
                  min={0}
                  disabled={tipo === 'consumible'}
                  value={tipo === 'consumible' ? 0 : corduraMax}
                  onChange={(e) => setCorduraMax(Number(e.target.value) || 0)}
                  className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100 disabled:opacity-40"
                />
              </div>
            </div>

            <div className="rounded-md border border-cyan-500/20 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImageMode('url')}
                  className={`px-2 py-1 rounded text-[10px] font-display tracking-wider border ${imageMode === 'url' ? 'bg-cyan-500/30 border-cyan-400/40 text-cyan-100' : 'bg-[hsl(220,15%,12%)] border-cyan-800/30 text-cyan-300/70'}`}
                >
                  URL
                </button>
                <button
                  type="button"
                  onClick={() => setImageMode('gallery')}
                  className={`px-2 py-1 rounded text-[10px] font-display tracking-wider border ${imageMode === 'gallery' ? 'bg-cyan-500/30 border-cyan-400/40 text-cyan-100' : 'bg-[hsl(220,15%,12%)] border-cyan-800/30 text-cyan-300/70'}`}
                >
                  {t('cards.gallery')}
                </button>
                <button
                  type="button"
                  onClick={() => setImageMode('upload')}
                  className={`px-2 py-1 rounded text-[10px] font-display tracking-wider border ${imageMode === 'upload' ? 'bg-cyan-500/30 border-cyan-400/40 text-cyan-100' : 'bg-[hsl(220,15%,12%)] border-cyan-800/30 text-cyan-300/70'}`}
                >
                  {t('cards.upload')}
                </button>
              </div>

              {imageMode === 'gallery' ? (
                <div>
                  <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.imageGallery')}</label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {GALLERY.map(({ id, src }) => {
                      const label = t(`cards.placeholder.${id}`);
                      const selected = imageUrl === src;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setImageUrl(src)}
                          aria-pressed={selected}
                          className={`rounded overflow-hidden border-2 bg-[hsl(220,15%,12%)] text-left ${selected ? 'border-cyan-400' : 'border-transparent hover:border-cyan-700'}`}
                        >
                          <img src={resolveCardImage(src)} alt={label} className="w-full aspect-square object-cover" />
                          <span className="block px-1 py-0.5 text-[10px] font-body text-cyan-100 truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : imageMode === 'url' ? (
                <div>
                  <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.imageUrl')}</label>
                  <input
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-body text-cyan-200/80 mb-1">{t('cards.imageFile')}</label>
                  <input
                    key={fileInputKey}
                    type="file"
                    accept="image/*"
                    onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                    className="w-full h-10 rounded bg-[hsl(220,15%,12%)] border border-cyan-800/30 px-3 text-sm text-cyan-100 file:bg-cyan-600/40 file:border-0 file:mr-2 file:px-2 file:py-1 file:rounded"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-display tracking-wider text-cyan-100">{t('cards.skills')}</h2>
                <button
                  type="button"
                  onClick={() => setHabilidades((current) => [...current, { ...EMPTY_SKILL }])}
                  className="px-2.5 py-1.5 rounded bg-cyan-600/30 border border-cyan-500/30 text-[10px] font-display tracking-wider text-cyan-100 hover:bg-cyan-600/40"
                >
                  {t('cards.addSkill')}
                </button>
              </div>

              {habilidades.length === 0 ? (
                <p className="text-xs text-cyan-300/50">{t('cards.noSkills')}</p>
              ) : (
                <div className="space-y-2">
                  {habilidades.map((skill, index) => (
                    <SkillConfigurator
                      key={`skill-${index}`}
                      index={index}
                      value={skill}
                      skills={skills}
                      onChange={(next) => updateSkill(index, next)}
                      onRemove={() => removeSkill(index)}
                    />
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-11 rounded-md bg-cyan-600/70 hover:bg-cyan-500/80 text-cyan-50 font-display text-xs tracking-[0.15em] border border-cyan-400/30 disabled:opacity-40"
            >
              {editing
                ? (saving ? t('cards.saving') : t('cards.save'))
                : (saving ? t('cards.creating') : t('cards.create'))}
            </button>
          </form>

          <div className="rounded-lg border border-cyan-500/20 bg-[hsl(220,20%,8%)]/90 backdrop-blur-md p-4 lg:sticky lg:top-6">
            <h2 className="text-xs font-display tracking-wider text-cyan-100 mb-3">{t('cards.preview')}</h2>
            <CardPreview card={preview} />
            <p className={`mt-3 mx-auto w-fit px-2 py-0.5 rounded border text-[10px] font-display tracking-wider ${RARITY_COLORS[rareza]}`}>
              {t(`common.rarity.${rareza}`)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
