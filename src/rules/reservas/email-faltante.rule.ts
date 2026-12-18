import type { ReglaValidacion } from '../engine.js';
import { tiene, type ReservaCtx } from './contexto.js';

// Alta: el email es la clave del CRM y el canal por el que se envían vouchers e información del viaje.
export const emailFaltante: ReglaValidacion<ReservaCtx> = {
  nombre: 'email-faltante',
  evaluar: (ctx) =>
    tiene(ctx, 'email_faltante') && ctx.reserva.telefono !== null
      ? { severidad: 'alta', motivo: 'La reserva no tiene email. El cliente se identificó por teléfono.' }
      : null,
};
