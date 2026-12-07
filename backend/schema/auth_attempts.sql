-- Intentos de autenticación para el límite de 15 minutos. Ejecutar una vez en Neon.
CREATE TABLE IF NOT EXISTS auth_attempts (
  key      text PRIMARY KEY,
  count    integer NOT NULL,
  reset_at timestamptz NOT NULL
);
