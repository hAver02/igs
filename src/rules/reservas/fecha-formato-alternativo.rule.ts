import type { ReglaValidacion } from '../engine.js';
import { tiene, type ReservaCtx } from './contexto.js';

export const fechaFormatoAlternativo: ReglaValidacion<ReservaCtx> = {
  nombre: 'fecha-formato-alternativo',
  evaluar: (ctx) =>
    tiene(ctx, 'fecha_formato_alternativo')
      ? {
          severidad: 'baja',
          motivo: `Fecha en formato DD/MM/YYYY ("${ctx.reserva.cruda.fecha_viaje.trim()}"). Se interpretó como ${ctx.reserva.fechaViaje}: confirmar.`,
        }
      : null,
};
