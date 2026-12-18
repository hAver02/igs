import type { ReglaValidacion } from '../engine.js';
import { tiene, type ReservaCtx } from './contexto.js';

export const telefonoFaltante: ReglaValidacion<ReservaCtx> = {
  nombre: 'telefono-faltante',
  evaluar: (ctx) =>
    tiene(ctx, 'telefono_faltante') && ctx.reserva.email !== null
      ? { severidad: 'baja', motivo: 'La reserva no tiene teléfono de contacto.' }
      : null,
};
