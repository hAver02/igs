import pg from 'pg';
import { config } from '../config/index.js';

// Postgres devuelve DATE como string 'YYYY-MM-DD'. Por defecto `pg` lo convierte a
// un Date en la zona horaria local, lo que puede correr la fecha un día.
// Lo dejamos como string: una fecha de viaje no tiene hora ni zona horaria.
const DATE_OID = 1082;
pg.types.setTypeParser(DATE_OID, (value) => value);

// ÚNICO pool de conexiones de toda la aplicación.
export const pool = new pg.Pool({ connectionString: config.databaseUrl });

/** Algo contra lo que se puede ejecutar una query: el pool o una transacción en curso. */
export interface Db {
  query<R extends pg.QueryResultRow = pg.QueryResultRow>(text: string, values?: unknown[]): Promise<pg.QueryResult<R>>;
}

/**
 * Ejecuta `fn` dentro de una transacción. Si `fn` lanza un error se hace ROLLBACK,
 * así nunca queda un cambio a medias en la base.
 */
export async function withTransaction<T>(fn: (tx: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
