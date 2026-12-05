import { getAccount, setCupulaKey } from '../../utils/cupula.js';
import { updateSettings } from '../../settings.js';
import { card } from '../../utils/salas-messages.js';

export default {
  name: 'ffapikey',
  description: 'Configura a API Key da Cupula (somente dono, no privado)',
  commands: ['ffapikey', 'cupulakey'],
  usage: '{prefix}ffapikey [key]',
  handle: async ({ args, fullArgs, reply, isGroup, isOwner }) => {
    if (!isOwner) {
      await reply('⚠️ Este comando é exclusivo do dono do bot.');
      return;
    }
    if (isGroup) {
      await reply('⚠️ Configure a chave no *privado* do bot, não em grupo. Assim ela não fica exposta.');
      return;
    }

    const key = (args[0] || fullArgs || '').trim();
    if (!key) {
      await reply('❌ Use *.ffapikey [key]* no privado.');
      return;
    }

    let account;
    try {
      account = await getAccount({ key });
    } catch (error) {
      await reply(card('FALHA NA CONFIGURAÇÃO', [], 'A API Key informada é inválida ou foi revogada.'));
      return;
    }

    const data = account?.data || account || {};
    await updateSettings(current => { current.cupulaApiKey = key; });
    setCupulaKey(key);

    const credits = data.unlimited ? 'Ilimitado' : `${data.credits ?? data.balance ?? 0} salas`;
    await reply(card('API KEY CONFIGURADA', [
      'Status: Conectada',
      `Conta: ${data.name || data.username || 'Integração'}`,
      `Saldo: ${credits}`
    ], 'Configuração salva com sucesso.'));
  }
};
