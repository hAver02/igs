import type { ReglaValidacion } from '../engine.js';
import type { ReservaCtx } from './contexto.js';

export const clienteNoIdentificable: ReglaValidacion<ReservaCtx> = {
  nombre: 'cliente-no-identificable',
  evaluar: ({ reserva }) =>
    reserva.email === null && reserva.telefono === null
      ? {
          severidad: 'alta',
          motivo: 'Sin email válido ni teléfono: no se puede identificar al cliente. La reserva no se cargó.',
          bloqueaCarga: true,
        }
      : null,
};
