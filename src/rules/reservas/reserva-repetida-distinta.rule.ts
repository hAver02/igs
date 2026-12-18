import type { ReglaValidacion } from '../engine.js';
import type { ReservaCtx } from './contexto.js';

// Una fila repetida IDÉNTICA se saltea sin alerta (no hay nada que decidir).
// Si el mismo ID aparece con datos distintos, no sabemos cuál es la buena:
// queda la primera y la otra va a revisión.
export const reservaRepetidaDistinta: ReglaValidacion<ReservaCtx> = {
  nombre: 'reserva-repetida-con-datos-distintos',
  evaluar: (ctx) =>
    ctx.repetidaConDatosDistintos
      ? {
          severidad: 'alta',
          motivo: `El ID ${ctx.reserva.reservaId} aparece más de una vez en la planilla con datos distintos. Se conservó la primera fila.`,
          bloqueaCarga: true,
        }
      : null,
};
