const { query } = require('../db/pool');

const COLUMNS = 'id, slug, title, author, description, price_cents, cover_theme, cover_label';

// No ILIKE, "%" e "_" são curingas. Escapamos para que uma busca por "50%"
// procure o texto "50%" de verdade, e não "qualquer coisa começando com 50".
function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

/**
 * Lista os e-books ativos. Com "search", filtra por título, autor ou descrição
 * (ILIKE = busca sem diferenciar maiúsculas/minúsculas).
 */
async function listActive({ search } = {}) {
  if (!search) {
    const { rows } = await query(
      `SELECT ${COLUMNS} FROM products WHERE active = true ORDER BY title`,
    );
    return rows;
  }

  const { rows } = await query(
    `SELECT ${COLUMNS} FROM products
      WHERE active = true
        AND (title ILIKE $1 OR author ILIKE $1 OR description ILIKE $1)
      ORDER BY title`,
    [`%${escapeLike(search)}%`],
  );
  return rows;
}

async function findActiveBySlug(slug) {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM products WHERE slug = $1 AND active = true`,
    [slug],
  );
  return rows[0] || null;
}

async function findActiveById(id) {
  const { rows } = await query(
    `SELECT ${COLUMNS} FROM products WHERE id = $1 AND active = true`,
    [id],
  );
  return rows[0] || null;
}

module.exports = { listActive, findActiveBySlug, findActiveById };
