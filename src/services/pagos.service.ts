import path from 'node:path';
import { config } from '../config/index.js';
import { withTransaction, type Db } from '../db/client.js';
import { marcarAvisoProcesado, registrarAviso } from '../db/repositories/avisos.repo.js';
import { registrarPago, totalPagado } from '../db/repositories/pagos.repo.js';
import { confirmarReserva, obtenerReservaParaPago } from '../db/repositories/reservas.repo.js';
import { crearRevision } from '../db/repositories/revisiones.repo.js';
import type { AvisoPago, ResultadoAviso } from '../domain/pago.js';
import { textoCrudo } from '../domain/revision.js';
import { primeraQueDecide, type Evaluacion } from '../rules/engine.js';
import { reglasPagos, type DecisionPago, type PagoCtx } from '../rules/pagos/index.js';
import { detalle } from '../logger.js';
import { leerAvisos } from '../sources/avisos.source.js';

export interface ResumenPagos {
  avisosLeidos: number;
  avisosIlegibles: number;
  yaProcesados: number; // eventos que ya habían entrado: se saltean
  procesados: { aplicados: number; aRevision: number; ignorados: number };
  pagosRegistrados: number;
  reservasConfirmadas: number;
  revisiones: { nuevas: number; yaExistentes: number };
  errores: { eventoId: string; error: string }[];
}

/** Si ninguna regla decide, el aviso va a revisión: ante la duda, no se confirma nada. */
const SIN_REGLA: Evaluacion<DecisionPago> = {
  regla: 'sin-regla-aplicable',
  resultado: { accion: 'revision', severidad: 'alta', motivo: 'Ninguna regla supo qué hacer con este aviso de pago.' },
};

/**
 * Punto 2 de la consigna: procesa los avisos de pago y actualiza las reservas.
 * Ningún pago se registra dos veces y todo lo que no cierra queda para revisión humana.
 */
export async function sincronizarPagos(): Promise<ResumenPagos> {
  const { avisos, rechazados } = await leerAvisos(path.join(config.dataDir, 'avisos_de_pago.json'));

  const resumen: ResumenPagos = {
    avisosLeidos: avisos.length + rechazados.length,
    avisosIlegibles: rechazados.length,
    yaProcesados: 0,
    procesados: { aplicados: 0, aRevision: 0, ignorados: 0 },
    pagosRegistrados: 0,
    reservasConfirmadas: 0,
    revisiones: { nuevas: 0, yaExistentes: 0 },
    errores: [],
  };
  const contarRevision = (creada: boolean) =>
    creada ? resumen.revisiones.nuevas++ : resumen.revisiones.yaExistentes++;

  // Avisos que no tienen la forma esperada (sin ID, monto no numérico, estado desconocido...).
  for (const rechazado of rechazados) {
    const creada = await withTransaction((tx) =>
      crearRevision(tx, {
        entidadTipo: 'aviso_pago',
        entidadId: rechazado.referencia,
        regla: 'aviso-ilegible',
        motivo: `No se pudo leer el aviso de pago: ${rechazado.motivo}. Contenido recibido: ${textoCrudo(rechazado.crudo)}`,
        severidad: 'alta',
      }),
    );
    contarRevision(creada);
  }

  // Se procesan por fecha del evento (no por el orden del archivo), así el resultado
  // no depende de cómo venga ordenado el JSON.
  const enOrden = [...avisos].sort(
    (a, b) => a.fechaEvento.localeCompare(b.fechaEvento) || a.eventoId.localeCompare(b.eventoId),
  );

  detalle(`\nPAGOS · ${enOrden.length} avisos, por fecha. Cada uno se intenta insertar por su evento_id:`);
  detalle('si la base ya lo tiene, no lo inserta y el aviso se saltea sin registrar ningún pago.\n');

  for (const aviso of enOrden) {
    try {
      // Una transacción por aviso: registrar el aviso y procesarlo es todo o nada.
      // Si algo falla, se deshace también el registro y el aviso se reintenta en la próxima corrida.
      const r = await withTransaction((tx) => procesarAviso(tx, aviso));
      detalle(describir(aviso, r));

      if (r.yaProcesado) resumen.yaProcesados++;
      else if (r.resultado === 'aplicado') resumen.procesados.aplicados++;
      else if (r.resultado === 'revision') resumen.procesados.aRevision++;
      else resumen.procesados.ignorados++;

      if (r.pagoRegistrado) resumen.pagosRegistrados++;
      if (r.reservaConfirmada) resumen.reservasConfirmadas++;
      r.revisiones.forEach(contarRevision);
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : String(error);
      resumen.errores.push({ eventoId: aviso.eventoId, error: mensaje });
      detalle(`${encabezado(aviso)}  →  ERROR, se deshizo todo y se reintenta en la próxima corrida: ${mensaje}`);
    }
  }

  return resumen;
}

interface ResultadoProceso {
  yaProcesado: boolean;
  resultado: ResultadoAviso | null;
  regla: string | null;
  pagoRegistrado: boolean;
  reservaConfirmada: boolean;
  revisiones: boolean[];
}

async function procesarAviso(tx: Db, aviso: AvisoPago): Promise<ResultadoProceso> {
  const r: ResultadoProceso = {
    yaProcesado: false,
    resultado: null,
    regla: null,
    pagoRegistrado: false,
    reservaConfirmada: false,
    revisiones: [],
  };
  const aRevision = async (regla: string, severidad: 'baja' | 'alta', motivo: string) => {
    r.revisiones.push(
      await crearRevision(tx, { entidadTipo: 'aviso_pago', entidadId: aviso.eventoId, regla, motivo, severidad }),
    );
  };

  // ── 1. IDEMPOTENCIA ─────────────────────────────────────────────────────────
  // Si este evento_id ya entró alguna vez, la base no lo inserta y cortamos acá.
  // Nada de lo que sigue (registrar el pago, confirmar la reserva) se ejecuta dos veces.
  const registro = await registrarAviso(tx, aviso);
  if (registro !== 'nuevo') {
    r.yaProcesado = true;
    if (registro === 'repetido_distinto') {
      await aRevision(
        'evento-repetido-con-datos-distintos',
        'alta',
        `El evento ${aviso.eventoId} llegó otra vez con datos distintos a los ya procesados. Se conservó el primero.`,
      );
    }
    return r;
  }

  // ── 2. BLOQUEAR LA RESERVA ──────────────────────────────────────────────────
  // FOR UPDATE: si otro proceso está tocando esta reserva, esperamos a que termine.
  const reserva = await obtenerReservaParaPago(tx, aviso.reservaId);
  const ctx: PagoCtx = {
    aviso,
    reserva,
    totalPagado: reserva ? await totalPagado(tx, reserva.reservaId) : 0,
  };

  // ── 3. REGLAS DE NEGOCIO ────────────────────────────────────────────────────
  const { regla, resultado: decision } = primeraQueDecide(reglasPagos, ctx) ?? SIN_REGLA;
  r.regla = regla;

  // ── 4. EJECUTAR LA DECISIÓN ─────────────────────────────────────────────────
  let detalle: string;
  if (decision.accion === 'registrar') {
    if (!reserva) throw new Error(`La regla ${regla} quiso registrar un pago sin reserva`);
    r.pagoRegistrado = await registrarPago(tx, {
      eventoId: aviso.eventoId,
      reservaId: reserva.reservaId,
      montoUsd: aviso.montoUsd,
    });
    if (decision.confirma) r.reservaConfirmada = await confirmarReserva(tx, reserva.reservaId);
    if (decision.revision) await aRevision(regla, decision.revision.severidad, decision.revision.motivo);
    r.resultado = 'aplicado';
    detalle =
      decision.revision?.motivo ??
      (r.reservaConfirmada ? 'Pago registrado. La reserva quedó confirmada.' : 'Pago registrado.');
  } else if (decision.accion === 'revision') {
    await aRevision(regla, decision.severidad, decision.motivo);
    r.resultado = 'revision';
    detalle = decision.motivo;
  } else {
    r.resultado = 'ignorado';
    detalle = decision.motivo;
  }

  // ── 5. DEJAR ANOTADO QUÉ SE DECIDIÓ Y POR QUÉ ───────────────────────────────
  await marcarAvisoProcesado(tx, aviso.eventoId, r.resultado, regla, detalle);
  return r;
}

// ---------- Una línea por aviso, para seguir el proceso por consola ----------------

const encabezado = (aviso: AvisoPago): string =>
  `  ${aviso.eventoId.padEnd(8)} ${aviso.reservaId.padEnd(7)} USD ${String(aviso.montoUsd).padStart(5)}  ${aviso.estado.padEnd(9)}`;

function describir(aviso: AvisoPago, r: ResultadoProceso): string {
  if (r.yaProcesado) {
    return `${encabezado(aviso)}  →  YA PROCESADO: la base rechazó el evento_id repetido. No se registra nada.`;
  }

  let accion: string;
  if (r.resultado === 'aplicado') {
    accion = r.reservaConfirmada ? 'pago registrado, reserva confirmada' : 'pago registrado, la reserva sigue pendiente';
    if (r.revisiones.length > 0) accion += ' + a revisión';
  } else if (r.resultado === 'revision') {
    accion = 'A REVISIÓN, no se registra el pago';
  } else {
    accion = 'ignorado, no entró plata';
  }
  return `${encabezado(aviso)}  →  nuevo  →  regla ${r.regla}  →  ${accion}`;
}
