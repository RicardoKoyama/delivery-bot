const { pool } = require('../../db/pg');

let cache = null;
let cacheAt = 0;

async function loadSinonimosFromDB() {
  const { rows } = await pool.query(
    `
    SELECT
      ps.id_produto,
      p.descricao AS produto_descricao,
      lower(ps.sinonimo) AS sinonimo
    FROM public.produto_sinonimo ps
    JOIN public.produtos p ON p.id = ps.id_produto
    WHERE ps.ativo = true
      AND p.ativo = true
    `
  );

  // index por sinonimo (string) -> lista de produtos (para ambiguidade)
  const bySinonimo = new Map();

  for (const r of rows) {
    const key = (r.sinonimo || '').trim();
    if (!key) continue;

    if (!bySinonimo.has(key)) bySinonimo.set(key, []);
    bySinonimo.get(key).push({
      id_produto: r.id_produto,
      descricao: r.produto_descricao,
    });
  }

  return { bySinonimo };
}

async function getSinonimosCached({ ttlMs = 5 * 60 * 1000 } = {}) {
  const now = Date.now();
  if (cache && (now - cacheAt) < ttlMs) return cache;

  cache = await loadSinonimosFromDB();
  cacheAt = now;
  return cache;
}

async function forceReloadSinonimos() {
  cache = await loadSinonimosFromDB();
  cacheAt = Date.now();
  return cache;
}

module.exports = {
  getSinonimosCached,
  forceReloadSinonimos,
};
  