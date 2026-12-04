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

export default { progressBar, createProgressReporter };
