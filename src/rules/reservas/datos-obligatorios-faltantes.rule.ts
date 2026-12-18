import type { ReglaValidacion } from '../engine.js';
import { tiene, type ReservaCtx } from './contexto.js';

export const datosObligatoriosFaltantes: ReglaValidacion<ReservaCtx> = {
  nombre: 'datos-obligatorios-faltantes',
  evaluar: (ctx) => {
    const faltantes = [
      tiene(ctx, 'nombre_faltante') ? 'nombre' : null,
      tiene(ctx, 'viaje_faltante') ? 'viaje' : null,
    ].filter((campo) => campo !== null);

    return faltantes.length > 0
      ? {
          severidad: 'alta',
          motivo: `Faltan datos obligatorios (${faltantes.join(', ')}). La reserva no se cargó.`,
          bloqueaCarga: true,
        }
      : null;
  },
};
