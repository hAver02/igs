-- =============================================================================
-- 001_init: esquema inicial
-- La idempotencia del programa se apoya en las restricciones de este archivo
-- (PRIMARY KEY / UNIQUE), no en chequeos del código.
-- =============================================================================

-- ---------- Tipos cerrados ---------------------------------------------------
CREATE TYPE estado_reserva   AS ENUM ('pendiente_pago', 'confirmada', 'cancelada');
CREATE TYPE estado_aviso     AS ENUM ('aprobado', 'rechazado', 'pendiente');
CREATE TYPE resultado_aviso  AS ENUM ('aplicado', 'revision', 'ignorado');
CREATE TYPE entidad_revision AS ENUM ('cliente', 'reserva', 'aviso_pago', 'mensaje');
CREATE TYPE severidad        AS ENUM ('baja', 'alta');
CREATE TYPE estado_revision  AS ENUM ('abierta', 'resuelta');

-- ---------- 1. Clientes (simula el CRM) -----------------------------------------
CREATE TABLE clientes (
  id             SERIAL PRIMARY KEY,
  nombre         TEXT NOT NULL,
  email          TEXT,                 -- normalizado; NULL si faltaba o era inválido
  email_original TEXT,                 -- tal cual vino en el origen
  telefono       TEXT,                 -- solo dígitos
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR telefono IS NOT NULL)
);

-- Un email = un cliente (igual que HubSpot). lower() protege aunque el código no normalice.
CREATE UNIQUE INDEX ux_clientes_email ON clientes (lower(email)) WHERE email IS NOT NULL;
-- Sin email, el teléfono identifica al cliente.
CREATE UNIQUE INDEX ux_clientes_tel_sin_email ON clientes (telefono) WHERE email IS NULL;

-- ---------- 2. Reservas (simula la planilla) -----------------------------------
CREATE TABLE reservas (
  reserva_id   TEXT PRIMARY KEY,       -- clave natural del origen ('R-1001')
  cliente_id   INT NOT NULL REFERENCES clientes (id),
  viaje        TEXT NOT NULL,
  fecha_viaje  DATE,                   -- NULL si no se pudo interpretar
  monto_usd    NUMERIC(12, 2) CHECK (monto_usd > 0), -- NULL si faltaba o era inválido
  estado       estado_reserva NOT NULL, -- se carga del origen la 1ra vez; después solo lo cambian los pagos
  datos_origen JSONB NOT NULL,         -- fila cruda, para auditoría
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_reservas_cliente ON reservas (cliente_id);

-- ---------- 3. Avisos de pago (bandeja de entrada: todo lo que llega) ----------
CREATE TABLE avisos_pago (
  evento_id    TEXT PRIMARY KEY,       -- un evento se procesa UNA sola vez
  reserva_id   TEXT,                   -- sin FK a propósito: puede referir a una reserva inexistente
  monto_usd    NUMERIC(12, 2) NOT NULL,
  estado       estado_aviso NOT NULL,
  fecha_evento TIMESTAMPTZ NOT NULL,
  payload      JSONB NOT NULL,
  resultado    resultado_aviso,
  regla        TEXT,                   -- qué regla decidió el resultado
  recibido_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  procesado_at TIMESTAMPTZ
);

-- ---------- 4. Pagos (libro contable: solo la plata aceptada) -----------------
CREATE TABLE pagos (
  id            SERIAL PRIMARY KEY,
  evento_id     TEXT NOT NULL UNIQUE REFERENCES avisos_pago (evento_id), -- 2da barrera anti-duplicado
  reserva_id    TEXT NOT NULL REFERENCES reservas (reserva_id),
  monto_usd     NUMERIC(12, 2) NOT NULL CHECK (monto_usd > 0),
  registrado_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ix_pagos_reserva ON pagos (reserva_id);

-- ---------- 5. Mensajes de clientes ---------------------------------------------
CREATE TABLE mensajes (
  mensaje_id     TEXT PRIMARY KEY,
  reserva_id     TEXT,                 -- sin FK: el mensaje se guarda aunque la reserva no exista
  texto          TEXT NOT NULL,
  categorias     TEXT[],
  confianza      NUMERIC(3, 2) CHECK (confianza BETWEEN 0 AND 1),
  motivo         TEXT,
  modelo         TEXT,                 -- qué modelo lo clasificó
  prompt_version TEXT,                 -- si cambia el prompt, se puede reclasificar
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  clasificado_at TIMESTAMPTZ
);

-- ---------- 6. Revisiones (bandeja de la persona que revisa) -------------------
CREATE TABLE revisiones (
  id           SERIAL PRIMARY KEY,
  entidad_tipo entidad_revision NOT NULL,
  entidad_id   TEXT NOT NULL,
  regla        TEXT NOT NULL,
  motivo       TEXT NOT NULL,
  severidad    severidad NOT NULL,
  estado       estado_revision NOT NULL DEFAULT 'abierta',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  resuelta_at  TIMESTAMPTZ,
  UNIQUE (entidad_tipo, entidad_id, regla) -- volver a correr no duplica alertas
);

CREATE INDEX ix_revisiones_estado ON revisiones (estado);

-- ---------- 7. Ejecuciones (una fila por cada `npm run sync`) -------------------
CREATE TABLE ejecuciones (
  id      SERIAL PRIMARY KEY,
  inicio  TIMESTAMPTZ NOT NULL DEFAULT now(),
  fin     TIMESTAMPTZ,
  resumen JSONB
);
