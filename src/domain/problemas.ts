/**
 * Problemas que puede detectar un normalizador al limpiar un campo.
 * El normalizador solo los ANOTA; qué hacer con cada uno lo deciden las reglas.
 */
export type CodigoProblema =
  | 'nombre_faltante'
  | 'email_faltante'
  | 'email_invalido'
  | 'telefono_faltante'
  | 'viaje_faltante'
  | 'fecha_faltante'
  | 'fecha_invalida'
  | 'fecha_formato_alternativo'
  | 'monto_faltante'
  | 'monto_invalido'
  | 'estado_desconocido';
