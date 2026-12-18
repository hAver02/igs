import type { FilaReservaCruda, ReservaNormalizada } from '../domain/reserva.js';
import { encadenar, unoDe } from './core.js';
import {
  aMinusculas,
  aNumero,
  colapsarEspacios,
  estadoReserva,
  fechaDDMM,
  fechaIso,
  formatoEmail,
  positivo,
  recortar,
  requerido,
  soloDigitos,
} from './pasos.js';

/**
 * Qué se le hace a cada campo de una reserva, en orden.
 * Para agregar o sacar un paso alcanza con tocar esta lista.
 */
export const normalizadoresReserva = {
  nombre: encadenar(recortar, colapsarEspacios, requerido('nombre_faltante')),
  email: encadenar(recortar, aMinusculas, requerido('email_faltante'), formatoEmail),
  telefono: encadenar(soloDigitos, requerido('telefono_faltante')),
  viaje: encadenar(recortar, colapsarEspacios, requerido('viaje_faltante')),
  fecha: encadenar(recortar, requerido('fecha_faltante'), unoDe('fecha_invalida', fechaIso, fechaDDMM)),
  monto: encadenar(recortar, requerido('monto_faltante'), aNumero('monto_invalido'), positivo('monto_invalido')),
  estado: encadenar(recortar, aMinusculas, requerido('estado_desconocido'), estadoReserva),
};

export function normalizarReserva(cruda: FilaReservaCruda): ReservaNormalizada {
  const n = normalizadoresReserva;
  const nombre = n.nombre(cruda.nombre);
  const email = n.email(cruda.email);
  const telefono = n.telefono(cruda.telefono);
  const viaje = n.viaje(cruda.viaje);
  const fecha = n.fecha(cruda.fecha_viaje);
  const monto = n.monto(cruda.monto_usd);
  const estado = n.estado(cruda.estado);

  return {
    reservaId: cruda.reserva_id,
    nombre: nombre.valor,
    email: email.valor,
    emailOriginal: cruda.email.trim() === '' ? null : cruda.email,
    telefono: telefono.valor,
    viaje: viaje.valor,
    fechaViaje: fecha.valor,
    montoUsd: monto.valor,
    estado: estado.valor,
    problemas: [nombre, email, telefono, viaje, fecha, monto, estado].flatMap((r) => r.problemas),
    cruda,
  };
}
