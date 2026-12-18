import type { ReglaValidacion } from '../engine.js';
import type { MensajeCtx } from './contexto.js';

// La categoría puede estar clara y aun así no alcanzar para actuar: el mensaje se
// contradice o le falta un dato. La confianza no lo captura (el modelo está seguro
// de QUÉ pide el cliente), por eso es una señal aparte.
export const mensajeAmbiguo: ReglaValidacion<MensajeCtx> = {
  nombre: 'mensaje-ambiguo',
  evaluar: ({ clasificacion }) =>
    clasificacion.ambiguedad
      ? { severidad: 'baja', motivo: `Hay que aclarar algo con el cliente antes de actuar: ${clasificacion.ambiguedad}` }
      : null,
};
