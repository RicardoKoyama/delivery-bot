require('dotenv').config();

const WhatsAppManager = require('./src/services/whatsapp/WhatsAppManager');

async function start() {
  console.log('🚀 Iniciando Delivery Bot...');
  await WhatsAppManager.start();
}

start();
