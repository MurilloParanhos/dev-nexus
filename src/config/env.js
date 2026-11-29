// Carrega o arquivo .env para dentro de process.env
require('dotenv').config({ quiet: true });

const { z } = require('zod');

// Descreve quais variáveis de ambiente a aplicação precisa e de que tipo.
// Se faltar alguma (ou estiver errada), a aplicação nem sobe — o erro aparece logo.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  // true quando a aplicação roda atrás de um proxy reverso (ex.: deploy no Render/Railway)
  TRUST_PROXY: z.stringbool().default(false),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET precisa ter pelo menos 32 caracteres'),

  // Endereço público da aplicação (usado para montar o notify_url do webhook)
  PUBLIC_BASE_URL: z.url().default('http://localhost:3000'),

  // Gateway de pagamento Pagsmile
  PAGSMILE_BASE_URL: z.url().default('https://gateway-test.pagsmile.com'),
  PAGSMILE_APP_ID: z.string().min(1, 'PAGSMILE_APP_ID é obrigatório'),
  PAGSMILE_SECURITY_KEY: z.string().min(1, 'PAGSMILE_SECURITY_KEY é obrigatório'),
  PAGSMILE_WEBHOOK_SECRET: z.string().min(16, 'PAGSMILE_WEBHOOK_SECRET precisa ter pelo menos 16 caracteres'),
  PAGSMILE_TIMEOUT_MS: z.coerce.number().int().positive().default(15000),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Variáveis de ambiente inválidas:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

module.exports = parsed.data;
