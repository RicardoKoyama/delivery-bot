const rootHandler = require('../handlers/root.handler');

async function route(message, client) {

  // Ignora mensagens do próprio bot
  if (message.fromMe) return;

  // Ignora grupos (por enquanto)
  if (message.from.endsWith('@g.us')) return;

  // Texto
  if (message.type === 'chat') {
    return rootHandler.handleText(message, client);
  }

  // Outros tipos (futuro)
}

module.exports = { route };
