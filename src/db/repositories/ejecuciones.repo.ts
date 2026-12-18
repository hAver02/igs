import type { Db } from '../client.js';

/** Registra el inicio de una corrida del programa y devuelve su número. */
export async function iniciarEjecucion(db: Db): Promise<number> {
  const { rows } = await db.query<{ id: number }>('INSERT INTO ejecuciones DEFAULT VALUES RETURNING id');
  const fila = rows[0];
  if (!fila) throw new Error('No se pudo registrar la ejecución');
  return fila.id;
}

/** Guarda el resumen de lo que hizo la corrida. */
export async function finalizarEjecucion(db: Db, id: number, resumen: unknown): Promise<void> {
  await db.query('UPDATE ejecuciones SET fin = now(), resumen = $2::jsonb WHERE id = $1', [
    id,
    JSON.stringify(resumen),
  ]);
}
