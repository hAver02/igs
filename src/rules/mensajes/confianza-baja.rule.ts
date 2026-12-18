import type { ReglaValidacion } from '../engine.js';
import type { MensajeCtx } from './contexto.js';

// La regla que pide la consigna: si la IA no está segura, decide una persona.
export const confianzaBaja: ReglaValidacion<MensajeCtx> = {
  nombre: 'confianza-baja',
  evaluar: ({ clasificacion, umbralConfianza }) =>
    clasificacion.confianza < umbralConfianza
      ? {
          severidad: 'baja',
          motivo: `La IA no está segura (confianza ${clasificacion.confianza.toFixed(2)}, mínimo ${umbralConfianza}). Propuso: ${clasificacion.categorias.join(', ')}. ${clasificacion.motivo}`,
        }
      : null,
};
