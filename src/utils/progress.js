import logger from '../logger.js';

const BAR_WIDTH = 20;

/** Barra de progresso simples: [####................] 16/64 | 25% */
export function progressBar(done, total, width = BAR_WIDTH) {
  const safeTotal = Number(total) > 0 ? Number(total) : 0;
  const safeDone = Math.min(Math.max(0, Number(done) || 0), safeTotal);
  const ratio = safeTotal ? safeDone / safeTotal : 1;
  const filled = Math.round(ratio * width);
  const percent = Math.round(ratio * 100);
  return `[${'#'.repeat(filled)}${'.'.repeat(width - filled)}] ${safeDone}/${safeTotal} | ${percent}%`;
}

/** Chama `log` a cada `step` por cento (e sempre no fim), para não inundar o log. */
export function createProgressReporter(total, log, step = 10) {
  let lastPercent = -1;
  return done => {
    const percent = total ? Math.round((done / total) * 100) : 100;
    const finished = done >= total;
    if (!finished && lastPercent >= 0 && percent - lastPercent < step) return;
    lastPercent = percent;
    log(progressBar(done, total));
  };
}

// ---------------------------------------------------------------------------
// Caixa de progresso editada no chat (figurinha demorada)

const BOX_WIDTH = 22;
const LINE = '╭━─━─────────────━─━╮';
const FOOT = '╰━─━─────────────━─━╯';

function blockBar(percent) {
  const filled = Math.round((BOX_WIDTH * percent) / 100);
  return `${'█'.repeat(filled)}${'░'.repeat(BOX_WIDTH - filled)}`;
}

/** Caixa de progresso do jeito que aparece no chat, com o total em 3 dígitos. */
export function progressText({ title, step, percent }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return [
    LINE,
    `╰╮ _${title}_`,
    LINE,
    `┃ ${step} [ ${String(value).padStart(3, '0')}/100 ]`,
    FOOT,
    LINE,
    `┃${blockBar(value)}`,
    FOOT
  ].join('\n');
}

/**
 * Mensagem de progresso editável. O WhatsApp não aceita edições em paralelo,
 * então elas entram em fila e só saem quando o percentual muda — na prática,
 * de 25% em 25%.
 */
export async function startProgress(socket, jid, title) {
  let current = -1;
  let step = 'Preparando';
  let heading = title;
  let chain = Promise.resolve();

  let sent = null;
  if (typeof socket?.sendMessage === 'function') {
    sent = await socket
      .sendMessage(jid, { text: progressText({ title: heading, step, percent: 0 }) })
      .catch(error => {
        logger.warn(`progresso: não consegui enviar a mensagem (${error.message})`);
        return null;
      });
  }
  const key = sent?.key || null;
  if (key) current = 0;

  const render = (percent, nextStep, nextTitle) => {
    step = nextStep || step;
    heading = nextTitle || heading;
    const value = Math.max(0, Math.min(100, Math.round(percent)));
    if (!key || value === current) return chain;
    current = value;
    chain = chain
      .then(() => socket.sendMessage(jid, { text: progressText({ title: heading, step, percent: value }), edit: key }))
      .catch(error => {
        logger.warn(`progresso: edição falhou (${error.message})`);
      });
    return chain;
  };

  return {
    get key() {
      return key;
    },
    // 25% em 25%: edição a cada 1% só faria o WhatsApp engasgar.
    update: (percent, nextStep, nextTitle) => render(Math.round(percent / 25) * 25, nextStep, nextTitle),
    close: nextStep => render(100, nextStep),
    fail: nextStep => render(current, nextStep)
  };
}

export default { progressBar, createProgressReporter, progressText, startProgress };
