import { closePool } from '../db/client.js';
import { ejecutarSync } from '../pipeline/sync.js';

// `npm run sync`: corre el programa completo y muestra el resumen.
try {
  const { ejecucionId, resumen } = await ejecutarSync();
  const { reservas: r } = resumen;

  console.log(`\n=== Ejecución #${ejecucionId} ===\n`);
  console.log('RESERVAS Y CLIENTES');
  console.log(`  Filas leídas:        ${r.filasLeidas}  (repetidas idénticas: ${r.filasRepetidas}, ilegibles: ${r.filasIlegibles})`);
  console.log(`  Clientes:            ${r.clientes.creados} nuevos, ${r.clientes.existentes} ya existían`);
  console.log(
    `  Reservas:            ${r.reservas.creadas} creadas, ${r.reservas.actualizadas} actualizadas, ` +
      `${r.reservas.sinCambios} sin cambios, ${r.reservas.noCargadas} no cargadas`,
  );
  console.log(`  A revisión humana:   ${r.revisiones.nuevas} nuevas, ${r.revisiones.yaExistentes} ya estaban`);

  if (r.errores.length > 0) {
    console.log(`\n  Errores (${r.errores.length}):`);
    for (const e of r.errores) console.log(`    - ${e.reservaId}: ${e.error}`);
    process.exitCode = 1;
  }
  console.log('');
} catch (error) {
  console.error('El sync falló:', error);
  process.exitCode = 1;
} finally {
  await closePool();
}
