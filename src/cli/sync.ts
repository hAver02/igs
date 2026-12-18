import { closePool } from '../db/client.js';
import { ejecutarSync } from '../pipeline/sync.js';

// `npm run sync`: corre el programa completo y muestra el resumen.
try {
  const { ejecucionId, resumen } = await ejecutarSync();
  const { reservas: r, pagos: p, mensajes: m } = resumen;

  console.log(`\n=== Ejecución #${ejecucionId} ===\n`);

  console.log('1. RESERVAS Y CLIENTES');
  console.log(`  Filas leídas:        ${r.filasLeidas}  (repetidas idénticas: ${r.filasRepetidas}, ilegibles: ${r.filasIlegibles})`);
  console.log(`  Clientes:            ${r.clientes.creados} nuevos, ${r.clientes.existentes} ya existían`);
  console.log(
    `  Reservas:            ${r.reservas.creadas} creadas, ${r.reservas.actualizadas} actualizadas, ` +
      `${r.reservas.sinCambios} sin cambios, ${r.reservas.noCargadas} no cargadas`,
  );
  console.log(`  A revisión humana:   ${r.revisiones.nuevas} nuevas, ${r.revisiones.yaExistentes} ya estaban`);

  console.log('\n2. PAGOS');
  console.log(`  Avisos leídos:       ${p.avisosLeidos}  (ilegibles: ${p.avisosIlegibles})`);
  console.log(`  Ya procesados:       ${p.yaProcesados}  (se saltean)`);
  console.log(
    `  Procesados ahora:    ${p.procesados.aplicados} aplicados, ${p.procesados.aRevision} a revisión, ` +
      `${p.procesados.ignorados} ignorados`,
  );
  console.log(`  Pagos registrados:   ${p.pagosRegistrados}`);
  console.log(`  Reservas confirmadas: ${p.reservasConfirmadas}`);
  console.log(`  A revisión humana:   ${p.revisiones.nuevas} nuevas, ${p.revisiones.yaExistentes} ya estaban`);

  console.log('\n3. MENSAJES');
  console.log(`  Clasificador:        ${m.proveedor} (${m.modelo})`);
  if (m.proveedor === 'fake') {
    console.log('                       AVISO: sin ANTHROPIC_API_KEY se usa el clasificador por palabras clave, no una IA.');
  }
  console.log(`  Mensajes leídos:     ${m.mensajesLeidos}  (ilegibles: ${m.mensajesIlegibles})`);
  console.log(`  Ya clasificados:     ${m.yaClasificados}  (no se vuelve a llamar a la IA)`);
  console.log(`  Clasificados ahora:  ${m.clasificados}`);
  console.log(`  Sin clasificar:      ${m.sinClasificar}  (se reintentan en la próxima corrida)`);
  console.log(`  A revisión humana:   ${m.revisiones.nuevas} nuevas, ${m.revisiones.yaExistentes} ya estaban`);

  const errores = [
    ...r.errores.map((e) => `reserva ${e.reservaId}: ${e.error}`),
    ...p.errores.map((e) => `aviso ${e.eventoId}: ${e.error}`),
    ...m.errores.map((e) => `mensaje ${e.mensajeId}: ${e.error}`),
  ];
  if (errores.length > 0) {
    console.log(`\nErrores (${errores.length}):`);
    for (const e of errores) console.log(`  - ${e}`);
    process.exitCode = 1;
  }
  console.log('');
} catch (error) {
  console.error('El sync falló:', error);
  process.exitCode = 1;
} finally {
  await closePool();
}
