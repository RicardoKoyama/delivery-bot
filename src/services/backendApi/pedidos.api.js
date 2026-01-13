const axios = require('axios');

const api = axios.create({
  baseURL: process.env.BACKEND_BASE_URL + '/api/bot',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': process.env.BOT_API_KEY,
  },
});

async function criarDraft({ clienteId, enderecoId }) {
  const { data } = await api.post('/pedidos/draft', {
    id_cliente: clienteId,
    id_cliente_endereco: enderecoId || null,
  });
  if (!data?.id) throw new Error('Falha ao criar draft');
  return data; // { id }
}

async function adicionarItem({ pedidoId, produtoId, quantidade }) {
  const { data } = await api.post(`/pedidos/${pedidoId}/itens`, {
    id_produto: produtoId,
    quantidade,
  });
  return data; // pedido + itens
}

async function removerItem({ pedidoId, produtoId }) {
  const { data } = await api.delete(`/pedidos/${pedidoId}/itens/${produtoId}`);
  return data;
}

async function obterPedido(pedidoId) {
  const { data } = await api.get(`/pedidos/${pedidoId}`);
  return data;
}

async function confirmarPedido({
  pedidoId,
  idTipoPagamento,
  idTipoEntrega,
  enderecoId,
  observacao,
  trocoPara,
  valorPago,
  idStatus,
}) {
  const { data } = await api.patch(`/pedidos/${pedidoId}/confirmar`, {
    id_tipo_pagamento: idTipoPagamento,
    id_tipo_entrega: idTipoEntrega,
    id_cliente_endereco: enderecoId || null,
    observacao: observacao || null,
    troco_para: trocoPara || null,
    valor_pago: valorPago || null,
    id_status: idStatus || null,
  });
  return data;
}

module.exports = {
  criarDraft,
  adicionarItem,
  removerItem,
  obterPedido,
  confirmarPedido,
};
