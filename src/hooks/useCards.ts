import { useCallback, useEffect, useState } from 'react';
import { CARD_DEFINITIONS, SKILLS, type CardTemplate, type CardType, type Skill } from '@/constants';
import { supabase } from '@/integrations/supabase/client';

/** Cartas locales: se usan para completar imagen y audio cuando la base de datos no los tiene. */
const BUILTIN = new Map(CARD_DEFINITIONS.map((c) => [c.id, c]));

/**
 * Carga el catálogo de cartas y habilidades desde la base de datos (solo lectura).
 * Mientras carga, o si falla, usa las cartas locales de `constants`.
 * Devuelve las cartas, las habilidades, el peso de gacha de cada carta y `reload` para volver a cargar.
 */
export function useCards() {
  const [cards, setCards] = useState<CardTemplate[]>(CARD_DEFINITIONS);
  const [skills, setSkills] = useState<Record<number, Skill>>(SKILLS);
  const [gachaWeightById, setGachaWeightById] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const [
          { data: cardRows, error: cardsErr },
          { data: skillRows, error: skillsErr },
          { data: skillDefs, error: skillDefsErr },
        ] = await Promise.all([
          supabase
            .from('cards')
            .select('id, nombre, tipo, potencia, coste, ataque_coste, cordura_max, descripcion, image_url, audio_url, gacha_peso')
            .order('nombre', { ascending: true }),
          supabase
            .from('card_skills')
            .select('card_id, skill_id, potencia, coste, duracion, orden')
            .order('orden', { ascending: true }),
          supabase
            .from('skills')
            .select('id, nombre, descripcion, objetivo, accion_tipo, efecto_tipo'),
        ]);

        if (cardsErr) throw new Error(cardsErr.message);
        if (skillsErr) throw new Error(skillsErr.message);
        if (skillDefsErr) throw new Error(skillDefsErr.message);

        const byCard = new Map<string, [number, number, number, number][]>();
        for (const row of skillRows ?? []) {
          const arr = byCard.get(row.card_id) ?? [];
          arr.push([row.skill_id, row.potencia, row.coste, row.duracion]);
          byCard.set(row.card_id, arr);
        }

        const nextCards: CardTemplate[] = (cardRows ?? []).map((row) => ({
          id: row.id,
          nombre: row.nombre,
          tipo: row.tipo as CardType,
          potencia: row.potencia ?? undefined,
          coste: row.coste,
          ataqueCoste: row.ataque_coste ?? undefined,
          corduraMax: row.cordura_max ?? undefined,
          descripcion: row.descripcion ?? '',
          image: row.image_url ?? BUILTIN.get(row.id)?.image,
          audio: row.audio_url ?? BUILTIN.get(row.id)?.audio,
          gachaPeso: row.gacha_peso,
          habilidades: byCard.get(row.id) ?? [],
        }));

        const nextWeights = (cardRows ?? []).reduce<Record<string, number>>((acc, row) => {
          acc[row.id] = row.gacha_peso;
          return acc;
        }, {});

        const nextSkills = (skillDefs ?? []).reduce<Record<number, Skill>>((acc, row) => {
          acc[row.id] = {
            id: row.id,
            nombre: row.nombre,
            descripcion: row.descripcion ?? '',
            objetivo: row.objetivo as Skill['objetivo'],
            accionTipo: row.accion_tipo as Skill['accionTipo'],
            efectoTipo: (row.efecto_tipo ?? undefined) as Skill['efectoTipo'],
          };
          return acc;
        }, {});

        if (!cancelled && nextCards.length > 0) {
          setCards(nextCards);
          setGachaWeightById(nextWeights);
          if (Object.keys(nextSkills).length > 0) setSkills(nextSkills);
        }
      } catch (err) {
        console.warn('Failed to load cards from DB, falling back to local constants:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [version]);

  return { cards, skills, gachaWeightById, loading, reload };
}
