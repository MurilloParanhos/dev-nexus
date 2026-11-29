// Popula a loja com as áreas e alguns e-books de exemplo (títulos e autores fictícios).
// Uso: npm run db:seed
//
// "ON CONFLICT (slug) DO UPDATE" torna o seed idempotente: pode rodar quantas
// vezes quiser que não duplica nada — só atualiza os dados de exibição.
const { pool } = require('./pool');

const categories = [
  {
    slug: 'desenvolvimento-web',
    name: 'Desenvolvimento Web',
    short_name: 'Web',
    description: 'HTML, CSS, JavaScript e frameworks para construir interfaces modernas e responsivas.',
    icon: 'browser',
  },
  {
    slug: 'back-end',
    name: 'Back-end',
    short_name: 'Back-end',
    description: 'APIs, servidores e regras de negócio com Node.js, Java, Go e PHP.',
    icon: 'server',
    badge: 'NOVO',
  },
  {
    slug: 'inteligencia-artificial',
    name: 'Inteligência Artificial',
    short_name: 'IA',
    description: 'Python, machine learning e os fundamentos por trás dos modelos de IA.',
    icon: 'ai',
  },
  {
    slug: 'redes',
    name: 'Redes',
    short_name: 'Redes',
    description: 'Como os computadores se comunicam: protocolos, endereçamento e infraestrutura.',
    icon: 'network',
  },
  {
    slug: 'ciberseguranca',
    name: 'Cibersegurança',
    short_name: 'Ciber',
    description: 'Proteja aplicações e sistemas: vulnerabilidades, ataques e boas práticas.',
    icon: 'shield',
  },
  {
    slug: 'dados',
    name: 'Dados',
    short_name: 'Dados',
    description: 'Bancos de dados, SQL e análise de dados para tomar decisões melhores.',
    icon: 'database',
  },
  {
    slug: 'devops-cloud',
    name: 'DevOps e Cloud',
    short_name: 'DevOps',
    description: 'Containers, Linux, automação e computação em nuvem.',
    icon: 'cloud',
  },
];

const ebooks = [
  // Desenvolvimento Web
  {
    slug: 'html-e-css-modernos',
    title: 'HTML e CSS Modernos',
    author: 'Paula Ribeiro',
    description: 'Semântica, Flexbox, Grid e layouts responsivos do zero.',
    price_cents: 2490,
    cover_theme: 'html',
    cover_label: 'HTML',
    category: 'desenvolvimento-web',
  },
  {
    slug: 'javascript-do-zero',
    title: 'JavaScript do Zero',
    author: 'Ana Souza',
    description: 'Fundamentos da linguagem: variáveis, funções, objetos e assincronismo.',
    price_cents: 2990,
    cover_theme: 'js',
    cover_label: 'JS',
    category: 'desenvolvimento-web',
  },
  {
    slug: 'typescript-na-pratica',
    title: 'TypeScript na Prática',
    author: 'Rafael Moreira',
    description: 'Tipagem estática, interfaces e generics para escrever JavaScript mais seguro.',
    price_cents: 3490,
    cover_theme: 'ts',
    cover_label: 'TS',
    category: 'desenvolvimento-web',
  },
  {
    slug: 'react-do-zero',
    title: 'React do Zero',
    author: 'Sofia Andrade',
    description: 'Componentes, hooks e consumo de APIs para criar interfaces interativas.',
    price_cents: 3990,
    cover_theme: 'react',
    cover_label: 'React',
    category: 'desenvolvimento-web',
  },
  // Back-end
  {
    slug: 'node-na-pratica',
    title: 'Node.js na Prática',
    author: 'Bruno Lima',
    description: 'Construa APIs REST com Express, middlewares e boas práticas.',
    price_cents: 3990,
    cover_theme: 'node',
    cover_label: 'Node',
    category: 'back-end',
  },
  {
    slug: 'java-com-spring-boot',
    title: 'Java com Spring Boot',
    author: 'Thiago Carvalho',
    description: 'APIs REST, injeção de dependência e acesso a banco com JPA.',
    price_cents: 4490,
    cover_theme: 'java',
    cover_label: 'Java',
    category: 'back-end',
  },
  {
    slug: 'go-para-back-end',
    title: 'Go para Back-end',
    author: 'Vanessa Lopes',
    description: 'Serviços rápidos e concorrentes com goroutines, channels e a biblioteca padrão.',
    price_cents: 3990,
    cover_theme: 'go',
    cover_label: 'Go',
    category: 'back-end',
  },
  {
    slug: 'php-moderno-com-laravel',
    title: 'PHP Moderno com Laravel',
    author: 'William Santos',
    description: 'Rotas, Eloquent, filas e boas práticas do PHP atual com Laravel.',
    price_cents: 3490,
    cover_theme: 'php',
    cover_label: 'PHP',
    category: 'back-end',
  },
  // Inteligência Artificial
  {
    slug: 'python-para-ia',
    title: 'Python para IA',
    author: 'Fernanda Costa',
    description: 'A base de Python que você precisa para começar em inteligência artificial.',
    price_cents: 3490,
    cover_theme: 'python',
    cover_label: 'Py',
    category: 'inteligencia-artificial',
  },
  {
    slug: 'machine-learning-na-pratica',
    title: 'Machine Learning na Prática',
    author: 'Gustavo Nunes',
    description: 'Treine e avalie seus primeiros modelos com exemplos do mundo real.',
    price_cents: 4490,
    cover_theme: 'ai',
    cover_label: 'ML',
    category: 'inteligencia-artificial',
  },
  // Redes
  {
    slug: 'redes-de-computadores-do-zero',
    title: 'Redes de Computadores do Zero',
    author: 'Helena Martins',
    description: 'Modelo OSI, endereçamento IP, roteamento e os equipamentos de uma rede.',
    price_cents: 2990,
    cover_theme: 'network',
    cover_label: 'Redes',
    category: 'redes',
  },
  {
    slug: 'tcp-ip-descomplicado',
    title: 'TCP/IP Descomplicado',
    author: 'Igor Almeida',
    description: 'Entenda TCP, UDP, DNS e HTTP observando o tráfego de verdade.',
    price_cents: 3290,
    cover_theme: 'network-alt',
    cover_label: 'TCP/IP',
    category: 'redes',
  },
  // Cibersegurança
  {
    slug: 'seguranca-web-owasp',
    title: 'Segurança Web com OWASP',
    author: 'Juliana Rocha',
    description: 'As vulnerabilidades mais comuns em aplicações web e como corrigi-las.',
    price_cents: 3990,
    cover_theme: 'security',
    cover_label: 'OWASP',
    category: 'ciberseguranca',
  },
  {
    slug: 'hacking-etico-para-iniciantes',
    title: 'Hacking Ético para Iniciantes',
    author: 'Lucas Ferreira',
    description: 'Metodologia de testes de invasão autorizados, do reconhecimento ao relatório.',
    price_cents: 4290,
    cover_theme: 'hacker',
    cover_label: 'Hack',
    category: 'ciberseguranca',
  },
  // Dados
  {
    slug: 'sql-sem-misterio',
    title: 'SQL sem Mistério',
    author: 'Carla Mendes',
    description: 'Consultas, joins, índices e modelagem com PostgreSQL.',
    price_cents: 3490,
    cover_theme: 'sql',
    cover_label: 'SQL',
    category: 'dados',
  },
  {
    slug: 'analise-de-dados-com-python',
    title: 'Análise de Dados com Python',
    author: 'Marina Duarte',
    description: 'Limpe, explore e visualize dados com pandas e gráficos.',
    price_cents: 3790,
    cover_theme: 'data',
    cover_label: 'Dados',
    category: 'dados',
  },
  // DevOps e Cloud
  {
    slug: 'git-e-github',
    title: 'Git e GitHub Essencial',
    author: 'Elisa Prado',
    description: 'Versionamento, branches, pull requests e fluxo de trabalho em equipe.',
    price_cents: 1990,
    cover_theme: 'git',
    cover_label: 'Git',
    category: 'devops-cloud',
  },
  {
    slug: 'docker-para-devs',
    title: 'Docker para Devs',
    author: 'Diego Rocha',
    description: 'Containers, imagens e Docker Compose para o dia a dia.',
    price_cents: 2490,
    cover_theme: 'docker',
    cover_label: 'Docker',
    category: 'devops-cloud',
  },
  {
    slug: 'linux-para-devs',
    title: 'Linux para Devs',
    author: 'Nicolas Barros',
    description: 'Terminal, permissões, processos e scripts para o dia a dia do desenvolvedor.',
    price_cents: 2790,
    cover_theme: 'linux',
    cover_label: 'Linux',
    category: 'devops-cloud',
  },
  {
    slug: 'cloud-do-zero',
    title: 'Cloud do Zero',
    author: 'Olívia Teixeira',
    description: 'Conceitos de nuvem, deploy de aplicações e como controlar os custos.',
    price_cents: 3990,
    cover_theme: 'cloud',
    cover_label: 'Cloud',
    category: 'devops-cloud',
  },
];

async function seed() {
  // 1) Áreas — a posição no array define a ordem de exibição.
  for (const [index, c] of categories.entries()) {
    await pool.query(
      `INSERT INTO categories (slug, name, short_name, description, icon, sort_order, badge)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (slug) DO UPDATE
         SET name = EXCLUDED.name,
             short_name = EXCLUDED.short_name,
             description = EXCLUDED.description,
             icon = EXCLUDED.icon,
             sort_order = EXCLUDED.sort_order,
             badge = EXCLUDED.badge`,
      [c.slug, c.name, c.short_name, c.description, c.icon, index + 1, c.badge || null],
    );
  }

  // 2) E-books — a área é encontrada pelo slug (subconsulta), sem depender de ids fixos.
  for (const book of ebooks) {
    await pool.query(
      `INSERT INTO products
         (slug, title, author, description, price_cents, cover_theme, cover_label, category_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, (SELECT id FROM categories WHERE slug = $8))
       ON CONFLICT (slug) DO UPDATE
         SET cover_theme = EXCLUDED.cover_theme,
             cover_label = EXCLUDED.cover_label,
             category_id = EXCLUDED.category_id`,
      [
        book.slug,
        book.title,
        book.author,
        book.description,
        book.price_cents,
        book.cover_theme,
        book.cover_label,
        book.category,
      ],
    );
  }

  // 3) Limpeza: remove áreas que saíram da lista acima e ficaram sem nenhum e-book
  //    (ex.: "Desenvolvimento", que foi dividida em "Desenvolvimento Web" e "Back-end").
  //    O NOT EXISTS garante que nunca apagamos uma área que ainda tem produtos.
  const removed = await pool.query(
    `DELETE FROM categories c
      WHERE c.slug <> ALL($1::text[])
        AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id)
      RETURNING c.slug`,
    [categories.map((c) => c.slug)],
  );
  if (removed.rowCount > 0) {
    console.log(`Áreas removidas: ${removed.rows.map((r) => r.slug).join(', ')}`);
  }

  console.log(`Seed concluído (${categories.length} áreas, ${ebooks.length} e-books).`);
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
