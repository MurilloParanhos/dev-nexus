const { z } = require('zod');
const authService = require('../services/auth.service');
const AppError = require('../errors/AppError');
const { registerSchema, loginSchema } = require('../validators/auth.schemas');
const safeRedirect = require('../utils/safeRedirect');

// Converte o erro do zod em { campo: 'mensagem' } para mostrar ao lado de cada campo.
function fieldErrors(zodError) {
  const { fieldErrors: errors } = z.flattenError(zodError);
  return Object.fromEntries(Object.entries(errors).map(([field, msgs]) => [field, msgs[0]]));
}

// Inicia a sessão do usuário logado.
// regenerate() troca o ID da sessão no login: protege contra "session fixation"
// (quando um atacante planta um ID de sessão conhecido no navegador da vítima).
// Como o regenerate() apaga a sessão antiga, guardamos o carrinho antes e
// colocamos de volta na sessão nova — assim quem montou o carrinho sem login não perde nada.
function startSession(req, user) {
  const cart = req.session.cart;
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.user = user;
      if (cart) req.session.cart = cart;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

function showRegister(req, res) {
  res.render('auth/register', { title: 'Criar conta', errors: {}, values: {} });
}

async function register(req, res) {
  // Devolvemos o que a pessoa digitou (menos a senha) para ela não ter que redigitar.
  const values = { name: req.body.name, email: req.body.email };
  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).render('auth/register', {
      title: 'Criar conta',
      errors: fieldErrors(parsed.error),
      values,
    });
  }

  try {
    const user = await authService.register(parsed.data);
    // Como no login: volta para onde a pessoa estava (ex.: o carrinho).
    const returnTo = safeRedirect(req.session.returnTo);
    await startSession(req, user);
    return res.redirect(returnTo);
  } catch (err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).render('auth/register', {
        title: 'Criar conta',
        errors: { email: err.message },
        values,
      });
    }
    throw err; // erro inesperado: segue para o tratamento de erros do Express
  }
}

function showLogin(req, res) {
  res.render('auth/login', { title: 'Entrar', errors: {}, values: {} });
}

async function login(req, res) {
  const values = { email: req.body.email };
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).render('auth/login', {
      title: 'Entrar',
      errors: fieldErrors(parsed.error),
      values,
    });
  }

  try {
    const user = await authService.login(parsed.data);
    // Guarda para onde a pessoa queria ir ANTES do regenerate(), que apaga a sessão antiga.
    const returnTo = safeRedirect(req.session.returnTo);
    await startSession(req, user);
    return res.redirect(returnTo);
  } catch (err) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).render('auth/login', {
        title: 'Entrar',
        errors: { form: err.message },
        values,
      });
    }
    throw err;
  }
}

function logout(req, res, next) {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('sid');
    return res.redirect('/');
  });
}

module.exports = { showRegister, register, showLogin, login, logout };
