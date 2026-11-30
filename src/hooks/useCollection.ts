import { useCallback, useEffect, useState } from 'react';
import type { CardTemplate } from '@/constants';
import { supabase } from '@/integrations/supabase/client';
import { t } from '@/i18n';

/** Cartas del jugador: id de carta → copias que tiene. */
export type Collection = Record<string, number>;

/** Máximo de copias de una misma carta; la base de datos aplica el mismo límite. */
export const MAX_COPIES_PER_CARD = 2;

/** Una carta obtenida en un sobre. Si ya tenías el máximo de copias, el servidor la cambia por oro. */
export interface PackPull {
  cardId: string;
  /** true si la carta era repetida y se cambió por oro. */
  repetida: boolean;
  /** Oro recibido por la carta repetida (0 si no lo era). */
  oro: number;
}

export type Rarity = 'comun' | 'raro' | 'epico' | 'legendario';

/**
 * Peso de aparición en el gacha que se guarda al crear una carta según su rareza (cuanto menor, más rara).
 * Debe coincidir con los umbrales de `getRarity` y con la base de datos.
 */
export const RARITY_GACHA_WEIGHT: Record<Rarity, number> = {
  comun: 60,
  raro: 30,
  epico: 10,
  legendario: 5,
};

/** Calcula la rareza de una carta a partir de su peso de gacha (o de su potencia si no lo tiene). */
export function getRarity(def: CardTemplate): Rarity {
  if (def.gachaPeso !== undefined) {
    if (def.gachaPeso <= 5) return 'legendario';
    if (def.gachaPeso <= 10) return 'epico';
    if (def.gachaPeso <= 30) return 'raro';
    return 'comun';
  }
  const potencia = def.potencia ?? 0;
  if (potencia >= 3) return 'epico';
  if (potencia >= 2) return 'raro';
  return 'comun';
}

/** Colores de texto y borde de cada rareza. */
export const RARITY_COLORS: Record<Rarity, string> = {
  comun: 'text-stone-300 border-stone-500/40',
  raro: 'text-blue-300 border-blue-500/50',
  epico: 'text-purple-300 border-purple-500/50',
  legendario: 'text-yellow-300 border-yellow-400/60',
};

const RARITIES: Rarity[] = ['comun', 'raro', 'epico', 'legendario'];

/** Nombre de cada rareza en el idioma actual. */
export const RARITY_LABELS = Object.defineProperties(
  {} as Record<Rarity, string>,
  Object.fromEntries(
    RARITIES.map((r) => [r, { enumerable: true, get: () => t(`common.rarity.${r}`) }]),
  ),
) as Readonly<Record<Rarity, string>>;

/** Brillo de cada rareza al mostrar la carta. */
export const RARITY_GLOW: Record<Rarity, string> = {
  comun: '',
  raro: 'shadow-blue-500/30',
  epico: 'shadow-purple-500/40',
  legendario: 'shadow-yellow-400/50',
};

/**
 * Lee las cartas que tiene el jugador (solo lectura).
 * @param userId Id del jugador.
 * @returns Cartas del jugador y copias de cada una.
 */
export async function fetchCollection(userId: string): Promise<Collection> {
  const { data, error } = await supabase.from('player_collection').select('card_id, quantity').eq('player_id', userId);
  if (error) throw new Error(error.message);
  const collection: Collection = {};
  for (const row of data ?? []) {
    if (row.quantity > 0) collection[row.card_id] = row.quantity;
  }
  return collection;
}

/* ── Hook ── */
/**
 * Colección y oro del jugador, y apertura de sobres.
 * @param userId Id del jugador; sin él la colección está vacía.
 */
export function useCollection(userId: string | null | undefined) {
  const [collection, setCollection] = useState<Collection>({});
  const [coins, setCoins] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    if (!userId) {
      setCollection({});
      setCoins(0);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    (async () => {
      try {
        const [{ data: playerData, error: playerErr }, nextCollection] = await Promise.all([
          supabase.from('players').select('gold').eq('id', userId).single(),
          fetchCollection(userId),
        ]);

        if (playerErr) throw new Error(playerErr.message);

        if (!cancelled) {
          setCollection(nextCollection);
          setCoins(playerData?.gold ?? 0);
        }
      } catch (err) {
        console.error('Failed to load collection:', err);
        if (!cancelled) setError(err instanceof Error ? err.message : t('decks.collectionLoadError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey]);

  const refresh = useCallback(() => setReloadKey((k) => k + 1), []);

  /**
   * Abre un sobre de un banner. El servidor comprueba que el banner está activo, cobra el oro, sortea
   * las cartas y las añade a la colección. Las cartas de las que ya tienes el máximo se cambian por oro.
   * @param bannerId Id del banner.
   * @returns Cartas obtenidas, indicando las repetidas y el oro recibido por ellas.
   */
  const buyPack = useCallback(async (bannerId: string): Promise<PackPull[]> => {
    const { data, error: rpcErr } = await supabase.rpc('open_banner_pack', { p_banner_id: bannerId });
    if (rpcErr) throw new Error(rpcErr.message);
    const result = data as {
      gold: number;
      results?: { card_id: string; repetida: boolean; oro: number }[];
      cards?: string[];
    };
    // Older versions of open_banner_pack only return `cards` (no duplicate conversion): every card was added.
    const pulls: PackPull[] = result.results
      ? result.results.map((r) => ({ cardId: r.card_id, repetida: r.repetida, oro: r.oro }))
      : (result.cards ?? []).map((cardId) => ({ cardId, repetida: false, oro: 0 }));
    setCoins(result.gold);
    setCollection((prev) => {
      const next = { ...prev };
      for (const p of pulls) {
        if (!p.repetida) next[p.cardId] = (next[p.cardId] ?? 0) + 1;
      }
      return next;
    });
    return pulls;
  }, []);

  return { collection, coins, loading, error, refresh, buyPack };
}
