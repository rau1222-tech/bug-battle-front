import { useState } from 'react';
import type { CardType, SkillActionType } from '@/constants';
import { supabase } from '@/integrations/supabase/client';
import { RARITY_GACHA_WEIGHT, type Rarity } from '@/hooks/useCollection';
import { t } from '@/i18n';

const CARD_IMAGES_BUCKET = 'card-images';

export interface SkillConfigInput {
  skillId: number | null;
  accionTipo: SkillActionType;
  potencia: number;
  coste: number;
  duracion: number;
}

export interface CreateCardInput {
  nombre: string;
  tipo: CardType;
  rareza: Rarity;
  potencia?: number;
  coste: number;
  ataqueCoste?: number;
  corduraMax?: number;
  descripcion: string;
  imageUrl?: string;
  imageFile?: File | null;
  habilidades: SkillConfigInput[];
  /** Exact gacha weight to keep when editing a card whose rarity didn't change. */
  gachaPeso?: number;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function normalizeSkill(skill: SkillConfigInput) {
  const base = {
    potencia: Math.max(0, Math.floor(skill.potencia)),
    coste: Math.max(0, Math.floor(skill.coste)),
    duracion: Math.max(0, Math.floor(skill.duracion)),
  };

  if (skill.accionTipo === 'APLICAR_ESTADO') return base;
  if (skill.accionTipo === 'DANIO_DIRECTO') return { ...base, duracion: 0 };
  if (skill.accionTipo === 'CURAR_CORDURA') return { ...base, duracion: 0 };
  if (skill.accionTipo === 'DEVOLVER_MANO') return { ...base, potencia: 0, duracion: 0 };
  return base;
}

function validate(input: CreateCardInput) {
  if (!input.nombre.trim()) throw new Error(t('cards.error.nameRequired'));
  if (input.coste < 0) throw new Error(t('cards.error.costNegative'));

  if (input.tipo !== 'consumible') {
    if ((input.potencia ?? 0) < 0) throw new Error(t('cards.error.powerNegative'));
    if ((input.corduraMax ?? 0) <= 0) throw new Error(t('cards.error.maxSanityPositive'));
  }

  if (input.habilidades.some((s) => s.skillId === null)) throw new Error(t('cards.error.invalidSkill'));
}

async function uploadImage(file: File, name: string) {
  const extension = file.name.split('.').pop() || 'png';
  const path = `${name}.${extension}`;
  const { error } = await supabase.storage.from(CARD_IMAGES_BUCKET).upload(path, file, { upsert: true });
  if (error) throw new Error(error.message);
  return { path, url: supabase.storage.from(CARD_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl };
}

function cardFields(input: CreateCardInput, imageUrl: string | null) {
  return {
    nombre: input.nombre.trim(),
    tipo: input.tipo,
    potencia: input.tipo === 'consumible' ? null : (input.potencia ?? 0),
    coste: Math.max(0, Math.floor(input.coste)),
    ataque_coste: input.tipo === 'consumible' ? null : (input.ataqueCoste ?? 0),
    cordura_max: input.tipo === 'consumible' ? null : (input.corduraMax ?? 0),
    descripcion: input.descripcion.trim(),
    image_url: imageUrl,
    gacha_peso: input.gachaPeso ?? RARITY_GACHA_WEIGHT[input.rareza],
  };
}

function skillRows(cardId: string, habilidades: SkillConfigInput[]) {
  return habilidades.map((skill, index) => ({
    card_id: cardId,
    skill_id: skill.skillId as number,
    ...normalizeSkill(skill),
    orden: index,
  }));
}

export function useCardCreate() {
  const [saving, setSaving] = useState(false);

  const createCard = async (input: CreateCardInput) => {
    validate(input);
    setSaving(true);
    const cardId = `${slugify(input.nombre.trim()) || 'card'}-${Date.now().toString(36)}`;
    let uploadedPath: string | null = null;

    try {
      let imageUrl = input.imageUrl?.trim() || null;
      if (input.imageFile) {
        const uploaded = await uploadImage(input.imageFile, cardId);
        uploadedPath = uploaded.path;
        imageUrl = uploaded.url;
      }

      const { error: cardError } = await supabase.from('cards').insert({ id: cardId, ...cardFields(input, imageUrl) });
      if (cardError) throw new Error(cardError.message);

      if (input.habilidades.length > 0) {
        const { error: skillsError } = await supabase.from('card_skills').insert(skillRows(cardId, input.habilidades));
        if (skillsError) {
          await supabase.from('cards').delete().eq('id', cardId);
          throw new Error(skillsError.message);
        }
      }

      return cardId;
    } catch (error) {
      if (uploadedPath) await supabase.storage.from(CARD_IMAGES_BUCKET).remove([uploadedPath]);
      throw error;
    } finally {
      setSaving(false);
    }
  };

  /** Updates an existing card in place (its id is kept, so decks and collections still point to it). */
  const updateCard = async (cardId: string, input: CreateCardInput) => {
    validate(input);
    setSaving(true);
    let uploadedPath: string | null = null;

    try {
      const [{ data: oldCard, error: oldCardError }, { data: oldSkills, error: oldSkillsError }] = await Promise.all([
        supabase.from('cards').select('nombre, tipo, potencia, coste, ataque_coste, cordura_max, descripcion, image_url, gacha_peso').eq('id', cardId).single(),
        supabase.from('card_skills').select('card_id, skill_id, potencia, coste, duracion, orden').eq('card_id', cardId),
      ]);
      if (oldCardError) throw new Error(oldCardError.message);
      if (oldSkillsError) throw new Error(oldSkillsError.message);

      let imageUrl = input.imageUrl?.trim() || null;
      if (input.imageFile) {
        // New file name on every upload so browsers don't keep showing the cached old image
        const uploaded = await uploadImage(input.imageFile, `${cardId}-${Date.now().toString(36)}`);
        uploadedPath = uploaded.path;
        imageUrl = uploaded.url;
      }

      const { error: cardError } = await supabase.from('cards').update(cardFields(input, imageUrl)).eq('id', cardId);
      if (cardError) throw new Error(cardError.message);

      const { error: deleteError } = await supabase.from('card_skills').delete().eq('card_id', cardId);
      const { error: skillsError } = deleteError || input.habilidades.length === 0
        ? { error: deleteError }
        : await supabase.from('card_skills').insert(skillRows(cardId, input.habilidades));

      if (skillsError) {
        // No transactions from the client: put the previous card and skills back
        await supabase.from('cards').update(oldCard).eq('id', cardId);
        if (!deleteError && oldSkills && oldSkills.length > 0) await supabase.from('card_skills').insert(oldSkills);
        throw new Error(skillsError.message);
      }

      return cardId;
    } catch (error) {
      if (uploadedPath) await supabase.storage.from(CARD_IMAGES_BUCKET).remove([uploadedPath]);
      throw error;
    } finally {
      setSaving(false);
    }
  };

  return { createCard, updateCard, saving };
}
