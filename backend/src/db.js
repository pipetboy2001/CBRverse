const { neon } = require('@neondatabase/serverless');

const sql = neon(process.env.DATABASE_URL);

// Sin la tabla (migración pendiente) no se limita, para no dejar a nadie sin entrar.
const ignoreMissingTable = (err) => {
  if (err.code !== '42P01') throw err;
  console.error('Falta la tabla auth_attempts: aplica backend/schema/schema.sql');
  return [];
};

// Suma un intento y devuelve cuántos van en la ventana actual.
async function hitRateLimit(key) {
  // Los vencidos no se conservan (guardan correo o IP).
  await sql`DELETE FROM auth_attempts WHERE reset_at < now()`.catch(ignoreMissingTable);
  const rows = await sql`
    INSERT INTO auth_attempts AS a (key, count, reset_at) VALUES (${key}, 1, now() + interval '15 minutes')
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN a.reset_at < now() THEN 1 ELSE a.count + 1 END,
      reset_at = CASE WHEN a.reset_at < now() THEN excluded.reset_at ELSE a.reset_at END
    RETURNING count
  `.catch(ignoreMissingTable);
  return rows[0]?.count ?? 0;
}

async function clearRateLimit(key) {
  await sql`DELETE FROM auth_attempts WHERE key = ${key}`.catch(ignoreMissingTable);
}

async function createUser(email, passwordHash) {
  const rows = await sql`
    INSERT INTO users (email, password_hash) VALUES (${email}, ${passwordHash})
    RETURNING id, email
  `;
  return rows[0];
}

async function findUserByEmail(email) {
  const rows = await sql`SELECT id, email, password_hash FROM users WHERE email = ${email}`;
  return rows[0] || null;
}

async function findUserById(userId) {
  const rows = await sql`SELECT id, email, password_hash, is_admin FROM users WHERE id = ${userId}`;
  return rows[0] || null;
}

// Se llama en cada pedido autenticado; no bloquea la respuesta si falla.
function touchLastSeen(userId) {
  return sql`UPDATE users SET last_seen_at = now() WHERE id = ${userId}`.catch(() => {});
}

// Para /api/admin/users: cuándo se registró cada usuario y si realmente está usando la app.
async function listUsers() {
  return sql`
    SELECT id, email, created_at, last_seen_at
    FROM users
    ORDER BY last_seen_at DESC NULLS LAST, created_at DESC
  `;
}

async function updatePassword(userId, passwordHash) {
  await sql`UPDATE users SET password_hash = ${passwordHash} WHERE id = ${userId}`;
}

async function saveResetCode(userId, codeHash) {
  await sql`
    INSERT INTO password_resets (user_id, code_hash, expires_at)
    VALUES (${userId}, ${codeHash}, now() + interval '15 minutes')
    ON CONFLICT (user_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at
  `;
}

async function findResetCode(userId) {
  const rows = await sql`SELECT code_hash FROM password_resets WHERE user_id = ${userId} AND expires_at > now()`;
  return rows[0]?.code_hash || null;
}

async function consumeResetCode(userId, codeHash) {
  const rows = await sql`
    DELETE FROM password_resets WHERE user_id = ${userId} AND code_hash = ${codeHash} RETURNING user_id
  `;
  return rows.length > 0;
}

// All or nothing, children first, so it doesn't depend on ON DELETE CASCADE.
async function deleteUser(userId) {
  await sql.transaction([
    sql`DELETE FROM tag_series WHERE tag_id IN (SELECT id FROM tags WHERE user_id = ${userId})`,
    sql`DELETE FROM tags WHERE user_id = ${userId}`,
    sql`DELETE FROM read_chapters WHERE user_id = ${userId}`,
    sql`DELETE FROM series_opens WHERE user_id = ${userId}`,
    sql`DELETE FROM users WHERE id = ${userId}`,
  ]);
}

async function markRead({ userId, seriesSlug, seriesTitle, cover, chapterSlug, chapterTitle }) {
  await sql`
    INSERT INTO read_chapters (user_id, series_slug, series_title, cover, chapter_slug, chapter_title, read_at)
    VALUES (${userId}, ${seriesSlug}, ${seriesTitle}, ${cover || null}, ${chapterSlug}, ${chapterTitle}, now())
    ON CONFLICT (user_id, series_slug, chapter_slug) DO UPDATE SET read_at = excluded.read_at
  `;
}

async function markUnread({ userId, seriesSlug, chapterSlug }) {
  await sql`
    DELETE FROM read_chapters WHERE user_id = ${userId} AND series_slug = ${seriesSlug} AND chapter_slug = ${chapterSlug}
  `;
}

// Quita la serie del historial por completo: capítulos leídos y la marca de "abierta".
async function clearHistory(userId, seriesSlug) {
  await sql.transaction([
    sql`DELETE FROM read_chapters WHERE user_id = ${userId} AND series_slug = ${seriesSlug}`,
    sql`DELETE FROM series_opens WHERE user_id = ${userId} AND series_slug = ${seriesSlug}`,
  ]);
}

async function getReadChapterSlugs(userId, seriesSlug) {
  if (!userId) return [];
  const rows = await sql`
    SELECT chapter_slug FROM read_chapters WHERE user_id = ${userId} AND series_slug = ${seriesSlug}
  `;
  return rows.map((r) => r.chapter_slug);
}

// Se llama cada vez que se abre un capítulo (terminado o no), para que la serie
// entre al historial y suba al tope aunque todavía no tenga capítulos leídos.
async function touchSeriesOpen({ userId, seriesSlug, seriesTitle, cover }) {
  await sql`
    INSERT INTO series_opens (user_id, series_slug, series_title, cover, opened_at)
    VALUES (${userId}, ${seriesSlug}, ${seriesTitle}, ${cover || null}, now())
    ON CONFLICT (user_id, series_slug) DO UPDATE SET
      series_title = excluded.series_title, cover = excluded.cover, opened_at = excluded.opened_at
  `;
}

// Une capítulos terminados (read_chapters) con series simplemente abiertas (series_opens):
// una serie aparece si cualquiera de las dos tiene una fila, con la fecha más reciente de ambas.
async function getLibrary(userId) {
  return sql`
    SELECT slug, MAX(title) AS title, MAX(cover) AS cover,
           MAX("lastReadAt") AS "lastReadAt", MAX("readCount") AS "readCount"
    FROM (
      SELECT series_slug AS slug, series_title AS title, cover,
             MAX(read_at) AS "lastReadAt", COUNT(*) AS "readCount"
      FROM read_chapters WHERE user_id = ${userId}
      GROUP BY series_slug, series_title, cover

      UNION ALL

      SELECT series_slug AS slug, series_title AS title, cover,
             opened_at AS "lastReadAt", 0 AS "readCount"
      FROM series_opens WHERE user_id = ${userId}
    ) combined
    GROUP BY slug ORDER BY "lastReadAt" DESC
  `;
}

async function getTags(userId, seriesSlug) {
  if (seriesSlug) {
    return sql`
      SELECT t.id, t.name,
             COUNT(ts.series_slug) AS "seriesCount",
             bool_or(ts.series_slug = ${seriesSlug}) AS "hasSeries"
      FROM tags t
      LEFT JOIN tag_series ts ON ts.tag_id = t.id
      WHERE t.user_id = ${userId}
      GROUP BY t.id, t.name ORDER BY t.name
    `;
  }
  return sql`
    SELECT t.id, t.name, COUNT(ts.series_slug) AS "seriesCount"
    FROM tags t LEFT JOIN tag_series ts ON ts.tag_id = t.id
    WHERE t.user_id = ${userId}
    GROUP BY t.id, t.name ORDER BY t.name
  `;
}

async function createTag(userId, name) {
  const rows = await sql`
    INSERT INTO tags (user_id, name) VALUES (${userId}, ${name})
    ON CONFLICT (user_id, name) DO UPDATE SET name = excluded.name
    RETURNING id, name
  `;
  return rows[0];
}

async function renameTag(userId, tagId, name) {
  const rows = await sql`
    UPDATE tags SET name = ${name} WHERE id = ${tagId} AND user_id = ${userId} RETURNING id, name
  `;
  return rows[0] || null;
}

async function deleteTag(userId, tagId) {
  await sql`DELETE FROM tags WHERE id = ${tagId} AND user_id = ${userId}`;
}

async function getTagWithSeries(userId, tagId) {
  const tagRows = await sql`SELECT id, name FROM tags WHERE id = ${tagId} AND user_id = ${userId}`;
  const tag = tagRows[0];
  if (!tag) return null;
  const series = await sql`
    SELECT series_slug AS slug, series_title AS title, cover
    FROM tag_series WHERE tag_id = ${tagId} ORDER BY added_at DESC
  `;
  return { ...tag, series };
}

async function addSeriesToTag(userId, tagId, { seriesSlug, seriesTitle, cover }) {
  const tagRows = await sql`SELECT id FROM tags WHERE id = ${tagId} AND user_id = ${userId}`;
  if (!tagRows[0]) return false;
  await sql`
    INSERT INTO tag_series (tag_id, series_slug, series_title, cover)
    VALUES (${tagId}, ${seriesSlug}, ${seriesTitle}, ${cover || null})
    ON CONFLICT (tag_id, series_slug) DO NOTHING
  `;
  return true;
}

async function removeSeriesFromTag(userId, tagId, seriesSlug) {
  const tagRows = await sql`SELECT id FROM tags WHERE id = ${tagId} AND user_id = ${userId}`;
  if (!tagRows[0]) return false;
  await sql`DELETE FROM tag_series WHERE tag_id = ${tagId} AND series_slug = ${seriesSlug}`;
  return true;
}

module.exports = {
  hitRateLimit,
  clearRateLimit,
  createUser,
  findUserByEmail,
  findUserById,
  touchLastSeen,
  listUsers,
  updatePassword,
  saveResetCode,
  findResetCode,
  consumeResetCode,
  deleteUser,
  markRead,
  markUnread,
  clearHistory,
  getReadChapterSlugs,
  touchSeriesOpen,
  getLibrary,
  getTags,
  createTag,
  renameTag,
  deleteTag,
  getTagWithSeries,
  addSeriesToTag,
  removeSeriesFromTag,
};
