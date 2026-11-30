import { useState } from 'react';
import type { CardType, SkillActionType } from '@/constants';
import { supabase } from '@/integrations/supabase/client';
import { RARITY_GACHA_WEIGHT, type Rarity } from '@/hooks/useCollection';
import { t } from '@/i18n';

/** Carpeta de Supabase Storage donde se guardan las imágenes de las cartas. */
const CARD_IMAGES_BUCKET = 'card-images';

/** Una habilidad de la carta tal como se rellena en el formulario. */
export interface SkillConfigInput {
  /** Habilidad elegida del catálogo (tabla `skills`). */
  skillId: number | null;
  /** Qué hace la habilidad; decide qué valores se guardan. */
  accionTipo: SkillActionType;
  /** Fuerza del efecto: daño, curación o mejora. */
  potencia: number;
  /** Energía que cuesta usarla. */
  coste: number;
  /** Turnos que dura el efecto (solo efectos de estado). */
  duracion: number;
}

/** Datos del formulario para crear o editar una carta. */
export interface CreateCardInput {
  /** Nombre visible; también se usa para generar el id. */
  nombre: string;
  /** programador, qa o consumible. */
  tipo: CardType;
  /** Rareza; se guarda como peso de aparición en el gacha. */
  rareza: Rarity;
  /** Daño del ataque básico (no aplica a consumibles). */
  potencia?: number;
  /** Energía para jugar la carta. */
  coste: number;
  /** Energía para atacar (no aplica a consumibles). */
  ataqueCoste?: number;
  /** Vida de la carta en mesa (no aplica a consumibles). */
  corduraMax?: number;
  /** Texto que se muestra en la carta. */
  descripcion: string;
  /** URL de una imagen ya publicada. */
  imageUrl?: string;
  /** Imagen a subir; si se indica, sustituye a `imageUrl`. */
  imageFile?: File | null;
  /** Habilidades en el orden en que se muestran. */
  habilidades: SkillConfigInput[];
  /** Al editar: peso exacto que se conserva si la rareza no ha cambiado. */
  gachaPeso?: number;
}

/** Convierte el nombre en un texto apto para id (minúsculas y guiones). */
function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Pone a 0 los valores que no usa cada tipo de habilidad (p. ej. la duración de un daño directo). */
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

/** Comprueba los datos del formulario antes de guardar; lanza un error con el motivo si algo falla. */
function validate(input: CreateCardInput) {
  if (!input.nombre.trim()) throw new Error(t('cards.error.nameRequired'));
  if (input.coste < 0) throw new Error(t('cards.error.costNegative'));

  if (input.tipo !== 'consumible') {
    if ((input.potencia ?? 0) < 0) throw new Error(t('cards.error.powerNegative'));
    if ((input.corduraMax ?? 0) <= 0) throw new Error(t('cards.error.maxSanityPositive'));
  }

  if (input.habilidades.some((s) => s.skillId === null)) throw new Error(t('cards.error.invalidSkill'));
}

/**
 * Sube la imagen de la carta a Storage.
 * @param file Imagen elegida por el usuario.
 * @param name Nombre del archivo (sin extensión).
 * @returns Ruta del archivo y su URL pública.
 */
async function uploadImage(file: File, name: string) {
  const extension = file.name.split('.').pop() || 'png';
  const path = `${name}.${extension}`;
  const { error } = await supabase.storage.from(CARD_IMAGES_BUCKET).upload(path, file, { upsert: true });
  if (error) throw new Error(error.message);
  return { path, url: supabase.storage.from(CARD_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl };
}

/** Pasa los datos del formulario a las columnas de la tabla `cards` (los consumibles no llevan estadísticas de combate). */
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

/** Pasa las habilidades del formulario a filas de la tabla `card_skills`, guardando su orden. */
function skillRows(cardId: string, habilidades: SkillConfigInput[]) {
  return habilidades.map((skill, index) => ({
    card_id: cardId,
    skill_id: skill.skillId as number,
    ...normalizeSkill(skill),
    orden: index,
  }));
}

/** Creador de cartas (solo administradores): crea y edita cartas. `saving` indica si hay un guardado en curso. */
export function useCardCreate() {
  const [saving, setSaving] = useState(false);

  /**
   * Crea una carta nueva: sube la imagen (si la hay), guarda la carta y sus habilidades.
   * Si algo falla, deshace lo que ya se había guardado.
   * @param input Datos de la carta: nombre, tipo, rareza, coste, potencia, coste de ataque y cordura
   *   (no en consumibles), descripción, imagen (URL o archivo) y habilidades.
   * @returns Id de la carta creada.
   */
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

  /**
   * Edita una carta existente. Mantiene su id, así que los mazos y colecciones siguen apuntándola.
   * Sustituye todas sus habilidades y, si algo falla, restaura la versión anterior.
   * @param cardId Id de la carta a editar.
   * @param input Datos nuevos (los mismos que en `createCard`, más `gachaPeso` para conservar el peso).
   * @returns Id de la carta.
   */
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
