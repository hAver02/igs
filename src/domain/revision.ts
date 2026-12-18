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
