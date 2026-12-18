import type { ReglaValidacion } from '../engine.js';
import { sugerenciaMonto, tiene, type ReservaCtx } from './contexto.js';

export const montoFaltante: ReglaValidacion<ReservaCtx> = {
  nombre: 'monto-faltante',
  evaluar: (ctx) =>
    tiene(ctx, 'monto_faltante')
      ? { severidad: 'alta', motivo: `La reserva no tiene monto.${sugerenciaMonto(ctx)}` }
      : null,
};
