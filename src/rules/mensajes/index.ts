import type { ReglaValidacion } from '../engine.js';
import { categoriaSensible } from './categoria-sensible.rule.js';
import { confianzaBaja } from './confianza-baja.rule.js';
import type { MensajeCtx } from './contexto.js';
import { contradiceEstadoReserva } from './contradice-estado-reserva.rule.js';
import { mensajeAmbiguo } from './mensaje-ambiguo.rule.js';
import { multiplesIntenciones } from './multiples-intenciones.rule.js';
import { mensajeSinReserva } from './reserva-inexistente.rule.js';
import { sinCategoriaClara } from './sin-categoria-clara.rule.js';

/**
 * Reglas que deciden qué mensajes mira una persona. Se evalúan TODAS (modo validación).
 *
 * La IA clasifica; estas reglas deciden. `confianza-baja` y `mensaje-ambiguo` dependen del
 * criterio del modelo; las demás son deterministas y funcionan igual con cualquier proveedor.
 *
 * Agregar una regla: crear el archivo y sumarla acá. Sacarla: borrarla de esta lista.
 */
export const reglasMensajes: readonly ReglaValidacion<MensajeCtx>[] = [
  mensajeSinReserva,
  confianzaBaja,
  sinCategoriaClara,
  mensajeAmbiguo,
  multiplesIntenciones,
  categoriaSensible,
  contradiceEstadoReserva,
];

export type { MensajeCtx } from './contexto.js';
