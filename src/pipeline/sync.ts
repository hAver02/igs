import { pool } from '../db/client.js';
import { migrate } from '../db/migrate.js';
import { finalizarEjecucion, iniciarEjecucion } from '../db/repositories/ejecuciones.repo.js';
import { sincronizarPagos, type ResumenPagos } from '../services/pagos.service.js';
import { sincronizarReservas, type ResumenReservas } from '../services/reservas.service.js';

export interface ResumenSync {
  reservas: ResumenReservas;
  pagos: ResumenPagos;
  // mensajes: Etapa 4
}

export interface ResultadoSync {
  ejecucionId: number;
  resumen: ResumenSync;
}

/**
 * Una corrida completa del programa. Cada paso es independiente e idempotente:
 * correr esto dos veces seguidas deja la base exactamente igual.
 */
export async function ejecutarSync(): Promise<ResultadoSync> {
  await migrate(); // deja la base al día (no hace nada si ya lo está)

  const ejecucionId = await iniciarEjecucion(pool);

  // El orden importa: los pagos se aplican sobre reservas que ya tienen que estar cargadas.
  const reservas = await sincronizarReservas();
  const pagos = await sincronizarPagos();

  const resumen: ResumenSync = { reservas, pagos };
  await finalizarEjecucion(pool, ejecucionId, resumen);
  return { ejecucionId, resumen };
}
