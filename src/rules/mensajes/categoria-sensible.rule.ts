import type { ReglaValidacion } from '../engine.js';
import type { MensajeCtx } from './contexto.js';

// Hay pedidos que implican plata y no se deshacen fácil (una cancelación).
// Esos los mira siempre una persona, por más segura que esté la IA.
export const categoriaSensible: ReglaValidacion<MensajeCtx> = {
  nombre: 'categoria-sensible',
  evaluar: ({ clasificacion, categoriasSensibles }) => {
    const sensibles = clasificacion.categorias.filter((c) => categoriasSensibles.includes(c));
    return sensibles.length > 0
      ? {
          severidad: 'alta',
          motivo: `Pedido sensible (${sensibles.join(', ')}): requiere que lo confirme una persona antes de actuar.`,
        }
      : null;
  },
};
