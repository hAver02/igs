import { describe, expect, it } from 'vitest';
import { FakeClassifier } from '../src/ai/providers/fake.classifier.js';
import type { Clasificacion } from '../src/domain/mensaje.js';
import { evaluarTodas } from '../src/rules/engine.js';
import { reglasMensajes, type MensajeCtx } from '../src/rules/mensajes/index.js';

const clasificacion = (cambios: Partial<Clasificacion> = {}): Clasificacion => ({
  categorias: ['consulta'],
  confianza: 0.95,
  motivo: 'Pregunta informativa.',
  ambiguedad: null,
  ...cambios,
});

function reglas(cambios: Partial<MensajeCtx> = {}): string[] {
  const ctx: MensajeCtx = {
    mensaje: { mensajeId: 'M-1', reservaId: 'R-1', texto: '...' },
    clasificacion: clasificacion(),
    reserva: { reservaId: 'R-1', estado: 'pendiente_pago' },
    pagos: { cantidad: 0, totalUsd: 0 },
    umbralConfianza: 0.75,
    categoriasSensibles: ['cancelacion'],
    ...cambios,
  };
  return evaluarTodas(reglasMensajes, ctx).map((e) => e.regla);
}

describe('reglas de mensajes', () => {
  it('clasificación clara y segura → no va a revisión (M-03)', () => {
    expect(reglas()).toEqual([]);
  });

  it('confianza por debajo del umbral → revisión (M-05)', () => {
    expect(reglas({ clasificacion: clasificacion({ confianza: 0.4 }) })).toEqual(['confianza-baja']);
  });

  it('confianza igual al umbral → no va a revisión', () => {
    expect(reglas({ clasificacion: clasificacion({ confianza: 0.75 }) })).toEqual([]);
  });

  it('más de una intención → revisión (M-06)', () => {
    expect(reglas({ clasificacion: clasificacion({ categorias: ['cambio_datos', 'consulta'] }) })).toEqual([
      'multiples-intenciones',
    ]);
  });

  it('cancelación → siempre revisión, aunque la IA esté segura (M-07)', () => {
    expect(reglas({ clasificacion: clasificacion({ categorias: ['cancelacion'], confianza: 0.99 }) })).toEqual([
      'categoria-sensible',
    ]);
  });

  it('problema de pago sobre reserva confirmada sin pagos → contradicción (M-09)', () => {
    const ctx: Partial<MensajeCtx> = {
      clasificacion: clasificacion({ categorias: ['problema_pago'] }),
      reserva: { reservaId: 'R-1017', estado: 'confirmada' },
    };
    expect(reglas(ctx)).toEqual(['contradice-estado-reserva']);
  });

  it('reclamo de cobro sobre reserva confirmada con un pago → contradicción (M-04)', () => {
    const ctx: Partial<MensajeCtx> = {
      clasificacion: clasificacion({ categorias: ['problema_pago'] }),
      reserva: { reservaId: 'R-1005', estado: 'confirmada' },
      pagos: { cantidad: 1, totalUsd: 3900 },
    };
    expect(reglas(ctx)).toEqual(['contradice-estado-reserva']);
  });

  it('problema de pago sobre reserva pendiente → coherente, no va a revisión (M-02)', () => {
    expect(reglas({ clasificacion: clasificacion({ categorias: ['problema_pago'] }) })).toEqual([]);
  });

  it('mensaje que se contradice → revisión aunque la categoría esté clara (M-01)', () => {
    const ctx = { clasificacion: clasificacion({ categorias: ['cambio_fecha'], ambiguedad: 'Pide un día antes pero nombra el 27.' }) };
    expect(reglas(ctx)).toEqual(['mensaje-ambiguo']);
  });

  it('categoría "otro" → revisión', () => {
    expect(reglas({ clasificacion: clasificacion({ categorias: ['otro'] }) })).toEqual(['sin-categoria-clara']);
  });

  it('mensaje de una reserva que no existe → revisión', () => {
    expect(reglas({ reserva: null })).toEqual(['reserva-inexistente']);
  });
});

describe('clasificador sin IA (palabras clave)', () => {
  const fake = new FakeClassifier();
  const clasificar = (texto: string) => fake.clasificar({ texto, viaje: null, fechaViaje: null });

  it('reconoce una cancelación', async () => {
    expect((await clasificar('Quiero cancelar.')).categorias).toEqual(['cancelacion']);
  });

  it('reconoce un problema de pago', async () => {
    expect((await clasificar('Intenté pagar con la tarjeta y me la rechazó')).categorias).toEqual(['problema_pago']);
  });

  it('lo que no reconoce queda como "otro" con confianza baja', async () => {
    const r = await clasificar('Buenas');
    expect(r.categorias).toEqual(['otro']);
    expect(r.confianza).toBeLessThan(0.75);
  });
});
