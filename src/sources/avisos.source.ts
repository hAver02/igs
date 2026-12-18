import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { ESTADOS_AVISO, type AvisoPago } from '../domain/pago.js';

const avisoSchema = z.object({
  evento_id: z.string().trim().min(1, 'evento_id vacío'),
  reserva_id: z.string().trim().min(1, 'reserva_id vacío'),
  monto_usd: z.number().positive('el monto tiene que ser mayor a 0'),
  estado: z.enum(ESTADOS_AVISO),
  fecha: z.iso.datetime({ offset: true }),
});

export interface AvisoRechazado {
  /** evento_id si se pudo leer; si no, la posición en el archivo. */
  referencia: string;
  motivo: string;
  crudo: unknown;
}

export interface LecturaAvisos {
  avisos: AvisoPago[];
  rechazados: AvisoRechazado[];
}

/** Lee los avisos de pago. En producción, este módulo recibiría los webhooks del proveedor. */
export async function leerAvisos(ruta: string): Promise<LecturaAvisos> {
  const contenido: unknown = JSON.parse(await readFile(ruta, 'utf8'));
  if (!Array.isArray(contenido)) throw new Error(`${ruta}: se esperaba una lista de avisos`);

  const avisos: AvisoPago[] = [];
  const rechazados: AvisoRechazado[] = [];

  contenido.forEach((crudo: unknown, indice) => {
    const resultado = avisoSchema.safeParse(crudo);
    if (resultado.success) {
      const a = resultado.data;
      avisos.push({
        eventoId: a.evento_id,
        reservaId: a.reserva_id,
        montoUsd: a.monto_usd,
        estado: a.estado,
        fechaEvento: a.fecha,
        payload: crudo,
      });
    } else {
      const eventoId = (crudo as { evento_id?: unknown } | null)?.evento_id;
      rechazados.push({
        referencia: typeof eventoId === 'string' && eventoId.trim() !== '' ? eventoId.trim() : `posicion-${indice + 1}`,
        motivo: resultado.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        crudo,
      });
    }
  });

  return { avisos, rechazados };
}
