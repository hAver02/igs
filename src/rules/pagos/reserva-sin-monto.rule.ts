import { usd, type ReglaPago } from './contexto.js';

export const reservaSinMonto: ReglaPago = {
  nombre: 'reserva-sin-monto',
  evaluar: ({ aviso, reserva }) =>
    reserva !== null && reserva.montoUsd === null
      ? {
          accion: 'revision',
          severidad: 'alta',
          motivo: `Pago aprobado de ${usd(aviso.montoUsd)}, pero la reserva no tiene un monto válido contra el cual compararlo.`,
        }
      : null,
};
