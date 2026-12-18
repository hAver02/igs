import { describe, expect, it } from 'vitest';
import type { FilaReservaCruda } from '../src/domain/reserva.js';
import { normalizadoresReserva as n, normalizarReserva } from '../src/normalizers/reserva.normalizer.js';

describe('email', () => {
  it('pasa a minúsculas y saca espacios (R-1005)', () => {
    expect(n.email('Lucas.Fernandez@Gmail.com ')).toEqual({ valor: 'lucas.fernandez@gmail.com', problemas: [] });
  });
  it('vacío → email_faltante (R-1006)', () => {
    expect(n.email('')).toEqual({ valor: null, problemas: ['email_faltante'] });
  });
  it('sin dominio completo → email_invalido (R-1014)', () => {
    expect(n.email('federico.castro@gmail')).toEqual({ valor: null, problemas: ['email_invalido'] });
  });
});

describe('teléfono', () => {
  it('deja solo los dígitos', () => {
    expect(n.telefono('+54 9 11 5555-1201').valor).toBe('5491155551201');
  });
});

describe('fecha', () => {
  it('acepta YYYY-MM-DD sin problemas', () => {
    expect(n.fecha('2027-05-29')).toEqual({ valor: '2027-05-29', problemas: [] });
  });
  it('acepta DD/MM/YYYY pero lo anota (R-1009)', () => {
    expect(n.fecha('23/05/2027')).toEqual({ valor: '2027-05-23', problemas: ['fecha_formato_alternativo'] });
  });
  it('rechaza fechas que no existen', () => {
    expect(n.fecha('2027-02-31')).toEqual({ valor: null, problemas: ['fecha_invalida'] });
  });
  it('rechaza texto que no es una fecha', () => {
    expect(n.fecha('mañana')).toEqual({ valor: null, problemas: ['fecha_invalida'] });
  });
});

describe('monto', () => {
  it('convierte a número', () => {
    expect(n.monto('4200')).toEqual({ valor: 4200, problemas: [] });
  });
  it('negativo → monto_invalido (R-1008)', () => {
    expect(n.monto('-6100')).toEqual({ valor: null, problemas: ['monto_invalido'] });
  });
  it('vacío → monto_faltante (R-1016)', () => {
    expect(n.monto('')).toEqual({ valor: null, problemas: ['monto_faltante'] });
  });
});

describe('estado', () => {
  it('acepta los estados del enum', () => {
    expect(n.estado('confirmada').valor).toBe('confirmada');
  });
  it('cualquier otro valor → estado_desconocido', () => {
    expect(n.estado('confirmado')).toEqual({ valor: null, problemas: ['estado_desconocido'] });
  });
});

describe('normalizarReserva', () => {
  const fila: FilaReservaCruda = {
    reserva_id: 'R-1005',
    nombre: 'lucas  fernandez',
    email: 'Lucas.Fernandez@Gmail.com ',
    telefono: '+54 9 11 5555-1201',
    viaje: 'Final NBA 2027 - Partido 1',
    fecha_viaje: '2027-06-04',
    monto_usd: '3900',
    estado: 'pendiente_pago',
  };

  it('limpia todos los campos y conserva la fila original', () => {
    const r = normalizarReserva(fila);
    expect(r).toMatchObject({
      reservaId: 'R-1005',
      nombre: 'lucas fernandez',
      email: 'lucas.fernandez@gmail.com',
      emailOriginal: 'Lucas.Fernandez@Gmail.com ',
      telefono: '5491155551201',
      fechaViaje: '2027-06-04',
      montoUsd: 3900,
      estado: 'pendiente_pago',
      problemas: [],
    });
    expect(r.cruda).toBe(fila);
  });

  it('junta los problemas de todos los campos', () => {
    const r = normalizarReserva({ ...fila, email: '', monto_usd: '-1' });
    expect(r.problemas).toEqual(['email_faltante', 'monto_invalido']);
  });
});
