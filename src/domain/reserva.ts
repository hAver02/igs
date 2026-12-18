import type { CodigoProblema } from './problemas.js';

// Fuente única de los estados posibles. Coincide con el ENUM `estado_reserva` de Postgres.
export const ESTADOS_RESERVA = ['pendiente_pago', 'confirmada', 'cancelada'] as const;
export type EstadoReserva = (typeof ESTADOS_RESERVA)[number];

/** Fila de la planilla tal cual viene: todo texto, sin limpiar. */
export interface FilaReservaCruda {
  reserva_id: string;
  nombre: string;
  email: string;
  telefono: string;
  viaje: string;
  fecha_viaje: string;
  monto_usd: string;
  estado: string;
}

/** Fila ya limpia. Un campo en `null` significa que faltaba o era inválido (ver `problemas`). */
export interface ReservaNormalizada {
  reservaId: string;
  nombre: string | null;
  email: string | null;
  emailOriginal: string | null;
  telefono: string | null;
  viaje: string | null;
  fechaViaje: string | null; // 'YYYY-MM-DD'
  montoUsd: number | null;
  estado: EstadoReserva | null;
  problemas: CodigoProblema[];
  cruda: FilaReservaCruda;
}
