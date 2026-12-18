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
