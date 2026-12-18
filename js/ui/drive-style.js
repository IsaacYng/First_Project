/* ==========================================================================
   js/ui/drive-style.js
   "My Drive" look: sidebar storage ring, folder-style cards (Price List
   categories, Area-wise stock), dashboard card fill bars, Grid/List toggle.
   Bajaj DOS — classic script. Pure presentation: reads existing globals,
   never writes data. Remove its <script> tag to switch it all off.
   ========================================================================== */
'use strict';
(function(){
  const $ = id => document.getElementById(id);
  const esc = v => (typeof escapeHtml === 'function') ? escapeHtml(v) : String(v ?? '');
  const fmtB = n => (typeof formatBytes === 'function') ? formatBytes(n) : (n + ' B');

  /* ── 1. Dashboard fill bars (Units Sold = sell-through %, Available = stock-in-hand %) ── */
  function applyDashFills(){
    [['dashSoldMonthCount','dashRingSell'], ['dashAvailableCount','dashRingStock']].forEach(([valId, ringId])=>{
      const card = $(valId)?.closest('.dash2-stat'), ring = $(ringId);
      if(!card || !ring) return;
      const p = parseFloat(ring.style.getPropertyValue('--p'));
      if(isFinite(p)) card.style.setProperty('--fill', Math.max(0, Math.min(100, p)) + '%');
    });
  }
  ['dashRingSell','dashRingStock'].forEach(id=>{
    const el = $(id); if(!el) return;
    new MutationObserver(applyDashFills).observe(el, { attributes:true, attributeFilter:['style'] });
  });

  /* ── 2. Sidebar storage ring (Document Vault usage vs its cap) ── */
  function ensureSideStorage(){
    let box = $('dsSideStorage');
    if(!box){
      const foot = document.querySelector('#sidebar .sidebar-foot');
      if(!foot) return null;
      box = document.createElement('div');
      box.id = 'dsSideStorage'; box.className = 'ds-side-storage';
      box.innerHTML =
        '<div class="ds-side-top">' +
          '<div class="ds-ring" id="dsRing"><span id="dsRingTxt">0%<small>used</small></span></div>' +
          '<div class="ds-side-nums"><em>Vault used</em><b id="dsUsed">0 KB</b><em>Free</em><b id="dsFree">—</b></div>' +
        '</div>' +
        '<button type="button" class="ds-side-btn" onclick="switchSec(\'storage\');closeMobileMenu()"><i class="fas fa-chart-pie"></i> Storage Limits</button>';
      foot.insertBefore(box, foot.firstChild);
    }
    return box;
  }
  function updateSideStorage(){
    if(!ensureSideStorage()) return;
    if(typeof getTotalStorageUsed !== 'function' || typeof STORAGE_CAP_BYTES === 'undefined') return;
    const used = getTotalStorageUsed(), cap = STORAGE_CAP_BYTES || 0;
    const pct = cap ? Math.min(100, used / cap * 100) : 0;
    $('dsRing').style.setProperty('--u', pct.toFixed(1));
    $('dsRingTxt').innerHTML = Math.round(pct) + '%<small>used</small>';
    $('dsUsed').textContent = fmtB(used);
    $('dsFree').textContent = cap ? fmtB(Math.max(0, cap - used)) : '—';
  }

  /* ── 3. Folder-style cards ── */
  function folderCards(id, title, note, items){
    let wrap = $(id);
    if(!wrap) return null;
    wrap.innerHTML =
      '<div class="fc-head"><h3>' + esc(title) + '</h3><span>' + esc(note) + '</span></div>' +
      '<div class="fc-grid">' + items.map(it =>
        '<div class="fc-card"><div class="fc-ico"><i class="fas ' + it.icon + '"></i></div>' +
        '<div class="fc-name" title="' + esc(it.name) + '">' + esc(it.name) + '</div>' +
        '<div class="fc-row"><span>' + esc(it.left) + '</span><b>' + esc(it.right) + '</b></div></div>'
      ).join('') + '</div>';
    return wrap;
  }
  let sigPrice = '', sigArea = '';

  function updatePriceFolders(){
    const sec = $('secPrice'); if(!sec || typeof allMasterBikes === 'undefined') return;
    const sig = allMasterBikes.map(b => (b.category||'Bike') + ':' + b.price).join('|');
    if(sig === sigPrice && $('dsPriceFolders')) return;
    sigPrice = sig;
    let wrap = $('dsPriceFolders');
    if(!wrap){
      const stats = sec.querySelector('.grid');
      if(!stats) return;
      wrap = document.createElement('div'); wrap.id = 'dsPriceFolders';
      stats.insertAdjacentElement('afterend', wrap);
    }
    const cats = {};
    allMasterBikes.forEach(b=>{ const c = b.category || 'Bike'; (cats[c] = cats[c] || []).push(Number(b.price) || 0); });
    const names = Object.keys(cats).sort((a,b) => cats[b].length - cats[a].length);
    if(!names.length){ wrap.innerHTML = ''; return; }
    folderCards('dsPriceFolders', 'Categories', names.length + ' categor' + (names.length !== 1 ? 'ies' : 'y'),
      names.slice(0, 8).map(n => {
        const arr = cats[n].filter(x => x > 0);
        const avg = arr.length ? Math.round(arr.reduce((a,b) => a + b, 0) / arr.length) : 0;
        return { icon: /scoot/i.test(n) ? 'fa-motorcycle' : 'fa-folder-open', name: n,
                 left: cats[n].length + ' model' + (cats[n].length !== 1 ? 's' : ''),
                 right: avg ? 'Avg Rs ' + avg.toLocaleString('en-IN') : '—' };
      }));
  }

  function updateAreaFolders(){
    const table = $('areaStockTable');
    if(!table || typeof invData === 'undefined') return;
    const names = [];
    const seen = new Set();
    (typeof DEFAULT_AREAS !== 'undefined' ? DEFAULT_AREAS : []).forEach(n => { const k = n.toLowerCase(); if(!seen.has(k)){ seen.add(k); names.push(n); } });
    (typeof stockAreas !== 'undefined' ? stockAreas : []).forEach(a => { const n = (a.name||'').trim(), k = n.toLowerCase(); if(n && !seen.has(k)){ seen.add(k); names.push(n); } });
    const stock = invData.filter(s => (s.status || 'Available') !== 'Sold' && s.hhFlag !== 'Hide');
    const counts = {}; const models = {};
    stock.forEach(s => { const a = s.area || 'Workshop'; counts[a] = (counts[a] || 0) + 1; (models[a] = models[a] || new Set()).add(s.model || '—'); });
    const sig = names.map(n => n + ':' + (counts[n] || 0)).join('|');
    if(sig === sigArea && $('dsAreaFolders')) return;
    sigArea = sig;
    let wrap = $('dsAreaFolders');
    if(!wrap){
      const card = table.closest('.yng-card-shell'); if(!card) return;
      wrap = document.createElement('div'); wrap.id = 'dsAreaFolders'; wrap.style.marginBottom = '4px';
      card.insertAdjacentElement('beforebegin', wrap);
    }
    folderCards('dsAreaFolders', 'Areas', names.length + ' area' + (names.length !== 1 ? 's' : ''),
      names.map(n => ({ icon: 'fa-location-dot', name: n,
        left: ((models[n] ? models[n].size : 0)) + ' model' + ((models[n] && models[n].size === 1) ? '' : 's'),
        right: (counts[n] || 0) + ' unit' + ((counts[n] || 0) === 1 ? '' : 's') })));
  }

  /* ── 4. Grid / List toggle on the big record tables ── */
  const VIEW_SECTIONS = ['secInv','secHHInv','secAllInv','secAcc','secChalans'];
  function setupViewToggles(){
    VIEW_SECTIONS.forEach(secId => {
      const sec = $(secId); if(!sec || sec.dataset.dsView) return;
      const table = sec.querySelector('table.responsive-table'); if(!table) return;
      const holder = table.closest('.overflow-x-auto') || table;
      const bar = document.createElement('div'); bar.className = 'ds-viewbar';
      bar.innerHTML = '<div class="ds-view" role="group" aria-label="View">' +
        '<button type="button" data-v="list" aria-label="List view" title="List"><i class="fas fa-bars"></i></button>' +
        '<button type="button" data-v="grid" aria-label="Grid view" title="Grid"><i class="fas fa-table-cells-large"></i></button></div>';
      holder.parentNode.insertBefore(bar, holder);
      const apply = v => {
        table.classList.toggle('dv-gridview', v === 'grid');
        bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
        try{ localStorage.setItem('yng_view_' + secId, v); }catch(e){}
      };
      bar.addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if(b) apply(b.dataset.v); });
      let saved = 'list'; try{ saved = localStorage.getItem('yng_view_' + secId) || 'list'; }catch(e){}
      apply(saved === 'grid' ? 'grid' : 'list');
      sec.dataset.dsView = '1';
    });
  }


  /* ── 5. Mouse drag-to-scroll for the swipe rows (touch scrolls natively) ── */
  const ROW_SEL = '#storageQuotaCards, #secDocs .dv-stats, .fc-grid';
  const ROW_SEL_HAS = '.grid:has(> .stock-tile), #secPrice .grid:has(> .stat-chip)';
  function rowOf(t){
    if(!t || !t.closest) return null;
    let r = t.closest(ROW_SEL);
    if(!r){ try{ r = t.closest(ROW_SEL_HAS); }catch(e){ r = null; } }
    return r;
  }
  let drag = null;
  document.addEventListener('mousedown', e => {
    if(e.button !== 0) return;
    const row = rowOf(e.target);
    if(!row || row.scrollWidth <= row.clientWidth + 2) return;
    drag = { row, x: e.clientX, left: row.scrollLeft, moved: false };
  });
  document.addEventListener('mousemove', e => {
    if(!drag) return;
    const dx = e.clientX - drag.x;
    if(!drag.moved && Math.abs(dx) > 5){ drag.moved = true; drag.row.classList.add('ds-dragging'); }
    if(drag.moved){ drag.row.scrollLeft = drag.left - dx; e.preventDefault(); }
  });
  function endDrag(){
    if(!drag) return;
    const d = drag; drag = null;
    if(d.moved){
      // swallow the click that follows a drag so a card isn't opened by accident
      const stop = ev => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener('click', stop, { capture:true, once:true });
      setTimeout(() => window.removeEventListener('click', stop, true), 0);
      setTimeout(() => d.row.classList.remove('ds-dragging'), 30);
    }
  }
  document.addEventListener('mouseup', endDrag);
  document.addEventListener('mouseleave', endDrag);


  /* ── 6. Dropdown manager: ONE open dropdown at a time, and menus stay on-screen ──
     Every dropdown system in the app (filter pills, custom selects, tab dropdowns, kebab row menus,
     notification / profile menus, DP & EMI panels, the date picker...) closes itself only when
     a click lands outside it AND that click reaches its document listener — a few buttons stop the
     click, so two menus could stay open together. This listens first (capture) and, after the clicked
     dropdown has opened, closes every other one. */
  const DM = [
    { sel:'.model-filter-menu:not(.hidden)', close:m => { m.classList.add('hidden'); m.parentElement?.querySelector('.model-filter-btn')?.classList.remove('menu-open'); } },
    { sel:'.cs-trigger.open', wrap:t => t.parentElement, close:t => t.click() },     // custom select + date picker (toggle closes cleanly)
    { sel:'.tabdd-menu.open', close:m => { m.classList.remove('open'); m.parentElement?.querySelector('.tabdd-btn')?.setAttribute('aria-expanded','false'); } },
    { sel:'#notifMenu.open, #profileMenu.open', close:m => m.classList.remove('open') },
    { sel:'.custom-select-panel.open', close:p => { p.classList.remove('open'); document.getElementById(p.id.replace(/Panel$/, 'Trigger'))?.classList.remove('open'); } },
    { sel:'.cdrop-menu:not(.hidden)', close:m => m.classList.add('hidden') },
    { sel:'.kebab-menu', owns:(m, t) => m.contains(t) || (typeof openKebabBtn !== 'undefined' && openKebabBtn && openKebabBtn.contains(t)),
      close:() => { if(typeof closeKebabMenu === 'function') closeKebabMenu(); } }
  ];
  let dmBusy = false;
  function dmOpenItems(){
    const out = [];
    DM.forEach(a => document.querySelectorAll(a.sel).forEach(el => {
      const wrap = a.wrap ? a.wrap(el) : (el.parentElement && el.parentElement !== document.body ? el.parentElement : el);
      out.push({ a, el, owns: t => a.owns ? a.owns(el, t) : (wrap && wrap.contains(t)) });
    }));
    return out;
  }
  function dmCloseAll(except){
    dmBusy = true;
    try{ dmOpenItems().forEach(i => { if(i !== except) { try{ i.a.close(i.el); }catch(e){} } }); }finally{ dmBusy = false; }
  }
  // Keep a menu inside the screen: prefer the app's default side, flip, else clamp.
  function dmFit(menu, defaultRight){
    const wrap = menu.parentElement; if(!wrap) return;
    menu.style.left = ''; menu.style.right = '';
    const vw = document.documentElement.clientWidth, pad = 8, w = menu.offsetWidth, r = wrap.getBoundingClientRect();
    if(!w) return;
    let left;                                    // viewport x of the menu's left edge
    if(defaultRight){ left = r.right - w; if(left >= pad) return; left = (r.left + w <= vw - pad) ? r.left : Math.max(pad, vw - pad - w); }
    else { left = r.left; if(left + w <= vw - pad) return; left = Math.max(pad, vw - pad - w); }
    menu.style.left = (left - r.left) + 'px'; menu.style.right = 'auto';
  }
  function dmFitAll(){
    document.querySelectorAll('.model-filter-menu:not(.hidden)').forEach(m => dmFit(m, true));
    document.querySelectorAll('.dp-pop').forEach(m => dmFit(m, false));
  }
  document.addEventListener('click', e => {
    if(dmBusy) return;
    const t = e.target;
    setTimeout(() => {                           // after the clicked control has toggled its own menu
      const items = dmOpenItems(), keep = items.filter(i => i.owns(t));
      if(keep.length) items.filter(i => !keep.includes(i)).forEach(i => { dmBusy = true; try{ i.a.close(i.el); }catch(err){} dmBusy = false; });
      dmFitAll();
    }, 0);
  }, true);
  document.addEventListener('keydown', e => { if(e.key === 'Escape') dmCloseAll(); });
  window.addEventListener('resize', dmFitAll);

  function tick(){
    if(document.hidden) return;                       // nothing to refresh while the tab is in the background
    try{ applyDashFills(); updateSideStorage(); updatePriceFolders(); updateAreaFolders(); setupViewToggles(); }
    catch(e){ console.warn('drive-style tick skipped', e); }
  }
  tick();
  setInterval(tick, 2500);
  const prevSwitch = window.switchSec;
  if(typeof prevSwitch === 'function'){
    window.switchSec = function(){ const r = prevSwitch.apply(this, arguments); setTimeout(tick, 60); return r; };
  }
})();
