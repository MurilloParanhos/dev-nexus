// Só aceita redirecionar para caminhos internos ("/algo"). Sem essa checagem,
// alguém poderia mandar um link que leva a vítima para um site falso
// (ex.: returnTo=https://site-falso.com ou //site-falso.com) — o "open redirect".
function safeRedirect(path, fallback = '/') {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')
    ? path
    : fallback;
}

module.exports = safeRedirect;
