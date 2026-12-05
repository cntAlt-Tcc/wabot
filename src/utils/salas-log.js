import { readSettings } from '../settings.js';
import { getSocket } from '../connection.js';
import logger from '../logger.js';

/**
 * Envia um registro para o grupo de logs configurado. Falha de log nunca pode
 * interromper a criação ou o gerenciamento da sala, por isso tudo é engolido.
 */
export async function sendLog(text) {
  try {
    const settings = await readSettings();
    if (!settings.cupulaLogGroup) return false;
    const sock = getSocket();
    if (!sock?.user) return false;
    await sock.sendMessage(settings.cupulaLogGroup, { text });
    return true;
  } catch (error) {
    logger.warn(`Falha ao enviar log de salas: ${error.message}`);
    return false;
  }
}

export default { sendLog };
