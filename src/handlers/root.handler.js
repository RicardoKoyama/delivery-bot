const { pool } = require('../db/pg');

const {
  getSessaoByTelefone,
  upsertSessao,
  clearSessao
} = require('../services/state/sessao.repo');

const {
  getSinonimosCached
} = require('../services/parser/sinonimos.repo');

const {
  parsePedidoHumanizado
} = require('../services/parser/parserHumanizado');

const pedidosApi =
  require('../services/backendApi/pedidos.api');

const {
  resolveIdentidadeWhatsApp,
  criarOuAtualizarVinculo,
  telefoneValido
} = require('../services/whatsapp/identidade.service');

/* ======================================================
   Helpers de domínio
====================================================== */

async function buscarClientePorTelefone(telefone) {
  const { rows } = await pool.query(
    `
    SELECT id, nome
    FROM clientes
    WHERE regexp_replace(telefone, '\\D', '', 'g') = $1
      AND ativo = true
    LIMIT 1
    `,
    [telefone]
  );
  return rows[0] || null;
}

async function buscarEnderecoPrincipal(clienteId) {
  const { rows } = await pool.query(
    `
    SELECT id, endereco, numero, bairro, cidade
    FROM clientes_endereco
    WHERE id_cliente = $1
      AND ativo = true
      AND principal = true
    LIMIT 1
    `,
    [clienteId]
  );
  return rows[0] || null;
}

function formatEndereco(e) {
  if (!e) return '';
  return [
    e.endereco,
    e.numero ? `nº ${e.numero}` : null,
    e.bairro,
    e.cidade
  ].filter(Boolean).join(' - ');
}

/* ======================================================
   Handler principal
====================================================== */

async function handleText(message) {
  const texto = (message.body || '').trim();

  /* ---------- IDENTIDADE WHATSAPP ---------- */
  const identidade = await resolveIdentidadeWhatsApp(message);

  if (identidade.precisaValidar) {
    const tel = telefoneValido(texto);

    if (tel && identidade.lid) {
      await criarOuAtualizarVinculo({
        telefone: tel,
        lid: identidade.lid
      });

      return message.reply(
        '✅ Número confirmado com sucesso!\n' +
        'Agora você pode continuar seu pedido.'
      );
    }

    return message.reply(
      '👋 Olá!\n\n' +
      'Para continuar, preciso confirmar seu *número de telefone*.\n\n' +
      '📱 Envie apenas os números (DDD + telefone).\n' +
      'Exemplo: 14996655659'
    );
  }

  const telefone = identidade.telefone;
  console.log(`📩 Mensagem de ${telefone}: ${texto}`);

  /* ---------- ESTADO ---------- */
  const sessao = await getSessaoByTelefone(telefone);

  /* ---------- CONFIRMAÇÃO DO PEDIDO ---------- */
  if (sessao?.etapa === 'CONFIRMACAO_PEDIDO') {
    const op = texto.replace(/\s+/g, '').toLowerCase();

    if (op === '1' || op === 'sim' || op === 'ok') {
      await upsertSessao({
        telefone,
        etapa: 'ESCOLHER_PAGAMENTO',
        contexto: sessao.contexto
      });

      return message.reply(
        'Qual a forma de pagamento?\n\n' +
        '1️⃣ Dinheiro\n' +
        '2️⃣ PIX\n' +
        '3️⃣ Cartão'
      );
    }

    if (op === '0' || op.includes('cancel')) {
      await clearSessao(telefone);
      return message.reply('❌ Pedido cancelado.');
    }

    return message.reply(
      'Responda:\n' +
      '1️⃣ Confirmar\n' +
      '0️⃣ Cancelar'
    );
  }

  /* ---------- ESCOLHA DE PAGAMENTO ---------- */
  if (sessao?.etapa === 'ESCOLHER_PAGAMENTO') {
    const mapaPagamento = {
      '1': 1, // Dinheiro
      '2': 2, // PIX
      '3': 3  // Cartão
    };

    const idTipoPagamento = mapaPagamento[texto.trim()];
    if (!idTipoPagamento) {
      return message.reply('Escolha inválida. Responda 1, 2 ou 3.');
    }

    try {
      await pedidosApi.confirmarPedido({
        pedidoId: sessao.contexto.pedido_id,
        idTipoPagamento,
        idTipoEntrega: 1, // entrega padrão
        enderecoId: sessao.contexto.endereco_id
      });

      await clearSessao(telefone);

      return message.reply(
        '✅ Pedido confirmado com sucesso!\n' +
        'Em breve entraremos em contato.'
      );
    } catch (e) {
      console.error(e);
      return message.reply(
        '❌ Não consegui confirmar seu pedido. Tente novamente.'
      );
    }
  }

  /* ---------- CLIENTE ---------- */
  const cliente = await buscarClientePorTelefone(telefone);
  if (!cliente) {
    return message.reply(
      '👋 Olá!\n\n' +
      'Para fazer pedidos, preciso do seu cadastro.\n' +
      'Por favor, entre em contato com o atendimento.'
    );
  }

  /* ---------- PARSER ---------- */
  const sinonimos = await getSinonimosCached();
  const parsed = parsePedidoHumanizado({
    texto,
    sinonimosIndex: sinonimos
  });

  if (parsed.intent !== 'NOVO_PEDIDO' || parsed.confianca < 0.6) {
    return message.reply(
      `Olá ${cliente.nome}! 👋\n\n` +
      'Você pode escrever algo como:\n' +
      '"quero um xbacon e uma coca lata"'
    );
  }

  if (!parsed.itens.length) {
    return message.reply(
      'Não consegui identificar os itens do pedido.\n' +
      'Exemplo: "2 xbacon e 1 coca lata"'
    );
  }

  /* ---------- ENDEREÇO ---------- */
  const endereco = await buscarEnderecoPrincipal(cliente.id);
  if (!endereco) {
    return message.reply(
      'Encontrei os itens 👍\n' +
      'Mas não achei um endereço cadastrado.\n' +
      'Entre em contato com o atendimento.'
    );
  }

  /* ---------- DRAFT / ITENS ---------- */
  let pedidoId = sessao?.contexto?.pedido_id;

  try {
    if (!pedidoId) {
      const draft = await pedidosApi.criarDraft({
        clienteId: cliente.id,
        enderecoId: endereco.id
      });
      pedidoId = draft.id;
    }

    for (const item of parsed.itens) {
      await pedidosApi.adicionarItem({
        pedidoId,
        produtoId: item.id_produto,
        quantidade: item.quantidade
      });
    }

    const pedidoAtual = await pedidosApi.obterPedido(pedidoId);
    const total = Number(pedidoAtual.valor_total || 0)
      .toFixed(2)
      .replace('.', ',');

    let itensTxt = '';
    pedidoAtual.itens.forEach(i => {
      itensTxt += `• ${i.descricao} (${i.quantidade}x)\n`;
    });

    await upsertSessao({
      telefone,
      etapa: 'CONFIRMACAO_PEDIDO',
      contexto: {
        pedido_id: pedidoId,
        cliente_id: cliente.id,
        endereco_id: endereco.id
      }
    });

    return message.reply(
      `Entendi assim 👇\n\n` +
      `${itensTxt}\n` +
      `📍 Entrega:\n${formatEndereco(endereco)}\n\n` +
      `💰 Total: R$ ${total}\n\n` +
      `Está correto?\n` +
      `1️⃣ Confirmar\n` +
      `0️⃣ Cancelar`
    );

  } catch (e) {
    console.error(e);
    return message.reply(
      '❌ Tive um problema ao montar seu pedido.\n' +
      'Tente novamente em instantes.'
    );
  }
}

module.exports = { handleText };
