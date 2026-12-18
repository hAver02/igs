import type { ReglaValidacion } from '../engine.js';
import type { MensajeCtx } from './contexto.js';

export const mensajeSinReserva: ReglaValidacion<MensajeCtx> = {
  nombre: 'reserva-inexistente',
  evaluar: ({ mensaje, reserva }) =>
    reserva === null
      ? {
          severidad: 'alta',
          motivo: `El mensaje refiere a la reserva "${mensaje.reservaId}", que no existe: no se sabe de qué cliente es.`,
        }
      : null,
};
