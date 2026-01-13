const createClient = require('./createClient');
const messageRouter = require('../../router/message.router');
const qrcode = require('qrcode-terminal');
const axios = require('axios');

class WhatsAppManager {
  constructor() {
    this.client = null;

    this.api = axios.create({
      baseURL: process.env.BACKEND_BASE_URL + '/api/bot',
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.BOT_API_KEY
      }
    });
  }

  async reportStatus(payload) {
    try {
      await this.api.post('/whatsapp/status', {
        instance_name: process.env.BOT_INSTANCE_NAME || 'delivery_bot',
        ...payload
      });
    } catch (err) {
      console.error('❌ Erro ao reportar status WhatsApp:', err.message);
    }
  }

  async start() {
    this.client = createClient();

    // 🔹 Bot iniciando
    await this.reportStatus({ status: 'starting' });

    // 🔹 QR Code
    this.client.on('qr', async qr => {
      console.log('📸 QR Code gerado. Escaneie para conectar:\n');
      qrcode.generate(qr, { small: true });

      await this.reportStatus({
        status: 'qr',
        qr_raw: qr
      });
    });

    // 🔹 Conectado
    this.client.on('ready', async () => {
      console.log('🟢 WhatsApp conectado com sucesso!');
      await this.reportStatus({ status: 'ready' });
    });

    // 🔹 Desconectado
    this.client.on('disconnected', async reason => {
      console.log('🔴 WhatsApp desconectado:', reason);
      await this.reportStatus({ status: 'disconnected' });
    });

    // 🔹 Mensagens
    this.client.on('message', async message => {
      try {
        await messageRouter.route(message, this.client);
      } catch (err) {
        console.error('Erro ao processar mensagem:', err);
      }
    });

    // =====================================================
    // 🔘 RESET REMOTO (AQUI É O LUGAR CORRETO)
    // =====================================================
    this.resetInterval = setInterval(async () => {
      try {
        const res = await this.api.get('/whatsapp/status/json');

        const instancia = res.data.find(
          i => i.instance_name === (process.env.BOT_INSTANCE_NAME || 'delivery_bot')
        );

        if (instancia?.reset_solicitado) {
          console.log('♻️ Reset solicitado via painel');

          // Evita múltiplos resets
          clearInterval(this.resetInterval);

          await this.client.destroy();

          // PM2 ou Docker reinicia automaticamente
          process.exit(0);
        }
      } catch (err) {
        // Silencioso de propósito (não poluir log)
      }
    }, 10000); // a cada 10s

    // 🔹 Inicializa o WhatsApp
    await this.client.initialize();
  }

}

module.exports = new WhatsAppManager();
