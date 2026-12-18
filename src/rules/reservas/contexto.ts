import type { CodigoProblema } from '../../domain/problemas.js';
import type { ReservaNormalizada } from '../../domain/reserva.js';

/** Todo lo que una regla de reservas puede mirar para decidir. */
export interface ReservaCtx {
  reserva: ReservaNormalizada;
  /** Montos válidos de OTRAS reservas del mismo viaje (para sugerirle un valor a quien revisa). */
  montosDelViaje: number[];
  /** true si este ID ya apareció antes en el archivo con datos distintos. */
  repetidaConDatosDistintos: boolean;
  /**
   * Cómo está guardada hoy la reserva, o null si es nueva.
   * `estadoPlanilla` es lo que decía la planilla la última vez que se leyó;
   * `estadoSistema` es el estado real, que solo cambian los pagos.
   */
  guardada: { estadoPlanilla: string; estadoSistema: string } | null;
}

export const tiene = (ctx: ReservaCtx, problema: CodigoProblema): boolean =>
  ctx.reserva.problemas.includes(problema);

/** Pista para quien revisa. No modifica ningún dato. */
export function sugerenciaMonto(ctx: ReservaCtx): string {
  if (ctx.montosDelViaje.length === 0) return '';
  const montos = ctx.montosDelViaje.map((m) => `USD ${m}`).join(' / ');
  return ` Otras reservas de este viaje valen ${montos}.`;
}
