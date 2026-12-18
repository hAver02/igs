import type { Db } from '../client.js';

export interface NuevoPago {
  eventoId: string;
  reservaId: string;
  montoUsd: number;
}

/**
 * Registra plata que entró. `evento_id` es UNIQUE: es la SEGUNDA barrera contra
 * el doble registro (la primera es `registrarAviso`). Devuelve false si ya estaba.
 */
export async function registrarPago(db: Db, pago: NuevoPago): Promise<boolean> {
  const { rowCount } = await db.query(
    `INSERT INTO pagos (evento_id, reserva_id, monto_usd)
     VALUES ($1, $2, $3)
     ON CONFLICT (evento_id) DO NOTHING`,
    [pago.eventoId, pago.reservaId, pago.montoUsd],
  );
  return rowCount === 1;
}

/** Suma de los pagos registrados para una reserva. */
export async function totalPagado(db: Db, reservaId: string): Promise<number> {
  const { rows } = await db.query<{ total: string }>(
    'SELECT COALESCE(SUM(monto_usd), 0)::text AS total FROM pagos WHERE reserva_id = $1',
    [reservaId],
  );
  return Number(rows[0]?.total ?? 0);
}
