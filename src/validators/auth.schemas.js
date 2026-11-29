const { z } = require('zod');

// trim() remove espaços nas pontas; toLowerCase() evita que "Ana@x.com" e
// "ana@x.com" virem duas contas diferentes. Depois, o pipe() valida o formato.
const email = z
  .string('Informe o e-mail')
  .trim()
  .toLowerCase()
  .max(254, 'E-mail longo demais') // 254 = tamanho máximo de um e-mail válido
  .pipe(z.email('Informe um e-mail válido'));

const registerSchema = z.object({
  name: z
    .string('Informe o nome')
    .trim()
    .min(2, 'O nome precisa ter pelo menos 2 caracteres')
    .max(100, 'O nome pode ter no máximo 100 caracteres'),
  email,
  password: z
    .string('Informe a senha')
    .min(8, 'A senha precisa ter pelo menos 8 caracteres')
    // O bcrypt só considera os primeiros 72 bytes da senha; acima disso, o resto seria ignorado.
    .max(72, 'A senha pode ter no máximo 72 caracteres'),
});

const loginSchema = z.object({
  email,
  password: z.string('Informe a senha').min(1, 'Informe a senha'),
});

module.exports = { registerSchema, loginSchema };
