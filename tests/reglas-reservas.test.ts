import { describe, expect, it } from 'vitest';
import type { FilaReservaCruda } from '../src/domain/reserva.js';
import { normalizarReserva } from '../src/normalizers/reserva.normalizer.js';
import { evaluarTodas } from '../src/rules/engine.js';
import { reglasReservas, type ReservaCtx } from '../src/rules/reservas/index.js';

const filaValida: FilaReservaCruda = {
  reserva_id: 'R-1',
  nombre: 'Ana Pérez',
  email: 'ana@example.com',
  telefono: '+54 9 11 5555-0000',
  viaje: 'Gran Premio de Mónaco F1 2027',
  fecha_viaje: '2027-05-23',
  monto_usd: '5800',
  estado: 'confirmada',
};

function evaluar(cambios: Partial<FilaReservaCruda>, extra: Partial<ReservaCtx> = {}) {
  const ctx: ReservaCtx = {
    reserva: normalizarReserva({ ...filaValida, ...cambios }),
    montosDelViaje: [],
    repetidaConDatosDistintos: false,
    guardada: null,
    ...extra,
  };
  return evaluarTodas(reglasReservas, ctx);
}

const reglas = (evaluaciones: ReturnType<typeof evaluar>) => evaluaciones.map((e) => e.regla);

describe('reglas de reservas', () => {
  it('una fila correcta no genera revisiones', () => {
    expect(evaluar({})).toEqual([]);
  });

  it('email faltante → alta, no bloquea (R-1006)', () => {
    const [hallazgo] = evaluar({ email: '' });
    expect(hallazgo?.regla).toBe('email-faltante');
    expect(hallazgo?.resultado.severidad).toBe('alta');
    expect(hallazgo?.resultado.bloqueaCarga).toBeUndefined();
  });

  it('email inválido → alta y muestra el valor original (R-1014)', () => {
    const [hallazgo] = evaluar({ email: 'federico.castro@gmail' });
    expect(hallazgo?.regla).toBe('email-invalido');
    expect(hallazgo?.resultado.motivo).toContain('federico.castro@gmail');
  });

  it('sin email ni teléfono → bloquea la carga, sin alertas redundantes', () => {
    const evaluaciones = evaluar({ email: '', telefono: '' });
    expect(reglas(evaluaciones)).toEqual(['cliente-no-identificable']);
    expect(evaluaciones[0]?.resultado.bloqueaCarga).toBe(true);
  });

  it('monto faltante → alta, con la pista de otras reservas del viaje (R-1016)', () => {
    const [hallazgo] = evaluar({ monto_usd: '' }, { montosDelViaje: [5800] });
    expect(hallazgo?.regla).toBe('monto-faltante');
    expect(hallazgo?.resultado.motivo).toContain('USD 5800');
  });

  it('monto negativo → alta (R-1008)', () => {
    const [hallazgo] = evaluar({ monto_usd: '-6100' });
    expect(hallazgo?.regla).toBe('monto-invalido');
    expect(hallazgo?.resultado.severidad).toBe('alta');
  });

  it('fecha DD/MM/YYYY → baja (R-1009)', () => {
    const [hallazgo] = evaluar({ fecha_viaje: '23/05/2027' });
    expect(hallazgo?.regla).toBe('fecha-formato-alternativo');
    expect(hallazgo?.resultado.severidad).toBe('baja');
  });

  it('estado desconocido → alta', () => {
    expect(reglas(evaluar({ estado: 'confirmado' }))).toEqual(['estado-desconocido']);
  });

  it('mismo ID con datos distintos → bloquea', () => {
    const evaluaciones = evaluar({}, { repetidaConDatosDistintos: true });
    expect(reglas(evaluaciones)).toEqual(['reserva-repetida-con-datos-distintos']);
    expect(evaluaciones[0]?.resultado.bloqueaCarga).toBe(true);
  });

  it('la planilla cancela una reserva ya cargada → revisión alta', () => {
    const evaluaciones = evaluar(
      { estado: 'cancelada' },
      { guardada: { estadoPlanilla: 'confirmada', estadoSistema: 'confirmada' } },
    );
    expect(reglas(evaluaciones)).toEqual(['estado-cambio-en-planilla']);
    expect(evaluaciones[0]?.resultado.severidad).toBe('alta');
  });

  it('reserva confirmada por un pago: la planilla sigue diciendo pendiente → no es un cambio', () => {
    const evaluaciones = evaluar(
      { estado: 'pendiente_pago' },
      { guardada: { estadoPlanilla: 'pendiente_pago', estadoSistema: 'confirmada' } },
    );
    expect(evaluaciones).toEqual([]);
  });

  it('una fila puede tener varios problemas a la vez', () => {
    expect(reglas(evaluar({ email: '', monto_usd: '' }))).toEqual(['email-faltante', 'monto-faltante']);
  });
});
