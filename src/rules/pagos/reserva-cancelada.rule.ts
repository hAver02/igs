import { usd, type ReglaPago } from './contexto.js';

export const reservaCancelada: ReglaPago = {
  nombre: 'reserva-cancelada',
  evaluar: ({ aviso, reserva }) =>
    reserva?.estado === 'cancelada'
      ? {
          accion: 'revision',
          severidad: 'alta',
          motivo: `Pago aprobado de ${usd(aviso.montoUsd)} sobre una reserva cancelada: evaluar reembolso o reactivación.`,
        }
      : null,
};
