import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ResultadoSync } from '../../src/pipeline/sync.js';

// TEST DE INTEGRACIÓN: corre el programa completo contra Postgres de verdad
// (necesita `npm run db:up`). Usa una base aparte, `<base>_test`, así nunca
// toca los datos de la base de desarrollo.
//
// Comprueba el requisito central de la consigna: correr el programa dos veces
// seguidas no duplica nada.

const TABLAS = ['clientes', 'reservas', 'avisos_pago', 'pagos', 'mensajes', 'revisiones'] as const;
type Tabla = (typeof TABLAS)[number];

// ---------- Preparación del entorno (ANTES de importar el código del programa) ----------
if (existsSync('.env')) process.loadEnvFile('.env');

const urlBase = new URL(process.env.DATABASE_URL ?? 'postgres://infinity:infinity@localhost:5432/infinity');
const BASE_TEST = `${urlBase.pathname.slice(1)}_test`;
const urlTest = new URL(urlBase);
urlTest.pathname = `/${BASE_TEST}`;

process.env.DATABASE_URL = urlTest.toString();
process.env.DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
process.env.AI_PROVIDER = 'fake'; // sin llamadas a la API: el test es determinista y gratis
process.env.LOG_DETALLE = 'false';

let db: pg.Pool;
let ejecutarSync: () => Promise<ResultadoSync>;
let cerrarPoolDelPrograma: () => Promise<void>;

/** Deja la base de test vacía. Las migraciones las vuelve a aplicar el propio sync. */
async function vaciarBase(): Promise<void> {
  if (!BASE_TEST.endsWith('_test')) throw new Error(`Me niego a vaciar "${BASE_TEST}": no es una base de test`);
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
}

async function contar(tabla: Tabla | 'ejecuciones'): Promise<number> {
  const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${tabla}`);
  return rows[0]?.n ?? 0;
}

/** Foto completa de la base: todas las filas de todas las tablas de negocio, con todas sus columnas. */
async function fotoDeLaBase(): Promise<Record<Tabla, unknown[]>> {
  const foto = {} as Record<Tabla, unknown[]>;
  for (const tabla of TABLAS) {
    const { rows } = await db.query(`SELECT * FROM ${tabla} ORDER BY 1`);
    foto[tabla] = rows;
  }
  return foto;
}

async function conteos(): Promise<Record<Tabla, number>> {
  const resultado = {} as Record<Tabla, number>;
  for (const tabla of TABLAS) resultado[tabla] = await contar(tabla);
  return resultado;
}

beforeAll(async () => {
  // Crea la base de test si no existe (conectándose a la base de desarrollo, que no se modifica).
  const admin = new pg.Client({ connectionString: urlBase.toString() });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      `No se pudo conectar a Postgres en ${urlBase.host}. Este test necesita la base: corré \`npm run db:up\`. (${String(error)})`,
    );
  }
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [BASE_TEST]);
    if (rowCount === 0) await admin.query(`CREATE DATABASE "${BASE_TEST}"`);
  } finally {
    await admin.end();
  }

  db = new pg.Pool({ connectionString: urlTest.toString() });

  // Recién ahora se importa el programa, para que tome la configuración de arriba.
  ({ ejecutarSync } = await import('../../src/pipeline/sync.js'));
  ({ closePool: cerrarPoolDelPrograma } = await import('../../src/db/client.js'));
}, 60_000);

afterAll(async () => {
  await cerrarPoolDelPrograma?.();
  await db?.end();
});

describe('correr el programa dos veces seguidas', () => {
  let primera: ResultadoSync;
  let segunda: ResultadoSync;
  let fotoTrasPrimera: Record<Tabla, unknown[]>;
  let fotoTrasSegunda: Record<Tabla, unknown[]>;

  beforeAll(async () => {
    await vaciarBase();
    primera = await ejecutarSync();
    fotoTrasPrimera = await fotoDeLaBase();
    segunda = await ejecutarSync();
    fotoTrasSegunda = await fotoDeLaBase();
  }, 60_000);

  it('ninguna de las dos corridas termina con errores', () => {
    for (const { resumen } of [primera, segunda]) {
      expect(resumen.reservas.errores).toEqual([]);
      expect(resumen.pagos.errores).toEqual([]);
      expect(resumen.mensajes.errores).toEqual([]);
    }
  });

  it('la primera corrida carga los datos de ejemplo', () => {
    const { reservas, pagos, mensajes } = primera.resumen;
    expect(reservas.clientes.creados).toBe(19);
    expect(reservas.reservas.creadas).toBe(22);
    expect(reservas.filasRepetidas).toBe(1); // R-1007 viene dos veces, idéntica
    expect(reservas.revisiones.nuevas).toBe(5);

    expect(pagos.avisosLeidos).toBe(11);
    expect(pagos.yaProcesados).toBe(1); // evt_002 viene dos veces en el archivo
    expect(pagos.pagosRegistrados).toBe(5);
    expect(pagos.reservasConfirmadas).toBe(4);
    expect(pagos.revisiones.nuevas).toBe(4);

    expect(mensajes.clasificados).toBe(10);
  });

  it('la segunda corrida no crea ni cambia nada', () => {
    const { reservas, pagos, mensajes } = segunda.resumen;
    expect(reservas.clientes.creados).toBe(0);
    expect(reservas.reservas).toEqual({ creadas: 0, actualizadas: 0, sinCambios: 22, noCargadas: 0 });
    expect(reservas.revisiones.nuevas).toBe(0);

    expect(pagos.yaProcesados).toBe(11); // los 11 avisos se saltean
    expect(pagos.procesados).toEqual({ aplicados: 0, aRevision: 0, ignorados: 0 });
    expect(pagos.pagosRegistrados).toBe(0);
    expect(pagos.reservasConfirmadas).toBe(0);
    expect(pagos.revisiones.nuevas).toBe(0);

    expect(mensajes.clasificados).toBe(0); // no se vuelve a llamar a la IA
    expect(mensajes.yaClasificados).toBe(10);
    expect(mensajes.revisiones.nuevas).toBe(0);
  });

  it('la base queda idéntica, fila por fila y columna por columna', () => {
    // Incluye las fechas `updated_at`: la segunda corrida ni siquiera reescribe las filas.
    for (const tabla of TABLAS) {
      expect(fotoTrasSegunda[tabla], `tabla ${tabla}`).toEqual(fotoTrasPrimera[tabla]);
    }
  });

  it('ningún pago quedó registrado dos veces', async () => {
    // El mismo aviso que llega dos veces (evt_002): un solo aviso y un solo pago.
    const evt002 = await db.query(
      `SELECT (SELECT count(*)::int FROM avisos_pago WHERE evento_id = 'evt_002') AS avisos,
              (SELECT count(*)::int FROM pagos       WHERE evento_id = 'evt_002') AS pagos`,
    );
    expect(evt002.rows[0]).toEqual({ avisos: 1, pagos: 1 });

    // Ningún evento tiene más de un pago.
    const repetidos = await db.query('SELECT evento_id FROM pagos GROUP BY evento_id HAVING count(*) > 1');
    expect(repetidos.rows).toEqual([]);

    // Dos cobros distintos sobre la misma reserva (evt_007 y evt_008): se aplica solo el primero.
    const r1020 = await db.query(
      `SELECT array_agg(evento_id ORDER BY evento_id) AS eventos, sum(monto_usd)::float8 AS total
       FROM pagos WHERE reserva_id = 'R-1020'`,
    );
    expect(r1020.rows[0]).toEqual({ eventos: ['evt_007'], total: 3400 });

    const evt008 = await db.query(`SELECT resultado, regla FROM avisos_pago WHERE evento_id = 'evt_008'`);
    expect(evt008.rows[0]).toEqual({ resultado: 'revision', regla: 'reserva-ya-pagada' });

    expect(await contar('pagos')).toBe(5);
    expect(await contar('avisos_pago')).toBe(10);
  });

  it('ningún cliente quedó duplicado', async () => {
    const porEmail = await db.query(
      'SELECT lower(email) FROM clientes WHERE email IS NOT NULL GROUP BY 1 HAVING count(*) > 1',
    );
    expect(porEmail.rows).toEqual([]);

    // Lucas Fernández aparece con el email escrito de dos formas: es un cliente con dos reservas.
    const lucas = await db.query(
      `SELECT array_agg(r.reserva_id ORDER BY r.reserva_id) AS reservas
       FROM clientes c JOIN reservas r ON r.cliente_id = c.id
       WHERE c.email = 'lucas.fernandez@gmail.com' GROUP BY c.id`,
    );
    expect(lucas.rows).toEqual([{ reservas: ['R-1001', 'R-1005'] }]);

    expect(await contar('clientes')).toBe(19);
    expect(await contar('reservas')).toBe(22);
  });

  it('lo único que crece es el historial de corridas', async () => {
    expect(await contar('ejecuciones')).toBe(2);
  });
});

describe('dos corridas al mismo tiempo', () => {
  it('dejan lo mismo que una sola: la base frena los duplicados aunque haya carrera', async () => {
    await vaciarBase();
    await ejecutarSync();
    const esperado = await conteos();

    await vaciarBase();
    const corridas = await Promise.all([ejecutarSync(), ejecutarSync()]);

    for (const { resumen } of corridas) {
      expect(resumen.reservas.errores).toEqual([]);
      expect(resumen.pagos.errores).toEqual([]);
      expect(resumen.mensajes.errores).toEqual([]);
    }
    expect(await conteos()).toEqual(esperado);

    // Entre las dos corridas, cada pago se registró exactamente una vez.
    const pagosRegistrados = corridas.reduce((total, c) => total + c.resumen.pagos.pagosRegistrados, 0);
    expect(pagosRegistrados).toBe(5);
    const repetidos = await db.query('SELECT evento_id FROM pagos GROUP BY evento_id HAVING count(*) > 1');
    expect(repetidos.rows).toEqual([]);
  }, 60_000);
});
