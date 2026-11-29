// Integração com o gateway Pagsmile (Payin / Pix).
//
// É o ÚNICO arquivo do projeto que conhece a URL, as credenciais, os nomes de campos
// e os status da Pagsmile. O resto do código só usa as funções exportadas aqui, que
// recebem e devolvem dados no NOSSO formato. Trocar de gateway mexe só neste arquivo.
//
// Documentação:
// - Criar Pix:       https://docs.pagsmile.com/reference/payin/submit-a-payin/brazil/pix
// - Consultar:       https://docs.pagsmile.com/reference/payin/payin-detail
// - Status:          https://docs.pagsmile.com/reference/payin/data/payin-status
// - Notificação:     https://docs.pagsmile.com/reference/payin/notification
// - Assinatura:      https://docs.pagsmile.com/reference/payin/notification/security
const crypto = require('node:crypto');
const env = require('../config/env');
const AppError = require('../errors/AppError');

// Na Pagsmile, o resultado vem no campo "code" do JSON (mesmo os erros vêm com HTTP 200).
const SUCCESS_CODE = '10000';

const UNAVAILABLE_MSG =
  'O gateway de pagamento está indisponível no momento. Tente novamente em alguns minutos.';

/**
 * Status da Pagsmile -> status interno da loja.
 * Status que não aparecem aqui (REFUSE_FAILED, REFUND_PROCESSING, status de cartão...)
 * devolvem null: o evento é registrado, mas o status do pagamento não muda.
 */
const STATUS_MAP = {
  INITIAL: 'pending', // pedido criado, aguardando dados do usuário
  PROCESSING: 'pending', // aguardando a confirmação do pagamento
  SUCCESS: 'approved',
  EXPIRED: 'expired',
  CANCEL: 'cancelled',
  REFUSED: 'declined',
  REFUNDED: 'refunded',
};

function mapStatus(pagsmileStatus) {
  return STATUS_MAP[pagsmileStatus] || null;
}

// Autenticação: "Basic " + base64("app_id:security_key")
function authorizationHeader() {
  const credentials = `${env.PAGSMILE_APP_ID}:${env.PAGSMILE_SECURITY_KEY}`;
  return `Basic ${Buffer.from(credentials).toString('base64')}`;
}

// A Pagsmile pede o timestamp no formato "yyyy-MM-dd HH:mm:ss".
// O locale sueco (sv-SE) já formata a data assim; usamos o horário de Brasília.
function formatTimestamp(date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

// Guardamos centavos (2990); a Pagsmile recebe texto em reais com 2 casas ("29.90").
function formatAmount(cents) {
  return (cents / 100).toFixed(2);
}

// Traduz o erro da Pagsmile em uma mensagem que o usuário entende.
// O detalhe técnico (code/sub_code) vai para o log.
function errorFor(data) {
  const sub = data.sub_code;
  if (['invalid-amount', 'amount-range-error', 'minimum-amount-exceeded', 'maximum-amount-exceeded'].includes(sub)) {
    return new AppError('O valor do pagamento foi recusado pelo gateway.', 422);
  }
  if (data.code === '90001' && String(sub) === '71012') {
    return new AppError('O CPF informado não foi aceito para pagamento via Pix. Confira o número.', 422);
  }
  return new AppError(UNAVAILABLE_MSG, 502);
}

/**
 * Faz um POST para a Pagsmile e devolve o JSON, ou lança AppError.
 * Trata três tipos de falha:
 * 1. Sem resposta (rede, DNS, tempo esgotado)          -> 502/504
 * 2. Resposta HTTP de erro ou que não é JSON          -> 502
 * 3. HTTP 200, mas com code diferente de "10000"      -> mensagem conforme o erro
 */
async function post(path, body) {
  let res;
  try {
    res = await fetch(`${env.PAGSMILE_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Authorization: authorizationHeader(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.PAGSMILE_TIMEOUT_MS),
    });
  } catch (err) {
    console.error(`[pagsmile] POST ${path} falhou sem resposta: ${err.name} ${err.message}`);
    throw new AppError(UNAVAILABLE_MSG, err.name === 'TimeoutError' ? 504 : 502);
  }

  const data = await res.json().catch(() => null);

  if (!res.ok || !data) {
    console.error(`[pagsmile] POST ${path} respondeu HTTP ${res.status}:`, data);
    throw new AppError(UNAVAILABLE_MSG, 502);
  }

  if (data.code !== SUCCESS_CODE) {
    console.error(
      `[pagsmile] POST ${path} recusado: code=${data.code} msg=${data.msg} sub_code=${data.sub_code} sub_msg=${data.sub_msg}`,
    );
    throw errorFor(data);
  }

  return data;
}

/**
 * Cria uma cobrança Pix (POST /trade/pay).
 * @param {object} p
 * @param {string} p.reference     nosso id do pagamento (vira o out_trade_no)
 * @param {number} p.amountCents   valor em centavos
 * @param {string} p.subject       título da cobrança (ex.: nome do e-book)
 * @param {string} p.buyerId       id do usuário na loja
 * @param {{ name: string, email?: string, cpf: string }} p.customer
 * @returns {{ chargeId, status, pixCode, raw }} no formato da loja
 */
async function createPixCharge({ reference, amountCents, subject, buyerId, customer }) {
  const data = await post('/trade/pay', {
    app_id: env.PAGSMILE_APP_ID,
    method: 'PIX',
    out_trade_no: reference,
    notify_url: `${env.PUBLIC_BASE_URL}/api/webhooks/pagsmile`,
    timestamp: formatTimestamp(),
    subject: subject.slice(0, 128),
    order_amount: formatAmount(amountCents),
    order_currency: 'BRL',
    buyer_id: String(buyerId),
    customer: {
      name: customer.name,
      email: customer.email,
      identify: { type: 'CPF', number: customer.cpf },
    },
  });

  if (!data.trade_no || !data.qr_code) {
    console.error('[pagsmile] Resposta sem trade_no ou qr_code:', data);
    throw new AppError('Resposta inesperada do gateway de pagamento.', 502);
  }

  // A imagem em base64 (qr_code_img) é grande e nós mesmos geramos o QR Code a partir
  // do qr_code; por isso não guardamos a imagem no banco.
  const { qr_code_img: _image, ...raw } = data;

  return {
    chargeId: data.trade_no,
    status: mapStatus(data.trade_status) || 'pending',
    pixCode: data.qr_code,
    raw,
  };
}

/**
 * Consulta o status atual de uma cobrança (POST /trade/query).
 * @returns {{ gatewayStatus: string, status: string|null, raw: object }}
 */
async function getChargeStatus({ chargeId, reference }) {
  const data = await post('/trade/query', {
    app_id: env.PAGSMILE_APP_ID,
    timestamp: formatTimestamp(),
    trade_no: chargeId,
    out_trade_no: reference,
  });
  return { gatewayStatus: data.trade_status, status: mapStatus(data.trade_status), raw: data };
}

// ---------------------------------------------------------------------------
// Notificações (webhook)
// ---------------------------------------------------------------------------

// Diferença máxima aceita entre o "t" da assinatura e o nosso relógio.
// Protege contra alguém reenviar (replay) uma notificação antiga capturada.
const SIGNATURE_TOLERANCE_SECONDS = 5 * 60;

function hmacHex(rawBody) {
  return crypto.createHmac('sha256', env.PAGSMILE_WEBHOOK_SECRET).update(rawBody).digest('hex');
}

/**
 * Confere o header "Pagsmile-Signature: t=<unix>,v2=<hmac>".
 * Passos da documentação: separar por "," e "="; calcular HMAC-SHA256 do corpo BRUTO
 * com a SecretKey; comparar com v2; conferir se o timestamp está dentro da tolerância.
 */
function verifyNotificationSignature(rawBody, header, now = Date.now()) {
  if (!rawBody || !header) return false;

  const parts = {};
  for (const element of String(header).split(',')) {
    const [prefix, value] = element.trim().split('=');
    if (prefix && value) parts[prefix] = value;
  }
  if (!parts.t || !parts.v2) return false;

  const expected = Buffer.from(hmacHex(rawBody));
  const received = Buffer.from(parts.v2);
  // timingSafeEqual: compara sem "sair cedo", para o tempo não revelar a assinatura.
  const signatureOk = expected.length === received.length && crypto.timingSafeEqual(expected, received);

  const ageSeconds = Math.abs(now / 1000 - Number(parts.t));
  return signatureOk && ageSeconds <= SIGNATURE_TOLERANCE_SECONDS;
}

/**
 * Gera o header de assinatura no mesmo formato da Pagsmile.
 * Usado pela simulação (ambiente de testes), pelo script de webhook e pelos testes.
 */
function signNotification(rawBody, timestampSeconds = Math.floor(Date.now() / 1000)) {
  return `t=${timestampSeconds},v2=${hmacHex(rawBody)}`;
}

/**
 * Monta uma notificação no formato documentado pela Pagsmile.
 * Só é usada para SIMULAR (o sandbox não permite pagar um Pix de verdade).
 */
function buildNotification({ chargeId, reference, amountCents, pagsmileStatus }) {
  return {
    amount: formatAmount(amountCents),
    out_trade_no: reference,
    method: 'PIX',
    trade_status: pagsmileStatus,
    trade_no: chargeId,
    currency: 'BRL',
    app_id: env.PAGSMILE_APP_ID,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
}

/**
 * Converte o corpo de uma notificação (já validada) para o nosso formato.
 */
function parseNotification(body) {
  return {
    chargeId: body.trade_no,
    reference: body.out_trade_no,
    gatewayStatus: body.trade_status,
    status: mapStatus(body.trade_status),
  };
}

module.exports = {
  createPixCharge,
  getChargeStatus,
  verifyNotificationSignature,
  signNotification,
  buildNotification,
  parseNotification,
  mapStatus,
  formatAmount,
  formatTimestamp,
};
