import type { NuevaRevision } from '../../domain/revision.js';
import type { Db } from '../client.js';

/**
 * Deja un caso en la bandeja de revisión humana.
 * Devuelve true si se creó, false si ya existía (misma entidad + misma regla),
 * así volver a correr el programa no duplica alertas.
 */
export async function crearRevision(db: Db, revision: NuevaRevision): Promise<boolean> {
  const { rowCount } = await db.query(
    `INSERT INTO revisiones (entidad_tipo, entidad_id, regla, motivo, severidad)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (entidad_tipo, entidad_id, regla) DO NOTHING`,
    [revision.entidadTipo, revision.entidadId, revision.regla, revision.motivo, revision.severidad],
  );
  return rowCount === 1;
}
