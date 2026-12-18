import { usd, type ReglaPago } from './contexto.js';

// El caso de dos cobros con evento_id DISTINTO sobre la misma reserva.
// (El mismo evento repetido no llega hasta acá: lo frena la base de datos antes.)
export const reservaYaPagada: ReglaPago = {
  nombre: 'reserva-ya-pagada',
  evaluar: ({ aviso, reserva, totalPagado }) => {
    if (reserva?.estado !== 'confirmada') return null;
    const antecedente =
      totalPagado > 0
        ? `ya tiene pagos registrados por ${usd(totalPagado)}`
        : 'figura confirmada en la planilla';
    return {
      accion: 'revision',
      severidad: 'alta',
      motivo: `Pago aprobado de ${usd(aviso.montoUsd)} sobre una reserva que ${antecedente}: posible doble cobro.`,
    };
  },
};
