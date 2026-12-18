import type { EstadoReserva } from './reserva.js';

// Coincide con el ENUM `estado_aviso` de Postgres.
export const ESTADOS_AVISO = ['aprobado', 'rechazado', 'pendiente'] as const;
export type EstadoAviso = (typeof ESTADOS_AVISO)[number];

// Coincide con el ENUM `resultado_aviso` de Postgres.
export const RESULTADOS_AVISO = ['aplicado', 'revision', 'ignorado'] as const;
export type ResultadoAviso = (typeof RESULTADOS_AVISO)[number];

/** Un aviso del proveedor de pagos, ya validado. */
export interface AvisoPago {
  eventoId: string;
  reservaId: string;
  montoUsd: number;
  estado: EstadoAviso;
  fechaEvento: string; // ISO 8601
  payload: unknown; // el aviso tal cual llegó
}

/** Lo que las reglas de pagos necesitan saber de una reserva. */
export interface ReservaParaPago {
  reservaId: string;
  estado: EstadoReserva;
  montoUsd: number | null;
}

/** Compara plata en centavos enteros para evitar errores de redondeo de los decimales. */
export const aCentavos = (monto: number): number => Math.round(monto * 100);
