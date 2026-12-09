-- Esquema de la base de datos (Postgres/Neon). Se puede ejecutar más de una vez.

CREATE TABLE IF NOT EXISTS users (
  id            serial PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  is_admin      boolean NOT NULL DEFAULT false,
  last_seen_at  timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
-- Por si la tabla ya existía antes de sumar estas dos columnas.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

CREATE TABLE IF NOT EXISTS read_chapters (
  user_id       integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  series_slug   text NOT NULL,
  series_title  text NOT NULL,
  cover         text,
  chapter_slug  text NOT NULL,
  chapter_title text NOT NULL,
  read_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, series_slug, chapter_slug)
);

-- Una serie entra al historial apenas se abre un capítulo, aunque no se termine;
-- read_chapters solo cuenta los terminados (para "continuar" y el check de leído).
CREATE TABLE IF NOT EXISTS series_opens (
  user_id      integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  series_slug  text NOT NULL,
  series_title text NOT NULL,
  cover        text,
  opened_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, series_slug)
);

-- Las listas de la app.
CREATE TABLE IF NOT EXISTS tags (
  id         serial PRIMARY KEY,
  user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS tag_series (
  tag_id       integer NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  series_slug  text NOT NULL,
  series_title text NOT NULL,
  cover        text,
  added_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tag_id, series_slug)
);

-- Intentos de autenticación para el límite de 15 minutos.
CREATE TABLE IF NOT EXISTS auth_attempts (
  key      text PRIMARY KEY,
  count    integer NOT NULL,
  reset_at timestamptz NOT NULL
);

-- Código de un solo uso para recuperar la contraseña.
CREATE TABLE IF NOT EXISTS password_resets (
  user_id    integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  text NOT NULL,
  expires_at timestamptz NOT NULL
);
