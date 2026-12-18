import { aCentavos } from '../../domain/pago.js';
import { saldoEnCentavos, usd, type ReglaPago } from './contexto.js';

// La plata entró de verdad, así que el pago se registra. La reserva sigue pendiente
// y alguien confirma si es una seña o un error. Si después llega otro pago que
// completa el saldo, la reserva se confirma sola (regla `pago-completo`).
export const pagoParcial: ReglaPago = {
  nombre: 'pago-parcial',
  evaluar: (ctx) => {
    const saldo = saldoEnCentavos(ctx);
    const pago = aCentavos(ctx.aviso.montoUsd);
    if (saldo === null || pago >= saldo) return null;
    return {
      accion: 'registrar',
      confirma: false,
      revision: {
        severidad: 'baja',
        motivo: `Pago parcial: entraron ${usd(ctx.aviso.montoUsd)} y el saldo era ${usd(saldo / 100)}. Quedan ${usd((saldo - pago) / 100)} por cobrar. La reserva sigue pendiente.`,
      },
    };
  },
};
