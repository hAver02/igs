// Coinciden con los ENUM `severidad` y `entidad_revision` de Postgres.
export const SEVERIDADES = ['baja', 'alta'] as const;
export type Severidad = (typeof SEVERIDADES)[number];

export const ENTIDADES_REVISION = ['cliente', 'reserva', 'aviso_pago', 'mensaje'] as const;
export type EntidadRevision = (typeof ENTIDADES_REVISION)[number];

/** Un caso que tiene que mirar una persona. */
export interface NuevaRevision {
  entidadTipo: EntidadRevision;
  entidadId: string;
  regla: string;
  motivo: string;
  severidad: Severidad;
}

/**
 * Texto de un dato tal cual llegó, para mostrárselo a quien revisa.
 * Se recorta para que un dato enorme no llene la bandeja.
 */
export function textoCrudo(valor: unknown, maximo = 400): string {
  let texto: string;
  try {
    texto = typeof valor === 'string' ? valor : JSON.stringify(valor) ?? String(valor);
  } catch {
    texto = String(valor);
  }
  return texto.length > maximo ? `${texto.slice(0, maximo)}… (recortado)` : texto;
}
