/* ==========================================================================
   js/ui/frozen-tables.js
   Sizes each big table's card so that its bottom edge lands exactly at the
   bottom of the work area (above the frozen footer). The rows then scroll
   inside the card. Layout only — no data or logic is touched.
   ========================================================================== */
'use strict';
(function(){
  const MIN_H = 260, SELECTOR = '.sec-panel.active .yng-card-shell > .overflow-x-auto';
  let raf = 0;
  function fit(){
    raf = 0;
    const ms = document.querySelector('.main-scroll'); if(!ms) return;
    const wraps = document.querySelectorAll('.yng-card-shell > .overflow-x-auto');
    if(window.innerWidth <= 768){ wraps.forEach(w=>{ w.style.maxHeight = ''; }); return; }   // phones: cards, normal page scroll
    document.querySelectorAll(SELECTOR).forEach(w=>{
      if(!w.querySelector('table')) return;
      const top = w.getBoundingClientRect().top - ms.getBoundingClientRect().top + ms.scrollTop;
      const host = w.closest('.sec-panel'); const pb = host && host.parentElement ? (parseFloat(getComputedStyle(host.parentElement).paddingBottom) || 0) : 0;
      let h = Math.max(MIN_H, Math.floor(ms.clientHeight - top - pb - 8));
      w.style.maxHeight = h + 'px';
      // the section may add its own bottom padding: trim whatever still overflows so the page itself doesn't scroll
      const over = ms.scrollHeight - ms.clientHeight;
      if(over > 0 && h - over >= MIN_H) w.style.maxHeight = (h - over) + 'px';
    });
  }
  const queue = ()=>{ if(!raf) raf = requestAnimationFrame(fit); };
  window.addEventListener('resize', queue);
  // page switches (the active section changes) and toolbar re-wraps
  new MutationObserver(()=>{ queue(); setTimeout(queue, 400); }).observe(document.querySelector('.main-scroll') || document.body, { subtree:true, attributes:true, attributeFilter:['class'] });
  if(window.ResizeObserver){
    const ro = new ResizeObserver(queue);
    const ms = document.querySelector('.main-scroll'); if(ms) ro.observe(ms);
    document.querySelectorAll('.yng-card-shell').forEach(c=>{ [...c.children].forEach(ch=>{ if(!ch.classList.contains('overflow-x-auto') && !ch.classList.contains('top-hscroll')) ro.observe(ch); }); });
  }
  queue(); setTimeout(queue, 600);
})();
