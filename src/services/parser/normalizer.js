function removeAcentos(str) {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function normalizeText(str) {
  const s = removeAcentos(str)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ') // remove pontuação, mantém letras/números
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

module.exports = { normalizeText };
