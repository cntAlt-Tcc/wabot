import { getAccount } from '../../utils/cupula.js';
import { applyCupulaKey } from '../../utils/salas-helpers.js';
import { saldo } from '../../utils/salas-messages.js';

export default {
  name: 'saldosalas',
  description: 'Consulta os créditos da Cupula API',
  commands: ['saldosalas', 'saldos'],
  usage: '{prefix}saldosalas',
  handle: async ({ reply, settings }) => {
    if (!applyCupulaKey(settings)) {
      await reply('❌ API Key não configurada. Use *.ffapikey [key]* no privado.');
      return;
    }

    try {
      const account = await getAccount();
      await reply(saldo({ account: account?.data || account }));
    } catch (error) {
      await reply(`❌ Não foi possível consultar o saldo: ${error.message}`);
    }
  }
};
