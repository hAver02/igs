import type { CodigoProblema } from '../domain/problemas.js';

/** Lo que devuelve un paso: el valor limpio (o null si no se pudo) y los problemas que anotó. */
export interface Resultado<T> {
  valor: T | null;
  problemas: CodigoProblema[];
}

/** Un paso de limpieza: función pura que recibe un valor y devuelve otro. */
export type Paso<E, S> = (entrada: E) => Resultado<S>;

export const ok = <T>(valor: T, ...problemas: CodigoProblema[]): Resultado<T> => ({ valor, problemas });
export const falla = (...problemas: CodigoProblema[]): Resultado<never> => ({ valor: null, problemas });

/**
 * Encadena pasos: la salida de uno es la entrada del siguiente.
 * Si un paso devuelve null, se corta ahí. Los problemas se acumulan.
 * Agregar o sacar un paso es agregar o sacar un argumento.
 */
export function encadenar<A, B>(p1: Paso<A, B>): Paso<A, B>;
export function encadenar<A, B, C>(p1: Paso<A, B>, p2: Paso<B, C>): Paso<A, C>;
export function encadenar<A, B, C, D>(p1: Paso<A, B>, p2: Paso<B, C>, p3: Paso<C, D>): Paso<A, D>;
export function encadenar<A, B, C, D, E>(
  p1: Paso<A, B>,
  p2: Paso<B, C>,
  p3: Paso<C, D>,
  p4: Paso<D, E>,
): Paso<A, E>;
export function encadenar<A, B, C, D, E, F>(
  p1: Paso<A, B>,
  p2: Paso<B, C>,
  p3: Paso<C, D>,
  p4: Paso<D, E>,
  p5: Paso<E, F>,
): Paso<A, F>;
export function encadenar(...pasos: Paso<unknown, unknown>[]): Paso<unknown, unknown> {
  return (entrada) => {
    let valor: unknown = entrada;
    const problemas: CodigoProblema[] = [];
    for (const paso of pasos) {
      const resultado = paso(valor);
      problemas.push(...resultado.problemas);
      if (resultado.valor === null) return { valor: null, problemas };
      valor = resultado.valor;
    }
    return { valor, problemas };
  };
}

/**
 * Prueba alternativas en orden y se queda con la primera que funcione.
 * Si ninguna funciona, anota `problemaSiNinguna`.
 */
export function unoDe<E, S>(problemaSiNinguna: CodigoProblema, ...alternativas: Paso<E, S>[]): Paso<E, S> {
  return (entrada) => {
    for (const alternativa of alternativas) {
      const resultado = alternativa(entrada);
      if (resultado.valor !== null) return resultado;
    }
    return falla(problemaSiNinguna);
  };
}
