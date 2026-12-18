import type { ReglaValidacion } from '../engine.js';
import type { ReservaCtx } from './contexto.js';

const limpiar = (estado: string) => estado.trim().toLowerCase();

// El estado de una reserva solo lo cambian los pagos: la planilla no lo pisa.
// Pero si alguien lo cambia a mano en la planilla (por ejemplo, cancela una reserva),
// eso no puede pasar en silencio: lo decide una persona.
//
// Se compara contra lo que la planilla decía ANTES, no contra el estado del sistema:
// una reserva confirmada por un pago sigue figurando "pendiente_pago" en la planilla,
// y eso no es un cambio.
export const estadoCambioEnPlanilla: ReglaValidacion<ReservaCtx> = {
  nombre: 'estado-cambio-en-planilla',
  evaluar: ({ reserva, guardada }) => {
    if (guardada === null) return null;
    const antes = limpiar(guardada.estadoPlanilla);
    const ahora = limpiar(reserva.cruda.estado);
    if (antes === ahora) return null;
    return {
      severidad: 'alta',
      motivo: `La planilla cambió el estado de "${antes}" a "${ahora}". En el sistema la reserva figura "${guardada.estadoSistema}" y no se modificó: confirmar si corresponde aplicar el cambio.`,
    };
  },
};
