import type { Clasificacion, MensajeCliente } from '../../domain/mensaje.js';
import type { EstadoReserva } from '../../domain/reserva.js';
import type { Db } from '../client.js';

/**
 * Guarda el mensaje y dice si ya está clasificado con ESTE modelo y ESTA versión del prompt.
 * Si lo está, no hace falta volver a llamar a la IA (idempotencia + no se gasta de más).
 * Si el texto del mensaje cambió, se considera sin clasificar.
 */
export async function guardarMensaje(
  db: Db,
  mensaje: MensajeCliente,
  modelo: string,
  promptVersion: string,
): Promise<{ yaClasificado: boolean }> {
  const { rows } = await db.query<{ ya_clasificado: boolean }>(
    `INSERT INTO mensajes (mensaje_id, reserva_id, texto)
     VALUES ($1, $2, $3)
     ON CONFLICT (mensaje_id) DO UPDATE SET
       reserva_id     = EXCLUDED.reserva_id,
       texto          = EXCLUDED.texto,
       clasificado_at = CASE WHEN mensajes.texto IS DISTINCT FROM EXCLUDED.texto
                             THEN NULL ELSE mensajes.clasificado_at END
     RETURNING (clasificado_at IS NOT NULL AND modelo = $4 AND prompt_version = $5) AS ya_clasificado`,
    [mensaje.mensajeId, mensaje.reservaId, mensaje.texto, modelo, promptVersion],
  );
  return { yaClasificado: rows[0]?.ya_clasificado === true };
}

export async function guardarClasificacion(
  db: Db,
  mensajeId: string,
  clasificacion: Clasificacion,
  modelo: string,
  promptVersion: string,
): Promise<void> {
  await db.query(
    `UPDATE mensajes SET
       categorias = $2, confianza = $3, motivo = $4, ambiguedad = $5,
       modelo = $6, prompt_version = $7, clasificado_at = now()
     WHERE mensaje_id = $1`,
    [
      mensajeId,
      clasificacion.categorias,
      clasificacion.confianza,
      clasificacion.motivo,
      clasificacion.ambiguedad,
      modelo,
      promptVersion,
    ],
  );
}

export interface ContextoReserva {
  reservaId: string;
  estado: EstadoReserva;
  viaje: string;
  fechaViaje: string | null;
  pagos: { cantidad: number; totalUsd: number };
}

/** Datos de la reserva y sus pagos, para darle contexto a la IA y a las reglas. */
export async function obtenerContextoReserva(db: Db, reservaId: string): Promise<ContextoReserva | null> {
  const { rows } = await db.query<{
    reserva_id: string;
    estado: EstadoReserva;
    viaje: string;
    fecha_viaje: string | null;
    cantidad: string;
    total: string;
  }>(
    `SELECT r.reserva_id, r.estado, r.viaje, r.fecha_viaje,
            COUNT(p.id)::text AS cantidad, COALESCE(SUM(p.monto_usd), 0)::text AS total
     FROM reservas r
     LEFT JOIN pagos p ON p.reserva_id = r.reserva_id
     WHERE r.reserva_id = $1
     GROUP BY r.reserva_id`,
    [reservaId],
  );
  const fila = rows[0];
  if (!fila) return null;
  return {
    reservaId: fila.reserva_id,
    estado: fila.estado,
    viaje: fila.viaje,
    fechaViaje: fila.fecha_viaje,
    pagos: { cantidad: Number(fila.cantidad), totalUsd: Number(fila.total) },
  };
}
