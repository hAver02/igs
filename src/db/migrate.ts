import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, withTransaction } from './client.js';

const MIGRATIONS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

// Número arbitrario y fijo para el advisory lock: evita que dos procesos
// apliquen migraciones al mismo tiempo.
const MIGRATION_LOCK_ID = 727_001;

/**
 * Aplica, en orden, las migraciones .sql que todavía no se aplicaron.
 * Es idempotente: correrlo dos veces seguidas no hace nada la segunda vez.
 */
export async function migrate(): Promise<string[]> {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();

  return withTransaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_ID]);
    await tx.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        nombre      TEXT PRIMARY KEY,
        aplicada_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);

    const { rows } = await tx.query<{ nombre: string }>('SELECT nombre FROM schema_migrations');
    const aplicadas = new Set(rows.map((r) => r.nombre));

    const nuevas: string[] = [];
    for (const file of files) {
      if (aplicadas.has(file)) continue;
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      await tx.query(sql);
      await tx.query('INSERT INTO schema_migrations (nombre) VALUES ($1)', [file]);
      nuevas.push(file);
    }
    return nuevas;
  });
}

// Ejecutado como script: `npm run db:migrate`
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  migrate()
    .then((nuevas) => {
      console.log(
        nuevas.length
          ? `Migraciones aplicadas: ${nuevas.join(', ')}`
          : 'Sin migraciones pendientes: la base ya está al día.',
      );
    })
    .catch((error: unknown) => {
      console.error('Error aplicando migraciones:', error);
      process.exitCode = 1;
    })
    .finally(closePool);
}
