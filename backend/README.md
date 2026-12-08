# Backend de CBRverse

Cuentas, historial de lectura y listas de la app.

## Desde cero

1. Crea una base Postgres (por ejemplo en [Neon](https://neon.tech)).
2. Ejecuta [`schema/schema.sql`](./schema/schema.sql) en su editor SQL.
3. Copia `.env.example` a `.env` y completa `DATABASE_URL` y `JWT_SECRET`.
4. `npm ci && node src/server.js` (queda en http://localhost:3001).

Tests: `npm test` (no usan una base real).

Si cambia una consulta de `src/db.js` que necesite otra tabla o columna, actualiza `schema/schema.sql`.
