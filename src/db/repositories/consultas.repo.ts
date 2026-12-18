import type { Db } from '../client.js';

// Consultas de SOLO LECTURA para la interfaz web. No modifican nada.
// Los montos se convierten a número acá (`::float8`) porque solo se usan para mostrar.

export async function resumenGeneral(db: Db) {
  const { rows } = await db.query(`
    SELECT
      (SELECT count(*)::int FROM clientes)                                           AS clientes,
      (SELECT count(*)::int FROM reservas)                                           AS reservas,
      (SELECT count(*)::int FROM reservas WHERE estado = 'confirmada')               AS reservas_confirmadas,
      (SELECT count(*)::int FROM reservas WHERE estado = 'pendiente_pago')           AS reservas_pendientes,
      (SELECT count(*)::int FROM reservas WHERE estado = 'cancelada')                AS reservas_canceladas,
      (SELECT count(*)::int FROM avisos_pago)                                        AS avisos,
      (SELECT count(*)::int FROM pagos)                                              AS pagos,
      (SELECT COALESCE(sum(monto_usd), 0)::float8 FROM pagos)                        AS total_cobrado,
      (SELECT count(*)::int FROM mensajes)                                           AS mensajes,
      (SELECT count(*)::int FROM revisiones WHERE estado = 'abierta')                AS revisiones_abiertas,
      (SELECT count(*)::int FROM revisiones WHERE estado = 'abierta' AND severidad = 'alta') AS revisiones_altas
  `);
  return rows[0];
}

export async function listarEjecuciones(db: Db) {
  const { rows } = await db.query(
    `SELECT id, inicio, fin, extract(epoch FROM (fin - inicio))::float8 AS segundos, resumen
     FROM ejecuciones ORDER BY id DESC`,
  );
  return rows;
}

export async function listarRevisiones(db: Db) {
  const { rows } = await db.query(
    `SELECT id, entidad_tipo, entidad_id, regla, motivo, severidad, estado, created_at
     FROM revisiones
     ORDER BY (severidad = 'alta') DESC, entidad_tipo, entidad_id, regla`,
  );
  return rows;
}

export async function listarReservas(db: Db) {
  const { rows } = await db.query(
    `SELECT r.reserva_id, c.nombre AS cliente, r.viaje, r.fecha_viaje, r.estado,
            r.monto_usd::float8 AS monto_usd,
            COALESCE(p.pagado, 0)::float8 AS pagado,
            (SELECT count(*)::int FROM revisiones v
              WHERE v.entidad_tipo = 'reserva' AND v.entidad_id = r.reserva_id) AS revisiones
     FROM reservas r
     JOIN clientes c ON c.id = r.cliente_id
     LEFT JOIN (SELECT reserva_id, sum(monto_usd) AS pagado FROM pagos GROUP BY reserva_id) p
            ON p.reserva_id = r.reserva_id
     ORDER BY r.reserva_id`,
  );
  return rows;
}

export async function listarAvisos(db: Db) {
  const { rows } = await db.query(
    `SELECT a.evento_id, a.reserva_id, a.monto_usd::float8 AS monto_usd, a.estado,
            a.fecha_evento, a.resultado, a.regla,
            (SELECT v.motivo FROM revisiones v
              WHERE v.entidad_tipo = 'aviso_pago' AND v.entidad_id = a.evento_id LIMIT 1) AS motivo_revision
     FROM avisos_pago a
     ORDER BY a.fecha_evento, a.evento_id`,
  );
  return rows;
}

export async function listarMensajes(db: Db) {
  const { rows } = await db.query(
    `SELECT m.mensaje_id, m.reserva_id, m.texto, m.categorias, m.confianza::float8 AS confianza,
            m.motivo, m.ambiguedad, m.modelo, m.prompt_version,
            COALESCE((SELECT array_agg(v.regla ORDER BY v.regla) FROM revisiones v
              WHERE v.entidad_tipo = 'mensaje' AND v.entidad_id = m.mensaje_id), '{}') AS reglas_revision
     FROM mensajes m
     ORDER BY m.mensaje_id`,
  );
  return rows;
}

export async function listarClientes(db: Db) {
  const { rows } = await db.query(
    `SELECT c.id, c.nombre, c.email, c.email_original, c.telefono,
            COALESCE(array_agg(r.reserva_id ORDER BY r.reserva_id)
                     FILTER (WHERE r.reserva_id IS NOT NULL), '{}') AS reservas
     FROM clientes c
     LEFT JOIN reservas r ON r.cliente_id = c.id
     GROUP BY c.id
     ORDER BY c.id`,
  );
  return rows;
}
