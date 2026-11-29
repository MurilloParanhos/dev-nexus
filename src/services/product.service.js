const { query } = require('../db/pool');

// Colunas do produto + dados da área (LEFT JOIN: produto sem área continua aparecendo).
const SELECT_PRODUCTS = `
  SELECT p.id, p.slug, p.title, p.author, p.description, p.price_cents,
         p.cover_theme, p.cover_label,
         c.slug AS category_slug, c.name AS category_name, c.short_name AS category_short_name
    FROM products p
    LEFT JOIN categories c ON c.id = p.category_id`;

// No ILIKE, "%" e "_" são curingas. Escapamos para que uma busca por "50%"
// procure o texto "50%" de verdade, e não "qualquer coisa começando com 50".
function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

/**
 * Lista os e-books ativos, com filtros opcionais:
 * - search: busca por título, autor ou descrição (ILIKE = sem diferenciar maiúsculas)
 * - categoryId: só os e-books de uma área
 *
 * O WHERE é montado aos poucos, mas os VALORES sempre vão como parâmetros ($1, $2...),
 * nunca concatenados no SQL — por isso continua seguro contra SQL injection.
 */
async function listActive({ search, categoryId } = {}) {
  const conditions = ['p.active = true'];
  const params = [];

  if (search) {
    params.push(`%${escapeLike(search)}%`);
    const n = params.length;
    conditions.push(`(p.title ILIKE $${n} OR p.author ILIKE $${n} OR p.description ILIKE $${n})`);
  }
  if (categoryId) {
    params.push(categoryId);
    conditions.push(`p.category_id = $${params.length}`);
  }

  const { rows } = await query(
    `${SELECT_PRODUCTS} WHERE ${conditions.join(' AND ')} ORDER BY c.sort_order, p.title`,
    params,
  );
  return rows;
}

async function findActiveBySlug(slug) {
  const { rows } = await query(`${SELECT_PRODUCTS} WHERE p.slug = $1 AND p.active = true`, [slug]);
  return rows[0] || null;
}

async function findActiveById(id) {
  const { rows } = await query(`${SELECT_PRODUCTS} WHERE p.id = $1 AND p.active = true`, [id]);
  return rows[0] || null;
}

// Vários produtos de uma vez (carrinho). "= ANY($1)" compara com cada item do array.
async function findActiveByIds(ids) {
  if (ids.length === 0) return [];
  const { rows } = await query(
    `${SELECT_PRODUCTS} WHERE p.id = ANY($1::bigint[]) AND p.active = true ORDER BY p.title`,
    [ids],
  );
  return rows;
}

module.exports = { listActive, findActiveBySlug, findActiveById, findActiveByIds };
