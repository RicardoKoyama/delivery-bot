const { Client, LocalAuth } = require('whatsapp-web.js');
const path = require('path');

function createClient() {
  const client = new Client({
    puppeteer: {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage'
      ]
    },
    authStrategy: new LocalAuth({
      dataPath: path.join(process.cwd(), 'sessions')
    })
  });

  return client;
}

module.exports = createClient;
