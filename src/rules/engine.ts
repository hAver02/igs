import type { Severidad } from '../domain/revision.js';

/**
 * Una regla de negocio: recibe un contexto y devuelve un resultado,
 * o `null` si no le corresponde opinar. No conoce la base de datos ni la IA.
 */
export interface Regla<Ctx, R> {
  nombre: string;
  evaluar(ctx: Ctx): R | null;
}

/** Resultado de una regla de validación: algo que tiene que mirar una persona. */
export interface Hallazgo {
  severidad: Severidad;
  motivo: string;
  /** Si es true, el dato no se puede cargar hasta que alguien lo resuelva. */
  bloqueaCarga?: boolean;
}

export type ReglaValidacion<Ctx> = Regla<Ctx, Hallazgo>;

export interface Evaluacion<R> {
  regla: string;
  resultado: R;
}

/**
 * Modo VALIDACIÓN: corre todas las reglas y junta todo lo que encontraron.
 * (Un dato puede tener varios problemas a la vez.)
 */
export function evaluarTodas<Ctx, R>(reglas: readonly Regla<Ctx, R>[], ctx: Ctx): Evaluacion<R>[] {
  const evaluaciones: Evaluacion<R>[] = [];
  for (const regla of reglas) {
    const resultado = regla.evaluar(ctx);
    if (resultado !== null) evaluaciones.push({ regla: regla.nombre, resultado });
  }
  return evaluaciones;
}

/**
 * Modo DECISIÓN: corre las reglas en orden y se queda con la primera que decide.
 * (El orden de la lista importa.)
 */
export function primeraQueDecide<Ctx, R>(reglas: readonly Regla<Ctx, R>[], ctx: Ctx): Evaluacion<R> | null {
  for (const regla of reglas) {
    const resultado = regla.evaluar(ctx);
    if (resultado !== null) return { regla: regla.nombre, resultado };
  }
  return null;
}
