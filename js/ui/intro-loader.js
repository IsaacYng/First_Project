/* ==========================================================================
   js/ui/intro-loader.js
   Intro loader percent counter + dismissal (plain script, runs during parse)
   ========================================================================== */

/* Intro loader: animated percent counter + dismissal */
window.addEventListener('DOMContentLoaded', () => {
  const overlay = document.getElementById('adminLoader');
  const percentEl = document.getElementById('intro-percent');
  const totalMs = 2300;
  const startMs = performance.now();

  function tickPercent(now) {
    const elapsed = now - startMs;
    const pct = Math.min(100, Math.round((elapsed / totalMs) * 100));
    if(percentEl) percentEl.textContent = pct + '%';
    if(elapsed < totalMs) requestAnimationFrame(tickPercent);
  }
  requestAnimationFrame(tickPercent);

  setTimeout(() => {
    overlay?.classList.add('fade-out');
  }, totalMs);
});
