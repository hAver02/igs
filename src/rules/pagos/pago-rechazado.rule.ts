import type { ReglaPago } from './contexto.js';

export const pagoRechazado: ReglaPago = {
  nombre: 'pago-rechazado',
  evaluar: ({ aviso }) =>
    aviso.estado === 'rechazado'
      ? { accion: 'ignorar', motivo: 'El proveedor rechazó el pago: no entró plata y la reserva no cambia.' }
      : null,
};
