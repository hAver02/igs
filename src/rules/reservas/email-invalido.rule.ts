import type { ReglaValidacion } from '../engine.js';
import { tiene, type ReservaCtx } from './contexto.js';

// No se corrige automáticamente: un email equivocado en el CRM es mandarle
// la información del viaje a otra persona.
export const emailInvalido: ReglaValidacion<ReservaCtx> = {
  nombre: 'email-invalido',
  evaluar: (ctx) =>
    tiene(ctx, 'email_invalido') && ctx.reserva.telefono !== null
      ? {
          severidad: 'alta',
          motivo: `Email con formato inválido: "${ctx.reserva.emailOriginal}". El cliente se identificó por teléfono.`,
        }
      : null,
};
