/* ==========================================================================
   js/ui/tab-dropdowns.js
   Turns every row of filter tabs (All / Available / Booked / Sold … , Document
   and Contact types, All-Inventory source, Chalan months) into ONE neat dropdown.
   - The original tab buttons stay in the page (hidden) and keep doing all the
     work: choosing an option simply clicks the matching tab, so counts,
     filters and saved state behave exactly as before.
   - Tab rows that the page re-draws (e.g. Chalan months) are followed live.
   - Where an "Available" tab exists it is listed first and is the default
     filter when the page opens; "All" comes right after it.
   ========================================================================== */
'use strict';
(function(){
  const TAB_SEL = '.inv-status-tab, .hh-status-tab, .doc-type-tab, .allinv-source-tab, .ex-sendto-tab';
  const COUNT_SEL = '.pill-count, .filter-count-badge';
  let openMenu = null;

  function cleanLabelHTML(tab){
    const c = tab.cloneNode(true);
    c.querySelectorAll(COUNT_SEL).forEach(n=>n.remove());
    return c.innerHTML.trim();
  }
  const countOf = tab => { const n = tab.querySelector(COUNT_SEL); return n ? n.textContent.trim() : ''; };
  const keyOf = t => t.dataset.status || t.dataset.type || t.dataset.filter || t.dataset.source || '';

  function closeAll(){ if(openMenu){ openMenu.classList.remove('open'); openMenu.parentElement.querySelector('.tabdd-btn')?.setAttribute('aria-expanded','false'); openMenu = null; } }
  document.addEventListener('click', e=>{ if(openMenu && !openMenu.parentElement.contains(e.target)) closeAll(); });
  document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeAll(); });

  function orderOf(tabs){
    const av = tabs.find(t=>t.dataset.status === 'Available');
    const all = tabs.find(t=>keyOf(t) === 'all');
    return av ? [av, ...(all?[all]:[]), ...tabs.filter(t=>t!==av && t!==all)] : tabs.slice();
  }

  function build(container){
    container.dataset.tabdd = '1';
    container.classList.add('tabdd-source');
    const wrap = document.createElement('div');
    wrap.className = 'tabdd' + (container.classList.contains('mb-4') ? ' mb-4' : '');
    wrap.innerHTML = '<button type="button" class="tabdd-btn" aria-haspopup="listbox" aria-expanded="false"><i class="fas fa-filter tabdd-ico"></i><span class="tabdd-label"></span><span class="tabdd-cnt"></span><i class="fas fa-chevron-down tabdd-chev"></i></button><div class="tabdd-menu" role="listbox"></div>';
    const btn = wrap.querySelector('.tabdd-btn'), menu = wrap.querySelector('.tabdd-menu');
    let current = [], opts = [];

    btn.addEventListener('click', e=>{
      e.stopPropagation();
      const wasOpen = menu.classList.contains('open');
      closeAll();
      if(!wasOpen){
        menu.classList.remove('align-right');
        menu.classList.add('open'); btn.setAttribute('aria-expanded','true'); openMenu = menu;
        const r = btn.getBoundingClientRect();
        if(r.left + Math.max(r.width, 230) > window.innerWidth - 12) menu.classList.add('align-right');
      }
    });
    container.parentNode.insertBefore(wrap, container);

    function rebuildOptions(ordered){
      menu.innerHTML = '';
      opts = ordered.map(tab=>{
        const o = document.createElement('button');
        o.type = 'button'; o.className = 'tabdd-opt'; o.setAttribute('role','option');
        o.innerHTML = '<span class="tabdd-opt-l"></span><span class="tabdd-opt-c"></span>';
        o.addEventListener('click', e=>{ e.stopPropagation(); tab.click(); closeAll(); });
        menu.appendChild(o);
        return { tab, o };
      });
    }
    function sync(){
      const tabs = [...container.querySelectorAll(TAB_SEL)];
      wrap.style.display = tabs.length >= 2 ? '' : 'none';
      if(tabs.length < 2) return;
      const same = tabs.length === current.length && tabs.every((t,i)=>t === current[i]);
      if(!same){ current = tabs; rebuildOptions(orderOf(tabs)); }
      const ordered = opts.map(x=>x.tab);
      const cur = ordered.find(t=>t.classList.contains('active')) || ordered[0];
      btn.querySelector('.tabdd-label').innerHTML = cleanLabelHTML(cur);
      const c = countOf(cur); const ce = btn.querySelector('.tabdd-cnt'); ce.textContent = c; ce.style.display = c ? '' : 'none';
      opts.forEach(({tab,o})=>{
        o.querySelector('.tabdd-opt-l').innerHTML = cleanLabelHTML(tab);
        o.querySelector('.tabdd-opt-c').textContent = countOf(tab);
        o.classList.toggle('is-active', tab===cur);
        o.setAttribute('aria-selected', String(tab===cur));
      });
    }
    new MutationObserver(sync).observe(container, { subtree:true, attributes:true, attributeFilter:['class'], childList:true, characterData:true });
    sync();
    const tabs = [...container.querySelectorAll(TAB_SEL)];
    return { av: tabs.find(t=>t.dataset.status === 'Available'), all: tabs.find(t=>keyOf(t) === 'all') };
  }

  let defaultsApplied = false;
  function scan(){
    const parents = new Set();
    document.querySelectorAll(TAB_SEL).forEach(b=>{ const p = b.parentElement; if(p && !p.dataset.tabdd) parents.add(p); });
    const made = [];
    parents.forEach(p=>{ if(p.querySelectorAll(TAB_SEL).length >= 2) made.push(build(p)); });
    if(made.length && !defaultsApplied){
      defaultsApplied = true;
      setTimeout(()=>{
        made.forEach(g=>{
          if(g.av && g.all && g.all.classList.contains('active') && !g.av.classList.contains('active')){ try{ g.av.click(); }catch(e){} }
        });
      }, 350);
    }
  }
  let timer = null;
  const queue = ()=>{ if(timer) return; timer = setTimeout(()=>{ timer = null; scan(); }, 250); };
  scan();
  new MutationObserver(queue).observe(document.body, { childList:true, subtree:true });
})();
