import type { ReglaValidacion } from '../engine.js';
import type { MensajeCtx } from './contexto.js';

// Cruce con los puntos 1 y 2: el cliente reporta un problema con su pago, pero
// para nosotros la reserva está confirmada. Alguna de las dos cosas no es cierta,
// y eso no lo puede resolver la IA: se le da a la persona el dato que tenemos.
export const contradiceEstadoReserva: ReglaValidacion<MensajeCtx> = {
  nombre: 'contradice-estado-reserva',
  evaluar: ({ clasificacion, reserva, pagos }) => {
    if (!clasificacion.categorias.includes('problema_pago') || reserva?.estado !== 'confirmada') return null;

    const registrado =
      pagos.cantidad === 0
        ? 'no hay ningún pago registrado (figura confirmada desde la planilla)'
        : `hay ${pagos.cantidad} pago${pagos.cantidad === 1 ? '' : 's'} registrado${pagos.cantidad === 1 ? '' : 's'} por USD ${pagos.totalUsd}`;

    return {
      severidad: 'alta',
      motivo: `El cliente reporta un problema de pago, pero la reserva ${reserva.reservaId} figura confirmada y ${registrado}. Verificar contra el proveedor de pagos.`,
    };
  },
};
