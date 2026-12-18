import { readFile } from 'node:fs/promises';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import type { MensajeCliente } from '../domain/mensaje.js';

const filaSchema = z.object({
  mensaje_id: z.string().trim().min(1, 'mensaje_id vacío'),
  reserva_id: z.string().trim(),
  mensaje: z.string().trim().min(1, 'mensaje vacío'),
});

export interface MensajeRechazado {
  referencia: string;
  motivo: string;
  crudo: unknown;
}

export interface LecturaMensajes {
  mensajes: MensajeCliente[];
  rechazados: MensajeRechazado[];
}

/** Lee los mensajes de clientes. En producción vendrían del CRM o de la casilla de soporte. */
export async function leerMensajes(ruta: string): Promise<LecturaMensajes> {
  const contenido = await readFile(ruta, 'utf8');
  const registros: unknown[] = parse(contenido, { columns: true, bom: true, skip_empty_lines: true });

  const mensajes: MensajeCliente[] = [];
  const rechazados: MensajeRechazado[] = [];

  registros.forEach((registro, indice) => {
    const resultado = filaSchema.safeParse(registro);
    if (resultado.success) {
      const { mensaje_id, reserva_id, mensaje } = resultado.data;
      mensajes.push({ mensajeId: mensaje_id, reservaId: reserva_id, texto: mensaje });
    } else {
      const id = (registro as { mensaje_id?: unknown } | null)?.mensaje_id;
      rechazados.push({
        referencia: typeof id === 'string' && id.trim() !== '' ? id.trim() : `linea-${indice + 2}`,
        motivo: resultado.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        crudo: registro,
      });
    }
  });

  return { mensajes, rechazados };
}
