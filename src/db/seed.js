// Popula a vitrine com alguns e-books de exemplo.
// Uso: npm run db:seed
//
// "ON CONFLICT (slug) DO ..." torna o seed idempotente: pode rodar quantas
// vezes quiser que não duplica os produtos. Os campos de capa são atualizados
// para que bancos criados antes da migration 006 também recebam as capas.
const { pool } = require('./pool');

const ebooks = [
  {
    slug: 'javascript-do-zero',
    title: 'JavaScript do Zero',
    author: 'Ana Souza',
    description: 'Fundamentos da linguagem: variáveis, funções, objetos e assincronismo.',
    price_cents: 2990,
    cover_theme: 'js',
    cover_label: 'JS',
  },
  {
    slug: 'node-na-pratica',
    title: 'Node.js na Prática',
    author: 'Bruno Lima',
    description: 'Construa APIs REST com Express, middlewares e boas práticas.',
    price_cents: 3990,
    cover_theme: 'node',
    cover_label: 'Node',
  },
  {
    slug: 'sql-sem-misterio',
    title: 'SQL sem Mistério',
    author: 'Carla Mendes',
    description: 'Consultas, joins, índices e modelagem com PostgreSQL.',
    price_cents: 3490,
    cover_theme: 'sql',
    cover_label: 'SQL',
  },
  {
    slug: 'docker-para-devs',
    title: 'Docker para Devs',
    author: 'Diego Rocha',
    description: 'Containers, imagens e Docker Compose para o dia a dia.',
    price_cents: 2490,
    cover_theme: 'docker',
    cover_label: 'Docker',
  },
  {
    slug: 'git-e-github',
    title: 'Git e GitHub Essencial',
    author: 'Elisa Prado',
    description: 'Versionamento, branches, pull requests e fluxo de trabalho em equipe.',
    price_cents: 1990,
    cover_theme: 'git',
    cover_label: 'Git',
  },
];

async function seed() {
  for (const book of ebooks) {
    await pool.query(
      `INSERT INTO products (slug, title, author, description, price_cents, cover_theme, cover_label)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (slug) DO UPDATE
         SET cover_theme = EXCLUDED.cover_theme,
             cover_label = EXCLUDED.cover_label`,
      [
        book.slug,
        book.title,
        book.author,
        book.description,
        book.price_cents,
        book.cover_theme,
        book.cover_label,
      ],
    );
  }
  console.log(`Seed concluído (${ebooks.length} e-books).`);
}

if (require.main === module) {
  seed()
    .catch((err) => {
      console.error('Falha no seed:', err.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { seed };
