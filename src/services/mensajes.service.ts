import path from 'node:path';
import { ClasificacionInvalidaError, type MessageClassifier } from '../ai/classifier.js';
import { crearClasificador } from '../ai/index.js';
import { PROMPT_VERSION } from '../ai/prompts/clasificar-mensaje.js';
import { config } from '../config/index.js';
import { pool, withTransaction } from '../db/client.js';
import { guardarClasificacion, guardarMensaje, obtenerContextoReserva } from '../db/repositories/mensajes.repo.js';
import { crearRevision } from '../db/repositories/revisiones.repo.js';
import { CATEGORIAS_MENSAJE, type Clasificacion, type MensajeCliente } from '../domain/mensaje.js';
import { textoCrudo } from '../domain/revision.js';
import { evaluarTodas } from '../rules/engine.js';
import { reglasMensajes, type MensajeCtx } from '../rules/mensajes/index.js';
import { leerMensajes } from '../sources/mensajes.source.js';

export interface ResumenMensajes {
  proveedor: string;
  modelo: string;
  mensajesLeidos: number;
  mensajesIlegibles: number;
  yaClasificados: number; // no se vuelve a llamar a la IA
  clasificados: number;
  sinClasificar: number; // la IA falló o respondió algo inválido: se reintenta en la próxima corrida
  revisiones: { nuevas: number; yaExistentes: number };
  errores: { mensajeId: string; error: string }[];
}

/**
 * Punto 3 de la consigna: clasifica los mensajes con IA y deja para revisión humana
 * los casos en que la IA no está segura (y los que las reglas consideran delicados).
 */
export async function sincronizarMensajes(
  clasificador: MessageClassifier = crearClasificador(),
): Promise<ResumenMensajes> {
  const { mensajes, rechazados } = await leerMensajes(path.join(config.dataDir, 'mensajes_clientes.csv'));

  const resumen: ResumenMensajes = {
    proveedor: clasificador.proveedor,
    modelo: clasificador.modelo,
    mensajesLeidos: mensajes.length + rechazados.length,
    mensajesIlegibles: rechazados.length,
    yaClasificados: 0,
    clasificados: 0,
    sinClasificar: 0,
    revisiones: { nuevas: 0, yaExistentes: 0 },
    errores: [],
  };
  const contarRevision = (creada: boolean) =>
    creada ? resumen.revisiones.nuevas++ : resumen.revisiones.yaExistentes++;

  for (const rechazado of rechazados) {
    contarRevision(
      await crearRevision(pool, {
        entidadTipo: 'mensaje',
        entidadId: rechazado.referencia,
        regla: 'mensaje-ilegible',
        motivo: `No se pudo leer el mensaje: ${rechazado.motivo}. Contenido recibido: ${textoCrudo(rechazado.crudo)}`,
        severidad: 'alta',
      }),
    );
  }

  for (const mensaje of mensajes) {
    try {
      // ── 1. IDEMPOTENCIA ───────────────────────────────────────────────────────
      // Si ya está clasificado con este modelo y esta versión del prompt, no se llama a la IA.
      const { yaClasificado } = await guardarMensaje(pool, mensaje, clasificador.modelo, PROMPT_VERSION);
      if (yaClasificado) {
        resumen.yaClasificados++;
        continue;
      }

      // ── 2. CLASIFICAR ─────────────────────────────────────────────────────────
      // La llamada a la IA va FUERA de la transacción: no se retiene una conexión
      // a la base mientras se espera una respuesta de red.
      const contexto = await obtenerContextoReserva(pool, mensaje.reservaId);
      const clasificacion = validar(
        await clasificador.clasificar({
          texto: mensaje.texto,
          viaje: contexto?.viaje ?? null,
          fechaViaje: contexto?.fechaViaje ?? null,
        }),
      );

      // ── 3. REGLAS: ¿lo tiene que mirar una persona? ───────────────────────────
      const ctx: MensajeCtx = {
        mensaje,
        clasificacion,
        reserva: contexto ? { reservaId: contexto.reservaId, estado: contexto.estado } : null,
        pagos: contexto?.pagos ?? { cantidad: 0, totalUsd: 0 },
        umbralConfianza: config.ai.confidenceThreshold,
        categoriasSensibles: config.ai.categoriasSensibles,
      };
      const hallazgos = evaluarTodas(reglasMensajes, ctx);

      // ── 4. GUARDAR: clasificación + revisiones, todo o nada ───────────────────
      const revisiones = await withTransaction(async (tx) => {
        await guardarClasificacion(tx, mensaje.mensajeId, clasificacion, clasificador.modelo, PROMPT_VERSION);
        const creadas: boolean[] = [];
        for (const { regla, resultado } of hallazgos) {
          creadas.push(
            await crearRevision(tx, {
              entidadTipo: 'mensaje',
              entidadId: mensaje.mensajeId,
              regla,
              motivo: resultado.motivo,
              severidad: resultado.severidad,
            }),
          );
        }
        return creadas;
      });

      resumen.clasificados++;
      revisiones.forEach(contarRevision);
    } catch (error) {
      resumen.sinClasificar++;
      await registrarFalla(mensaje, error, resumen, contarRevision);
    }
  }

  return resumen;
}

/** Segunda validación, independiente del proveedor: nunca se guarda una clasificación inválida. */
function validar(clasificacion: Clasificacion): Clasificacion {
  const categorias = [...new Set(clasificacion.categorias)];
  const categoriasValidas = categorias.every((c) => (CATEGORIAS_MENSAJE as readonly string[]).includes(c));
  const confianzaValida =
    Number.isFinite(clasificacion.confianza) && clasificacion.confianza >= 0 && clasificacion.confianza <= 1;

  if (categorias.length === 0 || !categoriasValidas || !confianzaValida) {
    throw new ClasificacionInvalidaError(
      `La clasificación no es válida (categorías: ${JSON.stringify(clasificacion.categorias)}, confianza: ${clasificacion.confianza}).`,
    );
  }
  return { ...clasificacion, categorias };
}

async function registrarFalla(
  mensaje: MensajeCliente,
  error: unknown,
  resumen: ResumenMensajes,
  contarRevision: (creada: boolean) => void,
): Promise<void> {
  const detalle = error instanceof Error ? error.message : String(error);
  resumen.errores.push({ mensajeId: mensaje.mensajeId, error: detalle });

  // Si la IA respondió pero la respuesta no sirve, lo mira una persona.
  // (Un error de red o de credenciales no genera revisión: se reintenta solo en la próxima corrida.)
  if (error instanceof ClasificacionInvalidaError) {
    contarRevision(
      await crearRevision(pool, {
        entidadTipo: 'mensaje',
        entidadId: mensaje.mensajeId,
        regla: 'clasificacion-fallida',
        motivo: `La IA no pudo clasificar el mensaje: ${detalle}`,
        severidad: 'alta',
      }),
    );
  }
}
