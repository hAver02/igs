import type { ReglaValidacion } from '../engine.js';
import type { MensajeCtx } from './contexto.js';

export const sinCategoriaClara: ReglaValidacion<MensajeCtx> = {
  nombre: 'sin-categoria-clara',
  evaluar: ({ clasificacion }) =>
    clasificacion.categorias.length === 0 || clasificacion.categorias.includes('otro')
      ? {
          severidad: 'baja',
          motivo: `El mensaje no entra en ninguna categoría conocida. ${clasificacion.motivo}`,
        }
      : null,
};
