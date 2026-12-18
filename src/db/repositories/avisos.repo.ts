import type { AvisoPago, ResultadoAviso } from '../../domain/pago.js';
import type { Db } from '../client.js';

export type RegistroAviso =
  | 'nuevo' //              primera vez que vemos este evento: hay que procesarlo
  | 'ya_procesado' //       el mismo evento ya había llegado: no se hace nada
  | 'repetido_distinto'; // mismo evento_id pero con otros datos: lo mira una persona

/**
 * ── LA CLAVE DE LA IDEMPOTENCIA DE PAGOS ──────────────────────────────────────
 * Intenta registrar el aviso. `evento_id` es PRIMARY KEY, así que la base de datos
 * garantiza que cada evento entra UNA sola vez, sin importar cuántas veces llegue
 * ni cuántos procesos corran al mismo tiempo.
 *
 * Solo si devuelve 'nuevo' se sigue procesando el aviso.
 */
export async function registrarAviso(db: Db, aviso: AvisoPago): Promise<RegistroAviso> {
  const payload = JSON.stringify(aviso.payload);

  const insertado = await db.query(
    `INSERT INTO avisos_pago (evento_id, reserva_id, monto_usd, estado, fecha_evento, payload)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)
     ON CONFLICT (evento_id) DO NOTHING`,
    [aviso.eventoId, aviso.reservaId, aviso.montoUsd, aviso.estado, aviso.fechaEvento, payload],
  );
  if (insertado.rowCount === 1) return 'nuevo';

  const { rows } = await db.query<{ igual: boolean }>(
    'SELECT payload = $2::jsonb AS igual FROM avisos_pago WHERE evento_id = $1',
    [aviso.eventoId, payload],
  );
  return rows[0]?.igual ? 'ya_procesado' : 'repetido_distinto';
}

/** Deja anotado en el aviso qué se decidió, qué regla lo decidió y por qué. */
export async function marcarAvisoProcesado(
  db: Db,
  eventoId: string,
  resultado: ResultadoAviso,
  regla: string,
  detalle: string,
): Promise<void> {
  await db.query(
    'UPDATE avisos_pago SET resultado = $2, regla = $3, detalle = $4, procesado_at = now() WHERE evento_id = $1',
    [eventoId, resultado, regla, detalle],
  );
}
