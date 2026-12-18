import type { ReglaPago } from './contexto.js';

export const pagoPendiente: ReglaPago = {
  nombre: 'pago-pendiente',
  evaluar: ({ aviso }) =>
    aviso.estado === 'pendiente'
      ? { accion: 'ignorar', motivo: 'El pago todavía está pendiente en el proveedor: se espera el aviso definitivo.' }
      : null,
};
