import type { Db } from '../client.js';

export interface DatosCliente {
  nombre: string;
  email: string | null; // ya normalizado
  emailOriginal: string | null;
  telefono: string | null; // solo dígitos
}

export interface ClienteResuelto {
  id: number;
  creado: boolean;
}

/**
 * Devuelve el cliente que corresponde a estos datos, creándolo si no existe.
 * Nunca duplica y nunca pisa los datos de un cliente existente (el primero que llega, gana).
 *
 * - Con email: el email identifica al cliente (como en HubSpot).
 * - Sin email: lo identifica el teléfono.
 */
export async function buscarOCrearCliente(db: Db, datos: DatosCliente): Promise<ClienteResuelto> {
  return datos.email !== null ? porEmail(db, datos, datos.email) : porTelefono(db, datos);
}

async function porEmail(db: Db, datos: DatosCliente, email: string): Promise<ClienteResuelto> {
  // Intentamos insertar directo: el que decide si ya existe es el índice UNIQUE,
  // no una búsqueda previa (que dejaría una ventana para duplicar entre el SELECT y el INSERT).
  const insertado = await db.query<{ id: number }>(
    `INSERT INTO clientes (nombre, email, email_original, telefono)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (lower(email)) WHERE email IS NOT NULL DO NOTHING
     RETURNING id`,
    [datos.nombre, email, datos.emailOriginal, datos.telefono],
  );
  if (insertado.rows[0]) return { id: insertado.rows[0].id, creado: true };

  const existente = await db.query<{ id: number }>('SELECT id FROM clientes WHERE lower(email) = lower($1)', [email]);
  return { id: filaObligatoria(existente.rows[0]).id, creado: false };
}

async function porTelefono(db: Db, datos: DatosCliente): Promise<ClienteResuelto> {
  if (datos.telefono === null) {
    throw new Error('No se puede identificar a un cliente sin email ni teléfono');
  }

  // Si ya hay un cliente con ese teléfono (tenga o no email), es el mismo cliente.
  const buscar = () =>
    db.query<{ id: number }>(
      'SELECT id FROM clientes WHERE telefono = $1 ORDER BY (email IS NULL) DESC, id LIMIT 1',
      [datos.telefono],
    );

  const existente = await buscar();
  if (existente.rows[0]) return { id: existente.rows[0].id, creado: false };

  const insertado = await db.query<{ id: number }>(
    `INSERT INTO clientes (nombre, email, email_original, telefono)
     VALUES ($1, NULL, $2, $3)
     ON CONFLICT (telefono) WHERE email IS NULL DO NOTHING
     RETURNING id`,
    [datos.nombre, datos.emailOriginal, datos.telefono],
  );
  if (insertado.rows[0]) return { id: insertado.rows[0].id, creado: true };

  // Otro proceso lo creó entre nuestra búsqueda y nuestro INSERT: el índice lo frenó.
  return { id: filaObligatoria((await buscar()).rows[0]).id, creado: false };
}

function filaObligatoria<T>(fila: T | undefined): T {
  if (fila === undefined) throw new Error('Se esperaba encontrar el cliente y no está');
  return fila;
}
