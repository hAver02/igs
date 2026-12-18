import type { ReglaValidacion } from '../engine.js';
import type { MensajeCtx } from './contexto.js';

export const multiplesIntenciones: ReglaValidacion<MensajeCtx> = {
  nombre: 'multiples-intenciones',
  evaluar: ({ clasificacion }) =>
    clasificacion.categorias.length > 1
      ? {
          severidad: 'baja',
          motivo: `El mensaje pide más de una cosa (${clasificacion.categorias.join(' + ')}): hay que derivarlo a más de un área.`,
        }
      : null,
};
