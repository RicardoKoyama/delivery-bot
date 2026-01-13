const stopwords = require('./stopwords');
const { normalizeText } = require('./normalizer');
const { classifyIntent } = require('./intentClassifier');

// extrai pares (qtd + termo) e termos soltos
function tokenizeWithQuantities(normalized) {
  const parts = normalized.split(' ').filter(Boolean);

  const items = [];
  let i = 0;

  while (i < parts.length) {
    const maybeNum = parts[i];
    const num = /^\d+$/.test(maybeNum) ? parseInt(maybeNum, 10) : null;

    if (num !== null && i + 1 < parts.length) {
      const term = parts[i + 1];
      items.push({ term, qty: Math.max(1, num) });
      i += 2;
      continue;
    }

    items.push({ term: parts[i], qty: 1 });
    i += 1;
  }

  return items;
}

function buildCandidatePhrases(normalized) {
  // também cria bigramas pra capturar "coca lata", "x bacon"
  const words = normalized.split(' ').filter(Boolean);
  const phrases = [];

  for (let i = 0; i < words.length; i++) {
    phrases.push(words[i]);
    if (i + 1 < words.length) phrases.push(`${words[i]} ${words[i + 1]}`);
    if (i + 2 < words.length) phrases.push(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }

  // remove duplicatas preservando ordem
  return [...new Set(phrases)];
}

function removeStopwords(normalized) {
  const words = normalized.split(' ').filter(Boolean);
  const kept = words.filter(w => !stopwords.has(w));
  return kept.join(' ');
}

function parsePedidoHumanizado({ texto, sinonimosIndex }) {
  const intent = classifyIntent(texto);

  const normalized = normalizeText(texto);
  const filtered = removeStopwords(normalized);

  // sem nada útil
  if (!filtered) {
    return {
      intent,
      confianca: 0,
      itens: [],
      pendencias: ['SEM_CONTEUDO'],
      ambiguidades: [],
      observacoes: [],
      debug: { normalized, filtered },
    };
  }

  // frases candidatas (unigram/bigram/trigram)
  const phrases = buildCandidatePhrases(filtered);

  // tenta casar frases com sinônimos
  const bySinonimo = sinonimosIndex?.bySinonimo;
  const matches = [];
  const ambiguidades = [];

  // Preferência por frases maiores: trigram > bigram > unigram
  const sortedPhrases = [...phrases].sort((a, b) => b.split(' ').length - a.split(' ').length);

  const usedPhrase = new Set();

  for (const phrase of sortedPhrases) {
    const key = phrase.trim();
    if (!key || usedPhrase.has(key)) continue;

    const found = bySinonimo?.get(key);
    if (!found || !found.length) continue;

    // marca como usada para não duplicar
    usedPhrase.add(key);

    if (found.length === 1) {
      matches.push({
        id_produto: found[0].id_produto,
        descricao: found[0].descricao,
        phrase: key,
        score: key.split(' ').length >= 2 ? 1.2 : 1.0,
      });
    } else {
      ambiguidades.push({
        phrase: key,
        opcoes: found,
      });
    }
  }

  // Quantidade: heurística simples por “n + termo”
  const qtyTokens = tokenizeWithQuantities(filtered);
  const qtyByPhrase = new Map();
  for (const t of qtyTokens) {
    qtyByPhrase.set(t.term, (qtyByPhrase.get(t.term) || 0) + t.qty);
  }

  // agrega por produto
  const byProduto = new Map();
  for (const m of matches) {
    const current = byProduto.get(m.id_produto) || {
      id_produto: m.id_produto,
      descricao: m.descricao,
      quantidade: 0,
      score: 0,
      phrases: [],
    };

    // tenta quantidade pelo primeiro token do phrase (fallback 1)
    const firstToken = m.phrase.split(' ')[0];
    const qty = qtyByPhrase.get(firstToken) || 1;

    current.quantidade += qty;
    current.score += m.score;
    current.phrases.push(m.phrase);

    byProduto.set(m.id_produto, current);
  }

  const itens = [...byProduto.values()];

  // confiança: simples e previsível
  // - baseia na proporção "itens encontrados" vs "sinais de pedido"
  // - penaliza ambiguidades
  const baseSignals = filtered.split(' ').filter(Boolean).length;
  const foundSignals = itens.length ? Math.min(baseSignals, itens.length * 2) : 0;

  let confianca = baseSignals > 0 ? (foundSignals / baseSignals) : 0;
  confianca = Math.min(1, confianca + (itens.length ? 0.35 : 0)); // bônus por ter ao menos 1 item
  if (ambiguidades.length) confianca -= 0.25;
  confianca = Math.max(0, Math.min(1, confianca));

  const pendencias = [];
  if (!itens.length && !ambiguidades.length) pendencias.push('NAO_IDENTIFICOU_ITENS');
  if (ambiguidades.length) pendencias.push('AMBIGUIDADE_PRODUTO');

  return {
    intent,
    confianca,
    itens: itens.map(i => ({
      id_produto: i.id_produto,
      descricao: i.descricao,
      quantidade: i.quantidade,
      score: Number(i.score.toFixed(2)),
    })),
    pendencias,
    ambiguidades,
    observacoes: [],
    debug: { normalized, filtered },
  };
}

module.exports = { parsePedidoHumanizado };
