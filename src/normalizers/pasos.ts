import type { CodigoProblema } from '../domain/problemas.js';
import { ESTADOS_RESERVA, type EstadoReserva } from '../domain/reserva.js';
import { falla, ok, type Paso } from './core.js';

// Catálogo de pasos reutilizables. Cada uno hace UNA cosa.

// ---------- Texto -------------------------------------------------------------
export const recortar: Paso<string, string> = (v) => ok(v.trim());
export const colapsarEspacios: Paso<string, string> = (v) => ok(v.replace(/\s+/g, ' '));
export const aMinusculas: Paso<string, string> = (v) => ok(v.toLowerCase());
export const soloDigitos: Paso<string, string> = (v) => ok(v.replace(/\D/g, ''));

/** Corta la cadena si el valor está vacío. */
export const requerido =
  (problema: CodigoProblema): Paso<string, string> =>
  (v) =>
    v === '' ? falla(problema) : ok(v);

// ---------- Email ---------------------------------------------------------------
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const formatoEmail: Paso<string, string> = (v) => (EMAIL.test(v) ? ok(v) : falla('email_invalido'));

// ---------- Fechas (salida siempre 'YYYY-MM-DD') --------------------------------
function fechaReal(anio: number, mes: number, dia: number): string | null {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  const existe = fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
  return existe ? fecha.toISOString().slice(0, 10) : null; // descarta 31/02, etc.
}

export const fechaIso: Paso<string, string> = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  const fecha = m ? fechaReal(Number(m[1]), Number(m[2]), Number(m[3])) : null;
  return fecha ? ok(fecha) : falla();
};

/** DD/MM/YYYY (formato argentino). Se acepta, pero se anota para que alguien lo confirme. */
export const fechaDDMM: Paso<string, string> = (v) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  const fecha = m ? fechaReal(Number(m[3]), Number(m[2]), Number(m[1])) : null;
  return fecha ? ok(fecha, 'fecha_formato_alternativo') : falla();
};

// ---------- Números -------------------------------------------------------------
export const aNumero =
  (problema: CodigoProblema): Paso<string, number> =>
  (v) =>
    /^-?\d+(\.\d{1,2})?$/.test(v) ? ok(Number(v)) : falla(problema);

export const positivo =
  (problema: CodigoProblema): Paso<number, number> =>
  (v) =>
    v > 0 ? ok(v) : falla(problema);

// ---------- Estado ---------------------------------------------------------------
export const estadoReserva: Paso<string, EstadoReserva> = (v) =>
  (ESTADOS_RESERVA as readonly string[]).includes(v) ? ok(v as EstadoReserva) : falla('estado_desconocido');
