import type { ReglaValidacion } from '../engine.js';
import { sugerenciaMonto, tiene, type ReservaCtx } from './contexto.js';

export const montoInvalido: ReglaValidacion<ReservaCtx> = {
  nombre: 'monto-invalido',
  evaluar: (ctx) =>
    tiene(ctx, 'monto_invalido')
      ? {
          severidad: 'alta',
          motivo: `Monto inválido: "${ctx.reserva.cruda.monto_usd}" (tiene que ser un número mayor a 0).${sugerenciaMonto(ctx)}`,
        }
      : null,
};
