import { readFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import type { FilaReservaCruda } from '../domain/reserva.js';

// Solo valida la FORMA del archivo (que estén las columnas y haya un ID).
// La limpieza de cada campo es trabajo de los normalizadores.
const filaSchema = z.object({
  reserva_id: z.string().trim().min(1, 'reserva_id vacío'),
  nombre: z.string(),
  email: z.string(),
  telefono: z.string(),
  viaje: z.string(),
  fecha_viaje: z.string(),
  monto_usd: z.string(),
  estado: z.string(),
});

export interface FilaRechazada {
  linea: number;
  motivo: string;
  cruda: unknown;
}

export interface LecturaReservas {
  filas: FilaReservaCruda[];
  rechazadas: FilaRechazada[];
}

/** Lee la planilla de reservas. En producción, este módulo sería el cliente de Airtable. */
export async function leerReservas(ruta: string): Promise<LecturaReservas> {
  const contenido = await readFile(ruta, 'utf8');
  const registros: unknown[] = parse(contenido, { columns: true, bom: true, skip_empty_lines: true });

  const filas: FilaReservaCruda[] = [];
  const rechazadas: FilaRechazada[] = [];

  registros.forEach((registro, indice) => {
    const linea = indice + 2; // +1 por el encabezado, +1 porque las líneas arrancan en 1
    const resultado = filaSchema.safeParse(registro);
    if (resultado.success) {
      filas.push(resultado.data);
    } else {
      const motivo = resultado.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      rechazadas.push({ linea, motivo, cruda: registro });
    }
  });

  return { filas, rechazadas };
}
