const { pool } = require('../../db/pg');

function extrairFrom(message) {
  const raw = message.from || '';
  const [id, sufixo] = raw.split('@');
  return {
    raw,
    id: (id || '').replace(/\D/g, ''),
    tipo: sufixo, // 'c.us' | 'lid'
  };
}

function telefoneValido(txt) {
  const n = (txt || '').replace(/\D/g, '');
  return n.length >= 10 && n.length <= 13 ? n : null;
}

async function buscarTelefonePorLid(lid) {
  const { rows } = await pool.query(
    `
    SELECT telefone
    FROM public.whatsapp_identidade
    WHERE lid = $1 AND ativo = true
    LIMIT 1
    `,
    [lid]
  );
  return rows[0]?.telefone || null;
}

async function criarOuAtualizarVinculo({ telefone, lid }) {
  // se já existir o vínculo, não duplica
  await pool.query(
    `
    INSERT INTO public.whatsapp_identidade (telefone, lid)
    VALUES ($1, $2)
    ON CONFLICT (lid) DO UPDATE
      SET telefone = EXCLUDED.telefone,
          ativo = true,
          data_vinculo = now()
    `,
    [telefone, lid]
  );
}

/**
 * Resolve a identidade WhatsApp:
 * - retorna telefone quando conhecido
 * - indica se precisa validar telefone
 */
async function resolveIdentidadeWhatsApp(message) {
  const { id, tipo } = extrairFrom(message);

  // Caso 1: veio telefone direto
  if (tipo === 'c.us') {
    return {
      telefone: id,
      precisaValidar: false,
      lid: null,
    };
  }

  // Caso 2: veio LID
  if (tipo === 'lid') {
    const telefone = await buscarTelefonePorLid(id);
    if (telefone) {
      return {
        telefone,
        precisaValidar: false,
        lid: id,
      };
    }

    // LID desconhecido
    return {
      telefone: null,
      precisaValidar: true,
      lid: id,
    };
  }

  // fallback
  return {
    telefone: null,
    precisaValidar: true,
    lid: id || null,
  };
}

module.exports = {
  resolveIdentidadeWhatsApp,
  criarOuAtualizarVinculo,
  telefoneValido,
};
