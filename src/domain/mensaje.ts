// Fuente única de las categorías. Agregar una categoría: sumarla acá y describirla
// en el prompt (src/ai/prompts/clasificar-mensaje.ts).
export const CATEGORIAS_MENSAJE = [
  'cambio_fecha',
  'problema_pago',
  'consulta',
  'cancelacion',
  'cambio_datos',
  'otro',
] as const;
export type CategoriaMensaje = (typeof CATEGORIAS_MENSAJE)[number];

/** Un mensaje que dejó un cliente. */
export interface MensajeCliente {
  mensajeId: string;
  reservaId: string;
  texto: string;
}

/** Lo que devuelve un clasificador (sea una IA o no). */
export interface Clasificacion {
  /** Todas las intenciones del mensaje. Más de una = el cliente pidió varias cosas. */
  categorias: CategoriaMensaje[];
  /** De 0 a 1: qué tan seguro está el clasificador. */
  confianza: number;
  /** Explicación breve, para la persona que revisa. */
  motivo: string;
  /**
   * Si no se puede actuar sin preguntarle algo al cliente (el mensaje se contradice
   * o le falta un dato imprescindible), acá va qué hay que aclarar. Si no, null.
   */
  ambiguedad: string | null;
}
