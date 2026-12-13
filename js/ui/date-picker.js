/* ==========================================================================
   js/ui/date-picker.js — styled calendar for <input type="date">, weeks start on SUNDAY.
   Same idea as the custom select engine: the real input stays in the DOM as the
   source of truth (value = YYYY-MM-DD), only the picker UI is replaced.
   ========================================================================== */
'use strict';
function enhanceDateInput(input, opts = {}){
  if(!input || input._dpEnhanced) return;
  input._dpEnhanced = true;
  input.tabIndex = -1;
  const placeholder = opts.placeholder || 'Select date';
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DOW = ['Su','Mo','Tu','We','Th','Fr','Sa'];              // Sunday first
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const parse = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };

  const wrap = document.createElement('div');
  wrap.className = 'cs-wrap dp-wrap';
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  const trigger = document.createElement('button');
  trigger.type = 'button'; trigger.className = 'cs-trigger';
  trigger.innerHTML = '<span class="cs-label placeholder">' + placeholder + '</span><i class="fas fa-calendar-days cs-chev"></i>';
  wrap.appendChild(trigger);

  function syncLabel(){
    const d = parse(input.value), el = trigger.querySelector('.cs-label');
    if(d){ el.textContent = d.toLocaleDateString('en-GB', { day:'2-digit', month:'short', year:'numeric' }); el.classList.remove('placeholder'); }
    else { el.textContent = placeholder; el.classList.add('placeholder'); }
  }
  const nativeDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  Object.defineProperty(input, 'value', { get(){ return nativeDesc.get.call(input); }, set(v){ nativeDesc.set.call(input, v); syncLabel(); }, configurable:true });

  let pop = null, view = null;
  function close(){ if(pop){ pop.remove(); pop = null; } trigger.classList.remove('open'); document.removeEventListener('click', onDoc, true); document.removeEventListener('keydown', onKey, true); }
  function onDoc(e){ if(!wrap.contains(e.target)) close(); }
  function onKey(e){ if(e.key === 'Escape') close(); }
  function pick(d){
    input.value = iso(d);
    input.dispatchEvent(new Event('input', { bubbles:true })); input.dispatchEvent(new Event('change', { bubbles:true }));
    close();
  }
  function draw(){
    const y = view.getFullYear(), m = view.getMonth(), today = new Date(), sel = parse(input.value);
    const min = parse(input.min), max = parse(input.max);
    const first = new Date(y, m, 1), start = new Date(y, m, 1 - first.getDay());   // back up to the Sunday
    let cells = '';
    for(let i = 0; i < 42; i++){
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const out = d.getMonth() !== m;
      const dis = (min && d < min) || (max && d > max);
      const cls = 'dp-d' + (out ? ' out' : '') + (d.toDateString() === today.toDateString() ? ' today' : '') + (sel && d.toDateString() === sel.toDateString() ? ' sel' : '') + (d.getDay() === 6 ? ' sat' : '');
      cells += '<button type="button" class="' + cls + '" data-d="' + iso(d) + '"' + (dis ? ' disabled' : '') + '>' + d.getDate() + '</button>';
    }
    pop.innerHTML =
      '<div class="dp-head"><button type="button" class="dp-nav" data-nav="-1" aria-label="Previous month"><i class="fas fa-chevron-left"></i></button>' +
      '<span class="dp-title">' + MONTHS[m] + ' ' + y + '</span>' +
      '<button type="button" class="dp-nav" data-nav="1" aria-label="Next month"><i class="fas fa-chevron-right"></i></button></div>' +
      '<div class="dp-dow">' + DOW.map((n, i) => '<span' + (i === 6 ? ' class="sat"' : '') + '>' + n + '</span>').join('') + '</div>' +
      '<div class="dp-grid">' + cells + '</div>' +
      '<div class="dp-foot"><button type="button" data-act="today">Today</button><button type="button" data-act="clear">Clear</button></div>';
  }
  function open(){
    if(pop) return;
    view = parse(input.value) || new Date(); view = new Date(view.getFullYear(), view.getMonth(), 1);
    pop = document.createElement('div'); pop.className = 'dp-pop';
    pop.addEventListener('click', e => {
      const n = e.target.closest('[data-nav]'), d = e.target.closest('[data-d]'), a = e.target.closest('[data-act]');
      if(n){ view = new Date(view.getFullYear(), view.getMonth() + (+n.dataset.nav), 1); draw(); }
      else if(d && !d.disabled){ pick(parse(d.dataset.d)); }
      else if(a){ if(a.dataset.act === 'today') pick(new Date()); else { input.value = ''; input.dispatchEvent(new Event('input', { bubbles:true })); input.dispatchEvent(new Event('change', { bubbles:true })); close(); } }
    });
    wrap.appendChild(pop); draw(); trigger.classList.add('open');
    setTimeout(() => { document.addEventListener('click', onDoc, true); document.addEventListener('keydown', onKey, true); }, 0);
  }
  trigger.addEventListener('click', () => pop ? close() : open());
  syncLabel();
  input._dpSync = syncLabel;
}
document.addEventListener('DOMContentLoaded', () => {
  ['evStartDate', 'evEndDate'].forEach(id => { const el = document.getElementById(id); if(el) enhanceDateInput(el, { placeholder:'Select date' }); });
});
