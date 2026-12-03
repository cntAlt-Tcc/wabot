import { logout } from '../../connection.js';

export default {
  name: 'logout',
  description: 'Desconecta o WhatsApp e apaga a sessão salva',
  commands: ['logout', 'desconectar'],
  usage: '{prefix}logout',
  handle: async ({ reply }) => {
    await reply('🚪 Desconectando o WhatsApp. Use o /painel para conectar outro número.');
    await logout().catch(() => {});
  }
};
