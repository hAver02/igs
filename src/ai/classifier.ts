import type { Clasificacion } from '../domain/mensaje.js';

/** Lo que recibe el clasificador: el mensaje y un mínimo de contexto de la reserva. */
export interface EntradaClasificacion {
  texto: string;
  /** Nombre del viaje de la reserva, o null si la reserva no existe. */
  viaje: string | null;
  fechaViaje: string | null;
}

/**
 * El contrato que cumple cualquier proveedor de IA.
 * El resto del sistema solo conoce esta interfaz: para cambiar de proveedor
 * (OpenAI, Gemini, un modelo local) se agrega una implementación en `providers/`
 * y se registra en `src/ai/index.ts`. Nada más cambia.
 */
export interface MessageClassifier {
  /** Nombre del proveedor, para mostrar y auditar. */
  readonly proveedor: string;
  /** Modelo usado. Se guarda con cada clasificación. */
  readonly modelo: string;
  clasificar(entrada: EntradaClasificacion): Promise<Clasificacion>;
}

/**
 * El proveedor respondió, pero la respuesta no sirve (formato inválido, se negó
 * a responder, quedó cortada). El mensaje va a revisión humana.
 * Distinto de un error de red o de credenciales, que simplemente se reintenta.
 */
export class ClasificacionInvalidaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ClasificacionInvalidaError';
  }
}
