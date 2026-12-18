import type { ReglaValidacion } from '../engine.js';
import { tiene, type ReservaCtx } from './contexto.js';

// La reserva se carga igual como `pendiente_pago`: es la opción segura,
// porque nunca se da por confirmado algo que no sabemos si está pago.
export const estadoDesconocido: ReglaValidacion<ReservaCtx> = {
  nombre: 'estado-desconocido',
  evaluar: (ctx) =>
    tiene(ctx, 'estado_desconocido')
      ? {
          severidad: 'alta',
          motivo: `Estado no reconocido en la planilla: "${ctx.reserva.cruda.estado}". Se cargó como pendiente_pago.`,
        }
      : null,
};
