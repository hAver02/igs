import type { ReglaValidacion } from '../engine.js';
import { clienteNoIdentificable } from './cliente-no-identificable.rule.js';
import type { ReservaCtx } from './contexto.js';
import { datosObligatoriosFaltantes } from './datos-obligatorios-faltantes.rule.js';
import { emailFaltante } from './email-faltante.rule.js';
import { emailInvalido } from './email-invalido.rule.js';
import { estadoCambioEnPlanilla } from './estado-cambio-en-planilla.rule.js';
import { estadoDesconocido } from './estado-desconocido.rule.js';
import { fechaFormatoAlternativo } from './fecha-formato-alternativo.rule.js';
import { fechaInvalida } from './fecha-invalida.rule.js';
import { montoFaltante } from './monto-faltante.rule.js';
import { montoInvalido } from './monto-invalido.rule.js';
import { reservaRepetidaDistinta } from './reserva-repetida-distinta.rule.js';
import { telefonoFaltante } from './telefono-faltante.rule.js';

/**
 * Reglas activas para las reservas. Se evalúan TODAS (modo validación).
 * Agregar una regla: crear el archivo y sumarla acá. Sacarla: borrarla de esta lista.
 */
export const reglasReservas: readonly ReglaValidacion<ReservaCtx>[] = [
  reservaRepetidaDistinta,
  clienteNoIdentificable,
  datosObligatoriosFaltantes,
  emailFaltante,
  emailInvalido,
  telefonoFaltante,
  montoFaltante,
  montoInvalido,
  fechaInvalida,
  fechaFormatoAlternativo,
  estadoDesconocido,
  estadoCambioEnPlanilla,
];

export type { ReservaCtx } from './contexto.js';
