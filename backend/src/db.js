const { neon } = require('@neondatabase/serverless');

const sql = neon(process.env.DATABASE_URL);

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

async function getReadChapterSlugs(userId, seriesSlug) {
  if (!userId) return [];
  const rows = await sql`
    SELECT chapter_slug FROM read_chapters WHERE user_id = ${userId} AND series_slug = ${seriesSlug}
  `;
  return rows.map((r) => r.chapter_slug);
}

async function getLibrary(userId) {
  return sql`
    SELECT series_slug AS slug, series_title AS title, cover,
           MAX(read_at) AS "lastReadAt", COUNT(*) AS "readCount"
    FROM read_chapters WHERE user_id = ${userId}
    GROUP BY series_slug, series_title, cover ORDER BY "lastReadAt" DESC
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
  createUser,
  findUserByEmail,
  markRead,
  markUnread,
  getReadChapterSlugs,
  getLibrary,
  getTags,
  createTag,
  deleteTag,
  getTagWithSeries,
  addSeriesToTag,
  removeSeriesFromTag,
};
