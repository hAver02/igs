import { closePool, pool } from './client.js';

// Borra TODO el contenido de la base (solo para desarrollo / grabar el video).
// `npm run db:reset` corre esto y después vuelve a aplicar las migraciones.
try {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  console.log('Base de datos vaciada.');
} catch (error) {
  console.error('Error reseteando la base:', error);
  process.exitCode = 1;
} finally {
  await closePool();
}
