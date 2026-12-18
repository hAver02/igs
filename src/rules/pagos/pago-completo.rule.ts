import { aCentavos } from '../../domain/pago.js';
import { saldoEnCentavos, type ReglaPago } from './contexto.js';

// El caso feliz: pago aprobado que cubre exactamente el saldo de una reserva pendiente.
export const pagoCompleto: ReglaPago = {
  nombre: 'pago-completo',
  evaluar: (ctx) =>
    ctx.aviso.estado === 'aprobado' &&
    ctx.reserva?.estado === 'pendiente_pago' &&
    saldoEnCentavos(ctx) === aCentavos(ctx.aviso.montoUsd)
      ? { accion: 'registrar', confirma: true }
      : null,
};
