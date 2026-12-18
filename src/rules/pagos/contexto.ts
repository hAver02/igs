import { aCentavos, type AvisoPago, type ReservaParaPago } from '../../domain/pago.js';
import type { Severidad } from '../../domain/revision.js';
import type { Regla } from '../engine.js';

/** Todo lo que una regla de pagos puede mirar para decidir. */
export interface PagoCtx {
  aviso: AvisoPago;
  /** null si el aviso refiere a una reserva que no existe. */
  reserva: ReservaParaPago | null;
  /** Suma de los pagos ya registrados para esa reserva. */
  totalPagado: number;
}

/** Qué hacer con un aviso de pago. */
export type DecisionPago =
  /** Entró plata: se registra el pago. `confirma` indica si la reserva pasa a confirmada. */
  | { accion: 'registrar'; confirma: boolean; revision?: { severidad: Severidad; motivo: string } }
  /** No cierra: no se toca nada y lo mira una persona. */
  | { accion: 'revision'; severidad: Severidad; motivo: string }
  /** No hay nada que hacer (no entró plata). Queda anotado el porqué. */
  | { accion: 'ignorar'; motivo: string };

export type ReglaPago = Regla<PagoCtx, DecisionPago>;

/** Saldo pendiente de la reserva en centavos, o null si no se puede calcular. */
export function saldoEnCentavos(ctx: PagoCtx): number | null {
  if (!ctx.reserva || ctx.reserva.montoUsd === null) return null;
  return aCentavos(ctx.reserva.montoUsd) - aCentavos(ctx.totalPagado);
}

export const usd = (monto: number): string => `USD ${monto}`;
