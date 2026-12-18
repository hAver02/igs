import { aCentavos } from '../../domain/pago.js';
import { saldoEnCentavos, usd, type ReglaPago } from './contexto.js';

export const montoMayorAlSaldo: ReglaPago = {
  nombre: 'monto-mayor-al-saldo',
  evaluar: (ctx) => {
    const saldo = saldoEnCentavos(ctx);
    if (saldo === null || aCentavos(ctx.aviso.montoUsd) <= saldo) return null;
    return {
      accion: 'revision',
      severidad: 'alta',
      motivo: `Pago aprobado de ${usd(ctx.aviso.montoUsd)}, mayor al saldo pendiente de la reserva (${usd(saldo / 100)}).`,
    };
  },
};
