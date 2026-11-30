/** Efectos temporales: subir o bajar la potencia, o proteger la carta. */
export type EffectType = 'buff_ataque' | 'debuff_ataque' | 'escudo';

/** Efecto activo sobre una carta. */
export interface Effect {
  tipo: EffectType;
  /** Cuánto suma o resta. */
  valor: number;
  /** Turnos que le quedan. */
  turnosRestantes: number;
}
