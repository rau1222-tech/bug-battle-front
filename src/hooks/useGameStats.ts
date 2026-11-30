import { useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

/** Estadísticas de partidas contra el bot. */
export function useGameStats(userId: string | null | undefined) {
  /**
   * Guarda el resultado de una partida contra el bot y da la recompensa de oro (con límite diario).
   * @param result 'win' si ganó el jugador, 'loss' si perdió.
   * @returns Oro ganado, o null si no hay jugador.
   */
  const recordResult = useCallback(async (result: 'win' | 'loss'): Promise<number | null> => {
    if (!userId) return null;
    const { data, error } = await supabase.rpc('record_bot_result', { p_won: result === 'win' });
    if (error) throw new Error(error.message);
    return data ?? 0;
  }, [userId]);

  return { recordResult };
}
