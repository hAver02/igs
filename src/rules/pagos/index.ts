import type { ReglaPago } from './contexto.js';
import { montoMayorAlSaldo } from './monto-mayor-al-saldo.rule.js';
import { pagoCompleto } from './pago-completo.rule.js';
import { pagoParcial } from './pago-parcial.rule.js';
import { pagoPendiente } from './pago-pendiente.rule.js';
import { pagoRechazado } from './pago-rechazado.rule.js';
import { reservaCancelada } from './reserva-cancelada.rule.js';
import { reservaInexistente } from './reserva-inexistente.rule.js';
import { reservaSinMonto } from './reserva-sin-monto.rule.js';
import { reservaYaPagada } from './reserva-ya-pagada.rule.js';

/**
 * Reglas activas para los avisos de pago. Modo DECISIÓN: se evalúan en este orden
 * y gana la primera que decide, así que EL ORDEN IMPORTA.
 * Si ninguna decide, el aviso va a revisión (ante la duda, no se confirma nada).
 *
 * Agregar una regla: crear el archivo y ubicarla en la lista. Sacarla: borrarla de acá.
 */
export const reglasPagos: readonly ReglaPago[] = [
  reservaInexistente, //   no hay contra qué aplicar el pago
  pagoRechazado, //        no entró plata
  pagoPendiente, //        todavía no entró plata
  reservaCancelada, //     entró plata donde no debía
  reservaYaPagada, //      posible doble cobro
  reservaSinMonto, //      no se puede comparar
  montoMayorAlSaldo, //    pagó de más
  pagoParcial, //          pagó de menos: se registra y se avisa
  pagoCompleto, //         caso feliz: se registra y se confirma
];

export type { DecisionPago, PagoCtx, ReglaPago } from './contexto.js';
