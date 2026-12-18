import type { ReservaParaPago } from '../../domain/pago.js';
import type { EstadoReserva, FilaReservaCruda } from '../../domain/reserva.js';
import type { Db } from '../client.js';

export interface DatosReserva {
  reservaId: string;
  clienteId: number;
  viaje: string;
  fechaViaje: string | null;
  montoUsd: number | null;
  /** Estado que dice la planilla. Solo se usa al CREAR la reserva. */
  estadoInicial: EstadoReserva;
  datosOrigen: FilaReservaCruda;
}

export type ResultadoUpsert = 'creada' | 'actualizada' | 'sin_cambios';

/**
 * Crea la reserva o actualiza sus datos si la planilla cambió.
 *
 * Dos cuidados importantes:
 *  1. `estado` NO se actualiza: una vez creada la reserva, solo lo cambian los pagos.
 *     Si no, volver a leer la planilla pisaría una reserva ya confirmada por un pago.
 *  2. Si la fila de origen no cambió, no se toca nada (ni `updated_at`).
 */
export async function upsertReserva(db: Db, datos: DatosReserva): Promise<ResultadoUpsert> {
  const { rows } = await db.query<{ creada: boolean }>(
    `INSERT INTO reservas (reserva_id, cliente_id, viaje, fecha_viaje, monto_usd, estado, datos_origen)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)
     ON CONFLICT (reserva_id) DO UPDATE SET
       cliente_id   = EXCLUDED.cliente_id,
       viaje        = EXCLUDED.viaje,
       fecha_viaje  = EXCLUDED.fecha_viaje,
       monto_usd    = EXCLUDED.monto_usd,
       datos_origen = EXCLUDED.datos_origen,
       updated_at   = now()
     WHERE reservas.datos_origen IS DISTINCT FROM EXCLUDED.datos_origen
     RETURNING (xmax = 0) AS creada`,
    [
      datos.reservaId,
      datos.clienteId,
      datos.viaje,
      datos.fechaViaje,
      datos.montoUsd,
      datos.estadoInicial,
      JSON.stringify(datos.datosOrigen),
    ],
  );

  const fila = rows[0];
  if (!fila) return 'sin_cambios';
  return fila.creada ? 'creada' : 'actualizada';
}

/**
 * Trae la reserva y la BLOQUEA (`FOR UPDATE`) hasta que termine la transacción.
 * Si dos procesos reciben pagos de la misma reserva al mismo tiempo, el segundo
 * espera acá y, cuando sigue, ya ve lo que hizo el primero.
 */
export async function obtenerReservaParaPago(db: Db, reservaId: string): Promise<ReservaParaPago | null> {
  const { rows } = await db.query<{ reserva_id: string; estado: EstadoReserva; monto_usd: string | null }>(
    'SELECT reserva_id, estado, monto_usd FROM reservas WHERE reserva_id = $1 FOR UPDATE',
    [reservaId],
  );
  const fila = rows[0];
  if (!fila) return null;
  return {
    reservaId: fila.reserva_id,
    estado: fila.estado,
    montoUsd: fila.monto_usd === null ? null : Number(fila.monto_usd),
  };
}

/** Pasa la reserva a confirmada. Solo desde `pendiente_pago`: nunca revive una cancelada. */
export async function confirmarReserva(db: Db, reservaId: string): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE reservas SET estado = 'confirmada', updated_at = now()
     WHERE reserva_id = $1 AND estado = 'pendiente_pago'`,
    [reservaId],
  );
  return rowCount === 1;
}

/**
 * Cómo está guardada hoy una reserva: el estado que decía la planilla la última vez
 * y el estado real en el sistema. Devuelve null si la reserva todavía no existe.
 */
export async function obtenerEstadosGuardados(
  db: Db,
  reservaId: string,
): Promise<{ estadoPlanilla: string; estadoSistema: string } | null> {
  const { rows } = await db.query<{ estado_planilla: string | null; estado_sistema: string }>(
    `SELECT datos_origen->>'estado' AS estado_planilla, estado::text AS estado_sistema
     FROM reservas WHERE reserva_id = $1`,
    [reservaId],
  );
  const fila = rows[0];
  if (!fila) return null;
  return { estadoPlanilla: fila.estado_planilla ?? '', estadoSistema: fila.estado_sistema };
}
