import path from 'node:path';
import { config } from '../config/index.js';
import { pool, withTransaction, type Db } from '../db/client.js';
import { buscarOCrearCliente } from '../db/repositories/clientes.repo.js';
import { obtenerEstadosGuardados, upsertReserva } from '../db/repositories/reservas.repo.js';
import { crearRevision } from '../db/repositories/revisiones.repo.js';
import { textoCrudo } from '../domain/revision.js';
import type { ReservaNormalizada } from '../domain/reserva.js';
import { normalizarReserva } from '../normalizers/reserva.normalizer.js';
import { evaluarTodas, type Evaluacion, type Hallazgo } from '../rules/engine.js';
import { reglasReservas, type ReservaCtx } from '../rules/reservas/index.js';
import { leerReservas } from '../sources/reservas.source.js';

export interface ResumenReservas {
  filasLeidas: number;
  filasRepetidas: number; // filas idénticas a una anterior: se saltean
  filasIlegibles: number;
  clientes: { creados: number; existentes: number };
  reservas: { creadas: number; actualizadas: number; sinCambios: number; noCargadas: number };
  revisiones: { nuevas: number; yaExistentes: number };
  errores: { reservaId: string; error: string }[];
}

/**
 * Punto 1 de la consigna: lee las reservas y carga los clientes en el CRM sin duplicarlos.
 * Este servicio solo ORQUESTA: leer → normalizar → aplicar reglas → guardar.
 */
export async function sincronizarReservas(): Promise<ResumenReservas> {
  const { filas, rechazadas } = await leerReservas(path.join(config.dataDir, 'reservas.csv'));

  const resumen: ResumenReservas = {
    filasLeidas: filas.length + rechazadas.length,
    filasRepetidas: 0,
    filasIlegibles: rechazadas.length,
    clientes: { creados: 0, existentes: 0 },
    reservas: { creadas: 0, actualizadas: 0, sinCambios: 0, noCargadas: 0 },
    revisiones: { nuevas: 0, yaExistentes: 0 },
    errores: [],
  };
  const clientesCreados = new Set<number>();
  const clientesExistentes = new Set<number>();
  const contarRevision = (creada: boolean) =>
    creada ? resumen.revisiones.nuevas++ : resumen.revisiones.yaExistentes++;

  // Filas que ni siquiera tienen la forma esperada (por ejemplo, sin ID).
  for (const rechazada of rechazadas) {
    const creada = await withTransaction((tx) =>
      crearRevision(tx, {
        entidadTipo: 'reserva',
        entidadId: `linea-${rechazada.linea}`,
        regla: 'fila-ilegible',
        motivo: `La línea ${rechazada.linea} de la planilla no se pudo leer: ${rechazada.motivo}. Contenido recibido: ${textoCrudo(rechazada.cruda)}`,
        severidad: 'alta',
      }),
    );
    contarRevision(creada);
  }

  const normalizadas = filas.map(normalizarReserva);
  const montosPorViaje = agruparMontosPorViaje(normalizadas);
  const yaVistas = new Map<string, string>(); // reserva_id → fila cruda (como texto)

  for (const reserva of normalizadas) {
    const huella = JSON.stringify(reserva.cruda);
    const anterior = yaVistas.get(reserva.reservaId);
    if (anterior === huella) {
      resumen.filasRepetidas++;
      continue; // fila duplicada exacta: no hay nada que hacer ni que revisar
    }
    if (anterior === undefined) yaVistas.set(reserva.reservaId, huella);

    const ctx: ReservaCtx = {
      reserva,
      montosDelViaje: montosDeOtrasReservas(montosPorViaje, reserva),
      repetidaConDatosDistintos: anterior !== undefined,
      guardada: null,
    };

    try {
      ctx.guardada = await obtenerEstadosGuardados(pool, reserva.reservaId);
      const hallazgos = evaluarTodas(reglasReservas, ctx);

      // Una transacción por fila: cliente + reserva + revisiones se guardan juntos o no se guarda nada.
      // Si una fila falla, las demás siguen.
      const resultado = await withTransaction((tx) => guardarFila(tx, reserva, hallazgos));

      if (resultado.cliente) {
        if (resultado.cliente.creado) clientesCreados.add(resultado.cliente.id);
        else if (!clientesCreados.has(resultado.cliente.id)) clientesExistentes.add(resultado.cliente.id);
      }
      if (resultado.reserva === 'creada') resumen.reservas.creadas++;
      else if (resultado.reserva === 'actualizada') resumen.reservas.actualizadas++;
      else if (resultado.reserva === 'sin_cambios') resumen.reservas.sinCambios++;
      else resumen.reservas.noCargadas++;
      resultado.revisiones.forEach(contarRevision);
    } catch (error) {
      resumen.errores.push({ reservaId: reserva.reservaId, error: error instanceof Error ? error.message : String(error) });
    }
  }

  resumen.clientes.creados = clientesCreados.size;
  resumen.clientes.existentes = clientesExistentes.size;
  return resumen;
}


async function guardarFila(tx: Db, reserva: ReservaNormalizada, hallazgos: Evaluacion<Hallazgo>[]) {
  const bloqueada = hallazgos.some((h) => h.resultado.bloqueaCarga);
  let cliente: { id: number; creado: boolean } | null = null;
  let resultadoReserva: 'creada' | 'actualizada' | 'sin_cambios' | 'no_cargada' = 'no_cargada';

  if (!bloqueada) {
    // Las reglas de bloqueo garantizan estos datos. Si alguien las saca, la fila
    // falla con un error claro en vez de guardar basura.
    if (reserva.nombre === null || reserva.viaje === null) {
      throw new Error('Faltan nombre o viaje y ninguna regla bloqueó la carga');
    }

    cliente = await buscarOCrearCliente(tx, {
      nombre: reserva.nombre,
      email: reserva.email,
      emailOriginal: reserva.emailOriginal,
      telefono: reserva.telefono,
    });

    resultadoReserva = await upsertReserva(tx, {
      reservaId: reserva.reservaId,
      clienteId: cliente.id,
      viaje: reserva.viaje,
      fechaViaje: reserva.fechaViaje,
      montoUsd: reserva.montoUsd,
      estadoInicial: reserva.estado ?? 'pendiente_pago', // estado desconocido → la opción segura
      datosOrigen: reserva.cruda,
    });
  }

  const revisiones: boolean[] = [];
  for (const { regla, resultado } of hallazgos) {
    revisiones.push(
      await crearRevision(tx, {
        entidadTipo: 'reserva',
        entidadId: reserva.reservaId,
        regla,
        motivo: resultado.motivo,
        severidad: resultado.severidad,
      }),
    );
  }

  return { cliente, reserva: resultadoReserva, revisiones };
}

// ---------- Ayudas para la sugerencia de monto ----------------------------------

type MontosPorViaje = Map<string, { reservaId: string; monto: number }[]>;

function agruparMontosPorViaje(reservas: ReservaNormalizada[]): MontosPorViaje {
  const mapa: MontosPorViaje = new Map();
  for (const r of reservas) {
    if (r.viaje === null || r.montoUsd === null) continue;
    const lista = mapa.get(r.viaje) ?? [];
    lista.push({ reservaId: r.reservaId, monto: r.montoUsd });
    mapa.set(r.viaje, lista);
  }
  return mapa;
}

function montosDeOtrasReservas(mapa: MontosPorViaje, reserva: ReservaNormalizada): number[] {
  if (reserva.viaje === null) return [];
  const otras = (mapa.get(reserva.viaje) ?? []).filter((m) => m.reservaId !== reserva.reservaId);
  return [...new Set(otras.map((m) => m.monto))].sort((a, b) => a - b);
}

