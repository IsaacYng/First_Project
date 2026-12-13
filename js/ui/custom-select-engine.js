/* ==========================================================================
   js/ui/custom-select-engine.js
   Custom Select engine — enhances native <select> elements (plain script, runs during parse)
   ========================================================================== */

/* ═══════════════════════════════════════════════════════════════════════
   CUSTOM SELECT ENGINE — progressively enhances native <select> elements
   into a styled dropdown (search-filterable, keyboard-friendly), while the
   original <select> stays live in the DOM as the single source of truth.
   All existing app code that reads/sets `.value` or listens for 'change'
   on these selects keeps working unmodified.
   ═══════════════════════════════════════════════════════════════════════ */
function enhanceNativeSelect(select, opts={}){
  if(!select || select._csEnhanced) return;
  select._csEnhanced = true;
  select.tabIndex = -1;
  const searchable = !!opts.searchable;
  const placeholder = opts.placeholder || 'Select…';

  const wrap = document.createElement('div');
  wrap.className = 'cs-wrap' + (opts.inline ? ' cs-inline' : '');
  select.parentNode.insertBefore(wrap, select);
  wrap.appendChild(select);

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cs-trigger';
  trigger.setAttribute('aria-haspopup','listbox');
  trigger.innerHTML = `<span class="cs-label placeholder">${placeholder}</span><i class="fas fa-chevron-down cs-chev"></i>`;
  wrap.appendChild(trigger);

  let menu = null;

  function currentLabel(){
    const opt = select.options[select.selectedIndex];
    return (opt && opt.value) ? opt.textContent : '';
  }
  function syncLabel(){
    const labelEl = trigger.querySelector('.cs-label');
    const lbl = currentLabel();
    if(lbl){ labelEl.textContent = lbl; labelEl.classList.remove('placeholder'); }
    else { labelEl.textContent = placeholder; labelEl.classList.add('placeholder'); }
  }

  // Shadow the native `.value` accessor so any existing JS (`select.value = x`)
  // keeps working exactly as before, and also keeps the custom label in sync.
  const nativeDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value');
  Object.defineProperty(select, 'value', {
    get(){ return nativeDesc.get.call(select); },
    set(v){ nativeDesc.set.call(select, v); syncLabel(); },
    configurable:true
  });

  function closeMenu(){
    if(menu){ menu.remove(); menu=null; }
    trigger.classList.remove('open');
    document.removeEventListener('click', onDocClick, true);
  }
  function onDocClick(e){ if(!wrap.contains(e.target)) closeMenu(); }

  function openMenu(){
    if(menu) return;
    trigger.classList.add('open');
    menu = document.createElement('div');
    menu.className = 'cs-menu';

    let searchInput = null;
    if(searchable){
      const sw = document.createElement('div'); sw.className = 'cs-search';
      sw.innerHTML = `<i class="fas fa-magnifying-glass"></i>`;
      searchInput = document.createElement('input');
      searchInput.type = 'text'; searchInput.placeholder = 'Type to filter…';
      sw.appendChild(searchInput);
      menu.appendChild(sw);
    }

    const optWrap = document.createElement('div');
    optWrap.className = 'cs-options';
    menu.appendChild(optWrap);
    wrap.appendChild(menu);

    function renderOptions(filter=''){
      optWrap.innerHTML = '';
      const f = filter.trim().toLowerCase();
      let shown = 0;
      Array.from(select.options).forEach((opt,idx)=>{
        const isPlaceholder = idx===0 && opt.value==='';
        if(isPlaceholder){
          if(f) return; // hide placeholder row while filtering
        } else if(!opt.textContent.trim() || /^[-—\s]+$/.test(opt.textContent)){
          return; // skip blank / dash-only garbage entries
        }
        if(f && !opt.textContent.toLowerCase().includes(f)) return;
        shown++;
        const row = document.createElement('div');
        row.className = 'cs-option' + (opt.value===select.value ? ' selected':'');
        row.setAttribute('role','option');
        row.innerHTML = `<span>${opt.textContent}</span><i class="fas fa-check cs-check"></i>`;
        row.addEventListener('click', ()=>{
          select.value = opt.value; // goes through the defineProperty setter above
          select.dispatchEvent(new Event('change', {bubbles:true}));
          closeMenu();
        });
        optWrap.appendChild(row);
      });
      if(!shown){
        const empty = document.createElement('div');
        empty.className = 'cs-empty';
        empty.textContent = 'No matches found';
        optWrap.appendChild(empty);
      }
    }
    renderOptions();

    if(searchInput){
      searchInput.addEventListener('input', ()=>renderOptions(searchInput.value));
      requestAnimationFrame(()=>searchInput.focus());
    }
    setTimeout(()=>document.addEventListener('click', onDocClick, true), 0);
  }

  trigger.addEventListener('click', ()=>{ menu ? closeMenu() : openMenu(); });
  trigger.addEventListener('keydown', (e)=>{
    if(e.key==='Enter' || e.key===' '){ e.preventDefault(); menu ? closeMenu() : openMenu(); }
    if(e.key==='Escape') closeMenu();
  });

  syncLabel();
  select._csSync = syncLabel;
  // Options that get (re)built by the app after load (categories, models...) refresh the label too.
  new MutationObserver(syncLabel).observe(select, { childList:true });
}

function initCustomSelects(){
  enhanceNativeSelect(document.getElementById('mCategory'), { placeholder:'Category' });
  document.getElementById('mCategory').addEventListener('input', ()=>{ mCategoryUserTouched = true; });
  enhanceNativeSelect(document.getElementById('chalanInsType'), { placeholder:'Insurance Type' });
  enhanceNativeSelect(document.getElementById('aliasCanonicalSelect'), { placeholder:'Select a model…', searchable:true });
  enhanceNativeSelect(document.getElementById('aliasRawInput'), { placeholder:'Select a model name from Inventory…', searchable:true });
  enhanceNativeSelect(document.getElementById('hhOwnerSelect'), { placeholder:'Unit Owner' });
  enhanceNativeSelect(document.getElementById('sStatus'), { placeholder:'Status' });
  enhanceNativeSelect(document.getElementById('sArea'), { placeholder:'Area / Location' });
  enhanceNativeSelect(document.getElementById('hhStatus'), { placeholder:'Status' });
  enhanceNativeSelect(document.getElementById('newStaffRole'), { placeholder:'Role' });
  // Remaining native dropdowns (Finance category, service-charge status, storage limit units)
  [['fCategory', { placeholder:'Category' }], ['scOnSelect', { placeholder:'Status', inline:true }],
   ['storageCapUnit', { placeholder:'Unit', inline:true }], ['fileSizeCapUnit', { placeholder:'Unit', inline:true }]
  ].forEach(([id, o]) => { const el = document.getElementById(id); if(el) enhanceNativeSelect(el, o); });
}
document.addEventListener('DOMContentLoaded', initCustomSelects);
