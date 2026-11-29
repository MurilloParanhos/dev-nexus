const { query } = require('../db/pool');

const COLUMNS = 'c.id, c.slug, c.name, c.short_name, c.description, c.icon, c.badge';

/**
 * Cache em memória da lista de áreas.
 * O menu de áreas aparece em TODAS as páginas; sem cache seria uma consulta ao
 * banco a cada página aberta. Como as áreas quase nunca mudam, guardamos a lista
 * por 60 segundos. (Num sistema com várias instâncias, usaríamos algo como Redis.)
 */
const CACHE_TTL_MS = 60 * 1000;
let cache = { data: null, expiresAt: 0 };

async function listCategories() {
  if (cache.data && Date.now() < cache.expiresAt) return cache.data;

  const { rows } = await query(`SELECT ${COLUMNS} FROM categories c ORDER BY c.sort_order, c.name`);
  cache = { data: rows, expiresAt: Date.now() + CACHE_TTL_MS };
  return rows;
}

// Usado nos testes ou se as áreas forem alteradas.
function clearCache() {
  cache = { data: null, expiresAt: 0 };
}

/**
 * Áreas com a quantidade de e-books ativos de cada uma (cards da página inicial).
 * LEFT JOIN: uma área sem e-books também aparece, com contagem 0.
 * COUNT(...) FILTER: conta só os produtos ativos.
 */
async function listCategoriesWithCounts() {
  const { rows } = await query(
    `SELECT ${COLUMNS}, COUNT(p.id) FILTER (WHERE p.active)::int AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
      GROUP BY c.id
      ORDER BY c.sort_order, c.name`,
  );
  return rows;
}

async function findBySlug(slug) {
  const { rows } = await query(`SELECT ${COLUMNS} FROM categories c WHERE c.slug = $1`, [slug]);
  return rows[0] || null;
}

module.exports = { listCategories, listCategoriesWithCounts, findBySlug, clearCache };
