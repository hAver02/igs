import { config } from './config/index.js';

/**
 * Detalle paso a paso por consola, para seguir qué hace el programa.
 * Se apaga con LOG_DETALLE=false en el .env. El resumen final se muestra siempre.
 */
export function detalle(linea: string): void {
  if (config.logDetalle) console.log(linea);
}
