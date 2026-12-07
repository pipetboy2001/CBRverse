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

module.exports = { createUser, findUserByEmail, markRead, getReadChapterSlugs, getLibrary };
