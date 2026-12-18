import type { CategoriaMensaje, Clasificacion, MensajeCliente } from '../../domain/mensaje.js';
import type { EstadoReserva } from '../../domain/reserva.js';

/** Todo lo que una regla de mensajes puede mirar para decidir. */
export interface MensajeCtx {
  mensaje: MensajeCliente;
  clasificacion: Clasificacion;
  /** null si el mensaje refiere a una reserva que no existe. */
  reserva: { reservaId: string; estado: EstadoReserva } | null;
  /** Pagos registrados para esa reserva (cruce con el punto 2). */
  pagos: { cantidad: number; totalUsd: number };
  /** Vienen de la configuración, así las reglas no dependen del entorno. */
  umbralConfianza: number;
  categoriasSensibles: readonly CategoriaMensaje[];
}
