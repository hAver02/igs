import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/index.js';
import { pool, type Db } from '../db/client.js';
import {
  listarAvisos,
  listarClientes,
  listarEjecuciones,
  listarMensajes,
  listarReservas,
  listarRevisiones,
  resumenGeneral,
} from '../db/repositories/consultas.repo.js';

// Interfaz web de SOLO LECTURA: muestra lo que dejó `npm run sync` en la base.
// No tiene lógica de negocio ni escribe nada; todo sale de los repositorios.

const PAGINA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public', 'index.html');

const rutas: Record<string, (db: Db) => Promise<unknown>> = {
  '/api/resumen': resumenGeneral,
  '/api/ejecuciones': listarEjecuciones,
  '/api/revisiones': listarRevisiones,
  '/api/reservas': listarReservas,
  '/api/pagos': listarAvisos,
  '/api/mensajes': listarMensajes,
  '/api/clientes': listarClientes,
};

const servidor = createServer(async (req, res) => {
  const ruta = new URL(req.url ?? '/', 'http://localhost').pathname;

  try {
    if (req.method !== 'GET') {
      res.writeHead(405, { 'content-type': 'application/json' }).end('{"error":"Solo lectura"}');
      return;
    }

    if (ruta === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(await readFile(PAGINA));
      return;
    }

    const consulta = rutas[ruta];
    if (!consulta) {
      res.writeHead(404, { 'content-type': 'application/json' }).end('{"error":"No encontrado"}');
      return;
    }

    const datos = await consulta(pool);
    res
      .writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      .end(JSON.stringify(datos));
  } catch (error) {
    console.error(`Error en ${ruta}:`, error);
    res
      .writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
      .end(JSON.stringify({ error: 'No se pudo leer la base. ¿Corriste `npm run db:up` y `npm run sync`?' }));
  }
});

servidor.listen(config.webPort, () => {
  console.log(`Interfaz disponible en http://localhost:${config.webPort}`);
});
