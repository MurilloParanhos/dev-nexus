// Protege rotas que exigem login.
// - Na API (/api/...): responde 401 em JSON.
// - Nas páginas: guarda o endereço que a pessoa queria abrir e manda para o login;
//   depois de entrar, ela volta para onde estava.
function requireAuth(req, res, next) {
  if (req.session.user) return next();

  if (req.originalUrl.startsWith('/api/')) {
    return res.status(401).json({ error: 'Não autenticado' });
  }

  if (req.method === 'GET') {
    req.session.returnTo = req.originalUrl;
  }
  return res.redirect('/login');
}

module.exports = requireAuth;
