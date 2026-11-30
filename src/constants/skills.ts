import type { EffectType } from './effects';

/** A quién afecta la habilidad: al Bug, a una carta rival o a una carta propia. */
export type SkillTarget = 'bug' | 'carta_enemiga' | 'carta_aliada';

/** Qué hace la habilidad: aplicar un efecto, devolver una carta a la mano, dañar o curar. */
export type SkillActionType = 'APLICAR_ESTADO' | 'DEVOLVER_MANO' | 'DANIO_DIRECTO' | 'CURAR_CORDURA';

/** Habilidad del catálogo; sus valores (potencia, coste, duración) los pone cada carta. */
export interface Skill {
  id: number;
  nombre: string;
  descripcion: string;
  objetivo: SkillTarget;
  accionTipo: SkillActionType;
  /** Efecto que aplica, solo si `accionTipo` es APLICAR_ESTADO. */
  efectoTipo?: EffectType;
}

/** Habilidades incluidas en el código, por id; se usan si no se puede leer la base de datos. */
export const SKILLS: Record<number, Skill> = {
  3: {
    id: 3,
    nombre: 'Par Programming',
    descripcion: 'Aumenta la potencia de una carta aliada este turno.',
    objetivo: 'carta_aliada',
    accionTipo: 'APLICAR_ESTADO',
    efectoTipo: 'buff_ataque',
  },
  4: {
    id: 4,
    nombre: 'QA Testing',
    descripcion: 'Devuelve una carta enemiga a la mano del rival (se descarta si su mano está llena).',
    objetivo: 'carta_enemiga',
    accionTipo: 'DEVOLVER_MANO',
  },
  5: {
    id: 5,
    nombre: 'Automatización',
    descripcion: 'Inflige daño extra al bug igual a la potencia indicada.',
    objetivo: 'bug',
    accionTipo: 'DANIO_DIRECTO',
  },
  6: {
    id: 6,
    nombre: 'Cafeína',
    descripcion: 'Restaura cordura a un aliado.',
    objetivo: 'carta_aliada',
    accionTipo: 'CURAR_CORDURA',
  },
  7: {
    id: 7,
    nombre: 'Motivación',
    descripcion: 'Aumenta la potencia de una carta aliada.',
    objetivo: 'carta_aliada',
    accionTipo: 'APLICAR_ESTADO',
    efectoTipo: 'buff_ataque',
  },
  8: {
    id: 8,
    nombre: 'Parche Rápido',
    descripcion: 'Inflige daño directo al bug.',
    objetivo: 'bug',
    accionTipo: 'DANIO_DIRECTO',
  },
};
