import { usd, type ReglaPago } from './contexto.js';

export const reservaInexistente: ReglaPago = {
  nombre: 'reserva-inexistente',
  evaluar: ({ aviso, reserva }) =>
    reserva === null
      ? {
          accion: 'revision',
          severidad: 'alta',
          motivo: `Aviso de pago (${aviso.estado}, ${usd(aviso.montoUsd)}) para la reserva ${aviso.reservaId}, que no existe.`,
        }
      : null,
};
