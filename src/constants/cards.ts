import type { Effect } from './effects';
import defaultCardImage from '@/assets/cards/default-card.png';
import cafeMaquinaImage from '@/assets/cards/cafe-maquina.svg';
import consumibleImage from '@/assets/cards/consumible.svg';
import qaImage from '@/assets/cards/qa.svg';
import arquitectoImage from '@/assets/cards/arquitecto.svg';
import midDevAudio from '@/assets/audio/mid-dev.mp3';

/** Tipos de carta: los programadores atacan al Bug, los QA a cartas rivales y los consumibles se usan desde la mano. */
export type CardType = 'programador' | 'qa' | 'consumible';

/** Definición de una carta (sus datos fijos, no su estado en partida). */
export interface CardTemplate {
  id: string;
  nombre: string;
  tipo: CardType;
  /** Daño del ataque básico (no en consumibles). */
  potencia?: number;
  /** Energía para jugar la carta. */
  coste: number;
  /** Energía para atacar (no en consumibles). */
  ataqueCoste?: number;
  /** Vida de la carta en mesa (no en consumibles). */
  corduraMax?: number;
  descripcion: string;
  image?: string;
  audio?: string;
  /** Peso de aparición en el gacha; define la rareza. */
  gachaPeso?: number;
  /** Cada tupla: [id_habilidad, potencia, coste, duracion] */
  habilidades: [number, number, number, number][];
}

/** Imagen que se muestra si la carta no tiene una propia. */
export const DEFAULT_CARD_IMAGE = defaultCardImage;

/** Ilustraciones incluidas en el proyecto; se guardan en la carta como ruta, no en la base de datos. */
export const CARD_PLACEHOLDER_IMAGES = {
  cafeMaquina: cafeMaquinaImage,
  consumible: consumibleImage,
  qa: qaImage,
  arquitecto: arquitectoImage,
} as const;
export type CardPlaceholderId = keyof typeof CARD_PLACEHOLDER_IMAGES;

/** Devuelve la imagen de la carta, o la imagen por defecto si no tiene. */
export function resolveCardImage(image?: string): string {
  if (!image || image.trim().length === 0) return DEFAULT_CARD_IMAGE;
  return image;
}

/** Cartas oficiales incluidas en el código; se usan si no se puede leer el catálogo de la base de datos. */
export const CARD_DEFINITIONS: CardTemplate[] = [
  {
    id: 'junior-dev',
    nombre: 'Junior Dev',
    tipo: 'programador',
    potencia: 1,
    coste: 1,
    ataqueCoste: 1,
    corduraMax: 2,
    descripcion: 'Resuelve bugs simples con entusiasmo.',
    habilidades: [],
  },
  {
    id: 'mid-dev',
    nombre: 'Mid Dev',
    tipo: 'programador',
    potencia: 2,
    coste: 2,
    ataqueCoste: 1,
    corduraMax: 3,
    descripcion: 'Experiencia sólida en debugging.',
    audio: midDevAudio,
    habilidades: [],
  },
  {
    id: 'senior-dev',
    nombre: 'Senior Dev',
    tipo: 'programador',
    potencia: 3,
    coste: 3,
    ataqueCoste: 1,
    corduraMax: 4,
    descripcion: 'Veterano cazador de bugs.',
    audio: midDevAudio,
    habilidades: [[3, 2, 1, 2]],
  },
  {
    id: 'fullstack',
    nombre: 'Fullstack',
    tipo: 'programador',
    potencia: 2,
    coste: 2,
    ataqueCoste: 1,
    corduraMax: 3,
    descripcion: 'Ataca bugs en frontend y backend.',
    audio: midDevAudio,
    habilidades: [[3, 2, 1, 1]],
  },
  {
    id: 'devops',
    nombre: 'DevOps',
    tipo: 'programador',
    potencia: 1,
    coste: 1,
    ataqueCoste: 1,
    corduraMax: 2,
    descripcion: 'Automatiza la destrucción de bugs.',
    audio: midDevAudio,
    habilidades: [[5, 3, 2, 0]],
  },
  {
    id: 'intern',
    nombre: 'Intern',
    tipo: 'programador',
    potencia: 1,
    coste: 0,
    ataqueCoste: 1,
    corduraMax: 1,
    descripcion: 'Novato con ganas de aprender.',
    habilidades: [],
  },
  {
    id: 'architect',
    nombre: 'Architect',
    tipo: 'programador',
    potencia: 2,
    coste: 3,
    ataqueCoste: 1,
    corduraMax: 5,
    descripcion: 'Diseña la solución desde la raíz.',
    image: CARD_PLACEHOLDER_IMAGES.arquitecto,
    audio: midDevAudio,
    habilidades: [[3, 3, 1, 1]],
  },
  {
    id: 'qa-tester',
    nombre: 'QA Tester',
    tipo: 'qa',
    potencia: 1,
    coste: 1,
    ataqueCoste: 1,
    corduraMax: 2,
    descripcion: 'Devuelve una carta rival a su mano.',
    image: CARD_PLACEHOLDER_IMAGES.qa,
    audio: midDevAudio,
    habilidades: [[4, 0, 2, 0]],
  },
  {
    id: 'qa-lead',
    nombre: 'QA Lead',
    tipo: 'qa',
    potencia: 2,
    coste: 2,
    ataqueCoste: 1,
    corduraMax: 3,
    descripcion: 'Limpia la mesa del rival con autoridad.',
    image: CARD_PLACEHOLDER_IMAGES.qa,
    audio: midDevAudio,
    habilidades: [[4, 0, 2, 0]],
  },
  {
    id: 'cafe-maquina',
    nombre: 'Café de Máquina',
    tipo: 'consumible',
    coste: 1,
    descripcion: 'Restaura 3 de cordura a un aliado.',
    image: CARD_PLACEHOLDER_IMAGES.cafeMaquina,
    habilidades: [[6, 3, 1, 0]],
  },
  {
    id: 'pr-aprobado',
    nombre: 'PR Aprobado',
    tipo: 'consumible',
    coste: 1,
    descripcion: '+1 potencia a un aliado por 1 turno.',
    image: CARD_PLACEHOLDER_IMAGES.consumible,
    habilidades: [[7, 1, 1, 1]],
  },
  {
    id: 'hotfix',
    nombre: 'Hotfix de Emergencia',
    tipo: 'consumible',
    coste: 3,
    descripcion: '2 de daño directo al Bug.',
    image: CARD_PLACEHOLDER_IMAGES.consumible,
    habilidades: [[8, 2, 3, 0]],
  },
];

/** Vida (complejidad) del Bug en cada ronda. */
export const BUG_MAX_COMPLEXITY = 10;
/** Cartas que debe tener un mazo. */
export const DECK_SIZE = 20;
/** Copias máximas de una misma carta en un mazo. */
export const MAX_COPIES = 2;
/** Cartas que se roban al empezar la partida. */
export const INITIAL_DRAW = 4;
/** Cartas máximas en mesa por jugador. */
export const TABLE_MAX = 4;
/** Cartas máximas en la mano; con la mano llena no se roba. */
export const MAX_HAND_SIZE = 6;
/** Energía máxima acumulada. */
export const MAX_ENERGY_CAP = 10;
/** Energía que se recibe cada turno. */
export const ENERGY_PER_TURN = 3;
/** Energía extra el turno siguiente si se ha dañado al Bug. */
export const ENERGY_BONUS_HIT = 1;
/** Tiempo que hay que mantener pulsada una carta para ver su detalle (ms). */
export const CARD_INSPECT_HOLD_MS = 450;

/** Una carta concreta durante la partida. */
export interface CardInstance {
  /** Id único de esta copia en la partida. */
  instanceId: string;
  definition: CardTemplate;
  /** Vida actual. */
  cordura: number;
  /** Mejoras o penalizaciones activas. */
  efectosActivos: Effect[];
  /** Si puede actuar este turno. */
  disponible: boolean;
}

/** Potencia de la carta teniendo en cuenta sus mejoras y penalizaciones (nunca menor que 0). */
export function calcularPotenciaReal(instance: CardInstance): number {
  const base = instance.definition.potencia ?? 0;
  const delta = instance.efectosActivos.reduce((acc, effect) => {
    if (effect.tipo === 'buff_ataque') return acc + effect.valor;
    if (effect.tipo === 'debuff_ataque') return acc - effect.valor;
    return acc;
  }, 0);
  return Math.max(0, base + delta);
}

/** Una carta del mazo y cuántas copias lleva. */
export interface DeckComposition {
  card_id: string;
  quantity: number;
}

const defMap = new Map<string, CardTemplate>(CARD_DEFINITIONS.map((c) => [c.id, c]));

export interface CreateDeckOptions {
  random?: () => number;
  idPrefix?: string;
}

/**
 * Prepara las cartas de un mazo para jugar (una entrada por cada copia).
 * Sin composición, reparte las cartas oficiales hasta llegar a 20.
 */
export function createDeck(composition?: DeckComposition[], options: CreateDeckOptions = {}): CardInstance[] {
  const random = options.random ?? Math.random;
  const prefix = options.idPrefix ?? '';
  const deck: CardInstance[] = [];
  let counter = 0;

  if (composition && composition.length > 0) {
    for (const entry of composition) {
      const def = defMap.get(entry.card_id);
      if (!def) continue;
      for (let i = 0; i < entry.quantity; i++) {
        deck.push({ instanceId: `${prefix}${def.id}-${counter++}`, definition: def, cordura: def.corduraMax ?? 0, efectosActivos: [], disponible: true });
      }
    }
  } else {
    while (deck.length < DECK_SIZE) {
      for (const def of CARD_DEFINITIONS) {
        if (deck.length >= DECK_SIZE) break;
        deck.push({ instanceId: `${prefix}${def.id}-${counter++}`, definition: def, cordura: def.corduraMax ?? 0, efectosActivos: [], disponible: true });
      }
    }
  }

  // Shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
