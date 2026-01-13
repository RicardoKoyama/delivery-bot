const { pool } = require('../../db/pg');

async function getSessaoByTelefone(telefone) {
  const { rows } = await pool.query(
    `
    SELECT telefone, etapa, contexto, data_atualizacao
    FROM public.whatsapp_sessao
    WHERE telefone = $1
    LIMIT 1
    `,
    [telefone]
  );
  return rows[0] || null;
}

async function upsertSessao({ telefone, etapa, contexto }) {
  const { rows } = await pool.query(
    `
    INSERT INTO public.whatsapp_sessao (telefone, etapa, contexto, data_atualizacao)
    VALUES ($1, $2, $3::jsonb, now())
    ON CONFLICT (telefone)
    DO UPDATE SET
      etapa = EXCLUDED.etapa,
      contexto = EXCLUDED.contexto,
      data_atualizacao = now()
    RETURNING telefone, etapa, contexto, data_atualizacao
    `,
    [telefone, etapa, JSON.stringify(contexto || {})]
  );
  return rows[0];
}

async function clearSessao(telefone) {
  await pool.query(`DELETE FROM public.whatsapp_sessao WHERE telefone = $1`, [telefone]);
}

module.exports = {
  getSessaoByTelefone,
  upsertSessao,
  clearSessao,
};
