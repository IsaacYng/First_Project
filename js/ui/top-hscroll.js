/* ==========================================================================
   js/ui/top-hscroll.js
   A second, mirrored left-right scrollbar at the TOP of every wide table,
   pinned (sticky) while you scroll down — so you never have to scroll all
   the way to the bottom of a 200-row table just to slide the table sideways.
   Display-only: it only moves the table's scrollLeft; no data, no logic.
   ========================================================================== */
'use strict';
(function(){
  function attach(w){
    if(w.dataset.topHscroll || !w.querySelector('table') || !w.parentNode) return;
    w.dataset.topHscroll = '1';
    const bar = document.createElement('div');
    bar.className = 'top-hscroll';
    bar.setAttribute('aria-hidden', 'true');
    const inner = document.createElement('div');
    bar.appendChild(inner);
    w.parentNode.insertBefore(bar, w);
    const sync = ()=>{
      const need = w.scrollWidth > w.clientWidth + 2;
      bar.style.display = need ? 'block' : 'none';
      inner.style.width = w.scrollWidth + 'px';
    };
    bar.addEventListener('scroll', ()=>{ if(w.scrollLeft !== bar.scrollLeft) w.scrollLeft = bar.scrollLeft; }, {passive:true});
    w.addEventListener('scroll', ()=>{ if(bar.scrollLeft !== w.scrollLeft) bar.scrollLeft = w.scrollLeft; }, {passive:true});
    if(window.ResizeObserver){
      const ro = new ResizeObserver(sync);
      ro.observe(w);
      const t = w.querySelector('table'); if(t) ro.observe(t);
    }
    sync();
  }
  function scan(){ document.querySelectorAll('.overflow-x-auto').forEach(attach); }
  let timer = null;
  const queueScan = ()=>{ if(timer) return; timer = setTimeout(()=>{ timer = null; scan(); }, 250); };
  scan();
  new MutationObserver(queueScan).observe(document.body, { childList:true, subtree:true });
})();
