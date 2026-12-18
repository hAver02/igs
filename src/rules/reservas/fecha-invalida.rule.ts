import type { ReglaValidacion } from '../engine.js';
import { tiene, type ReservaCtx } from './contexto.js';

export const fechaInvalida: ReglaValidacion<ReservaCtx> = {
  nombre: 'fecha-invalida',
  evaluar: (ctx) => {
    if (tiene(ctx, 'fecha_faltante')) {
      return { severidad: 'alta', motivo: 'La reserva no tiene fecha de viaje.' };
    }
    if (tiene(ctx, 'fecha_invalida')) {
      return {
        severidad: 'alta',
        motivo: `No se pudo interpretar la fecha de viaje: "${ctx.reserva.cruda.fecha_viaje}".`,
      };
    }
    return null;
  },
};
