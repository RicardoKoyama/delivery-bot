const { normalizeText } = require('./normalizer');

function classifyIntent(raw) {
  const text = normalizeText(raw);

  // confirmações rápidas
  if (['sim','s','ok','confirmar','confirmo','pode'].includes(text)) return 'CONFIRMAR';
  if (['nao','não','n','cancelar','cancela','desistir'].includes(text)) return 'CANCELAR';

  // status
  if (text.includes('meu pedido') || text.includes('andamento') || text.includes('status')) return 'STATUS';

  // alteração
  if (text.includes('alterar') || text.includes('mudar') || text.includes('trocar')) return 'ALTERAR';

  // padrão
  return 'NOVO_PEDIDO';
}

module.exports = { classifyIntent };
