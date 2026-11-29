// Validação de CPF pelos dígitos verificadores.
//
// O CPF tem 11 dígitos: 9 de base + 2 verificadores calculados a partir da base.
// Conferir os verificadores pega erros de digitação ANTES de chamar o gateway.

// Remove pontos, traço e espaços: "110.323.418-82" -> "11032341882"
function onlyDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function isValidCpf(value) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11) return false;
  // Sequências repetidas (000..., 111...) passam no cálculo, mas não são CPFs válidos.
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  // Calcula um dígito verificador: soma ponderada dos dígitos anteriores.
  const checkDigit = (length) => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) {
      sum += Number(cpf[i]) * (length + 1 - i);
    }
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };

  return checkDigit(9) === Number(cpf[9]) && checkDigit(10) === Number(cpf[10]);
}

// "11032341882" -> "110.323.418-82" (para exibir no formulário)
function formatCpf(value) {
  const cpf = onlyDigits(value);
  return cpf.length === 11 ? cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : value;
}

module.exports = { onlyDigits, isValidCpf, formatCpf };
