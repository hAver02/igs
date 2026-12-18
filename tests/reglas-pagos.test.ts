import { describe, expect, it } from 'vitest';
import type { AvisoPago, ReservaParaPago } from '../src/domain/pago.js';
import { primeraQueDecide } from '../src/rules/engine.js';
import { reglasPagos, type PagoCtx } from '../src/rules/pagos/index.js';

const aviso = (cambios: Partial<AvisoPago> = {}): AvisoPago => ({
  eventoId: 'evt_x',
  reservaId: 'R-1',
  montoUsd: 2400,
  estado: 'aprobado',
  fechaEvento: '2026-12-11T10:00:00Z',
  payload: {},
  ...cambios,
});

const reserva = (cambios: Partial<ReservaParaPago> = {}): ReservaParaPago => ({
  reservaId: 'R-1',
  estado: 'pendiente_pago',
  montoUsd: 2400,
  ...cambios,
});

const decidir = (ctx: Partial<PagoCtx>) =>
  primeraQueDecide(reglasPagos, { aviso: aviso(), reserva: reserva(), totalPagado: 0, ...ctx });

describe('reglas de pagos', () => {
  it('pago aprobado por el total → registra y confirma (evt_001)', () => {
    const d = decidir({});
    expect(d?.regla).toBe('pago-completo');
    expect(d?.resultado).toEqual({ accion: 'registrar', confirma: true });
  });

  it('reserva inexistente → revisión alta (evt_006)', () => {
    const d = decidir({ reserva: null });
    expect(d?.regla).toBe('reserva-inexistente');
    expect(d?.resultado).toMatchObject({ accion: 'revision', severidad: 'alta' });
  });

  it('pago rechazado → se ignora (evt_003)', () => {
    const d = decidir({ aviso: aviso({ estado: 'rechazado' }) });
    expect(d?.regla).toBe('pago-rechazado');
    expect(d?.resultado.accion).toBe('ignorar');
  });

  it('pago pendiente → se ignora (evt_010)', () => {
    const d = decidir({ aviso: aviso({ estado: 'pendiente' }) });
    expect(d?.regla).toBe('pago-pendiente');
    expect(d?.resultado.accion).toBe('ignorar');
  });

  it('pago aprobado sobre reserva cancelada → revisión alta (evt_009)', () => {
    const d = decidir({ reserva: reserva({ estado: 'cancelada' }) });
    expect(d?.regla).toBe('reserva-cancelada');
    expect(d?.resultado).toMatchObject({ accion: 'revision', severidad: 'alta' });
  });

  it('segundo cobro sobre reserva ya confirmada → posible doble cobro (evt_008)', () => {
    const d = decidir({ reserva: reserva({ estado: 'confirmada' }), totalPagado: 2400 });
    expect(d?.regla).toBe('reserva-ya-pagada');
    expect(d?.resultado).toMatchObject({ accion: 'revision', severidad: 'alta' });
  });

  it('pago parcial → registra el pago, no confirma y avisa (evt_005)', () => {
    const d = decidir({ aviso: aviso({ montoUsd: 1200 }) });
    expect(d?.regla).toBe('pago-parcial');
    expect(d?.resultado).toMatchObject({ accion: 'registrar', confirma: false, revision: { severidad: 'baja' } });
  });

  it('segundo pago parcial que completa el saldo → confirma', () => {
    const d = decidir({ aviso: aviso({ montoUsd: 1200 }), totalPagado: 1200 });
    expect(d?.regla).toBe('pago-completo');
    expect(d?.resultado).toEqual({ accion: 'registrar', confirma: true });
  });

  it('pago mayor al saldo → revisión alta', () => {
    const d = decidir({ aviso: aviso({ montoUsd: 3000 }) });
    expect(d?.regla).toBe('monto-mayor-al-saldo');
    expect(d?.resultado.accion).toBe('revision');
  });

  it('reserva sin monto → revisión alta', () => {
    const d = decidir({ reserva: reserva({ montoUsd: null }) });
    expect(d?.regla).toBe('reserva-sin-monto');
    expect(d?.resultado.accion).toBe('revision');
  });

  it('un pago rechazado nunca confirma, aunque el monto coincida', () => {
    const d = decidir({ aviso: aviso({ estado: 'rechazado', montoUsd: 2400 }) });
    expect(d?.resultado.accion).not.toBe('registrar');
  });

  it('compara en centavos: 0.1 + 0.2 completa un saldo de 0.3', () => {
    const d = decidir({ aviso: aviso({ montoUsd: 0.2 }), reserva: reserva({ montoUsd: 0.3 }), totalPagado: 0.1 });
    expect(d?.regla).toBe('pago-completo');
  });
});
