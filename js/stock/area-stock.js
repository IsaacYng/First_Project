/* ==========================================================================
   js/stock/area-stock.js
   Stock areas manager + Area-wise stock grid
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// Build the area filter dropdown from the managed areas, counting only
// in-stock (not sold) units per area so it mirrors what's on the shelf.
function renderInvAreaFilter(){
  const wrap = document.getElementById('invAreaFilterWrap');
  if(!wrap) return;
  const names = [];
  const seen = new Set();
  DEFAULT_AREAS.forEach(d=>{ const k=d.toLowerCase(); if(!seen.has(k)){seen.add(k); names.push(d);} });
  stockAreas.forEach(a=>{ const n=(a.name||'').trim(); const k=n.toLowerCase(); if(n && !seen.has(k)){seen.add(k); names.push(n);} });
  invData.forEach(s=>{ const n=(s.area||'Workshop').trim(); const k=n.toLowerCase(); if(n && !seen.has(k)){seen.add(k); names.push(n);} });
  const counts = {}; let totalInStock = 0;
  invData.forEach(s=>{
    if((s.status||'Available')==='Sold') return; // count what's physically in stock
    const n = (s.area||'Workshop');
    counts[n] = (counts[n]||0)+1; totalInStock++;
  });
  if(invAreaFilter!=='all' && !names.some(n=>n===invAreaFilter)) invAreaFilter='all';
  wrap.innerHTML = buildFilterSelect('setInvAreaFilter', invAreaFilter, `All Areas (${totalInStock})`,
    names.map(n=>({value:n, label:`${n} (${counts[n]||0})`})));
}

window.openAreaManager = ()=>{
  let ov = document.getElementById('areaManagerModal');
  if(!ov){
    ov = document.createElement('div');
    ov.id = 'areaManagerModal';
    ov.className = 'import-modal-overlay';
    ov.innerHTML =
      '<div class="import-modal-box" style="max-width:460px">'+
        '<button type="button" class="import-modal-close" onclick="closeAreaManager()"><i class="fas fa-xmark"></i></button>'+
        '<div class="p-6">'+
          '<div class="flex items-center gap-2 section-title text-2xl mb-1"><i class="fas fa-warehouse text-emerald-600 text-lg"></i> Manage Areas</div>'+
          '<p class="text-xs text-slate-500 mb-4">Physical locations for your stock. Showroom &amp; Workshop are always here; add others like TPJ. Each unit sits in one area — selling from one only reduces that area.</p>'+
          '<div class="flex gap-2 mb-4">'+
            '<input id="newAreaInputMgr" type="text" placeholder="e.g. TPJ" class="flex-1 bg-slate-50 border-2 border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-bajaj-blue transition-all" onkeydown="if(event.key===\'Enter\')addStockAreaFromManager()"/>'+
            '<button onclick="addStockAreaFromManager()" class="cta-primary !py-2 !px-4 !text-sm flex-shrink-0"><i class="fas fa-plus"></i> Add</button>'+
          '</div>'+
          '<div id="areaManagerList" class="flex flex-col gap-2 max-h-72 overflow-y-auto"></div>'+
        '</div>'+
      '</div>';
    ov.addEventListener('click', e=>{ if(e.target===ov) closeAreaManager(); });
    document.body.appendChild(ov);
  }
  renderAreaManager();
  ov.classList.add('flex');
};

window.closeAreaManager = ()=>{ document.getElementById('areaManagerModal')?.classList.remove('flex'); };

function renderAreaManager(){
  const list = document.getElementById('areaManagerList');
  if(!list) return;
  const names = [];
  const seen = new Set();
  DEFAULT_AREAS.forEach(d=>{ const k=d.toLowerCase(); if(!seen.has(k)){seen.add(k); names.push({name:d, def:true});} });
  stockAreas.forEach(a=>{ const n=(a.name||'').trim(); const k=n.toLowerCase(); if(n && !seen.has(k)){seen.add(k); names.push({name:n, def:false, id:a.id});} });
  list.innerHTML = names.map(m=>
    '<div class="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-slate-50/60">'+
      '<span class="text-sm font-semibold text-slate-700"><i class="fas fa-location-dot text-emerald-600 mr-2"></i>'+escapeHtml(m.name)+(m.def?' <span class="text-[9px] text-slate-400 font-bold uppercase">default</span>':'')+'</span>'+
      (m.def ? '' : '<button onclick="removeStockArea(\''+m.id+'\',\''+escapeJsAttr(m.name)+'\')" class="w-8 h-8 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 transition-all"><i class="fas fa-trash-can text-xs"></i></button>')+
    '</div>').join('');
}

window.addStockAreaFromManager = async ()=>{
  const input = document.getElementById('newAreaInputMgr');
  const name = (input.value||'').trim();
  if(!name){ toast('Enter an area name.','warn'); return; }
  if(DEFAULT_AREAS.some(d=>d.toLowerCase()===name.toLowerCase()) || stockAreas.some(a=>String(a.name||'').toLowerCase()===name.toLowerCase())){ toast('That area already exists.','warn'); return; }
  if(stockAreas.length >= MAX_STOCK_AREAS){ toast(`Areas are capped at ${MAX_STOCK_AREAS}.`,'warn'); return; }
  try{ await addDoc(collection(db,"stock_areas"),{name}); input.value=''; toast('Area added: '+name); }
  catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

/* ═══════════════════════════════════════════════════════════════════════
   AREA-WISE STOCK — a manually-edited grid (Showroom / Workshop / Taplejung
   etc. × Model+Colour). Areas are a live, addable/removable list; quantities
   are typed in directly since physical distribution isn't tracked per-unit.
   ═══════════════════════════════════════════════════════════════════════ */
function areaStockKey(model,color){ return (model+'__'+color).replace(/[\/\.\#\$\[\]]/g,'_'); }

let areaSeedAttempted = false;

let _areaDupeCleaned = false;

const DEFAULT_AREAS = ['Showroom','Workshop']; // always present, can't be removed

async function seedDefaultAreas(){
  if(areaSeedAttempted) return;
  areaSeedAttempted = true;
  try{
    const have = new Set(stockAreas.map(a=>String(a.name||'').toLowerCase()));
    for(const name of DEFAULT_AREAS){
      if(!have.has(name.toLowerCase())) await addDoc(collection(db,"stock_areas"),{name});
    }
  }catch(e){ console.error('seed default areas failed', e); }
}

function loadStockAreas(){
  onSnapshot(collection(db,"stock_areas"), snap=>{
    stockAreas = snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||'').localeCompare(b.name||''));
    seedDefaultAreas();
    // One-time cleanup: an earlier double-seed left duplicate area docs (e.g.
    // two "Showroom"/"Workshop"). Delete the extras, keeping the first of each.
    if(!_areaDupeCleaned){
      _areaDupeCleaned = true;
      const byName = {}; const dupes = [];
      stockAreas.forEach(a=>{ const k=String(a.name||'').trim().toLowerCase(); if(!k) return; if(byName[k]) dupes.push(a); else byName[k]=a; });
      if(dupes.length){ (async()=>{ for(const d of dupes){ try{ await deleteDoc(doc(db,'stock_areas',d.id)); }catch(e){} } })(); }
    }
    renderAreaStockTable();
    renderInvAreaFilter();
    renderAreaManager();
    if(document.getElementById('invFormModal')?.classList.contains('open') && !currentEditInvId) populateAreaSelect(document.getElementById('sArea')?.value||'Workshop');
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
  }, err=>console.error('stock_areas listener failed', err));

  onSnapshot(collection(db,"area_stock"), snap=>{
    areaStockMap = {};
    snap.docs.forEach(d=>{ areaStockMap[d.id] = d.data(); });
    renderAreaStockTable();
  }, err=>console.error('area_stock listener failed', err));
}

window.removeStockArea = async (id, name)=>{
  if(DEFAULT_AREAS.some(d=>d.toLowerCase()===String(name||'').toLowerCase())){
    toast(`${name} is a default area — it can't be removed.`,'warn');
    return;
  }
  const proceed = await showConfirm({
    title:'Remove this area?',
    message:`Remove <b>${name}</b> from the area list? This column will disappear from the table (the numbers stay saved though — they'll show up again if you add it back).`,
    okText:'Remove', okColorClass:'text-red-600 hover:bg-red-50',
    iconClass:'fa-trash-can', iconColor:'#dc2626', iconBg:'#FDEDED'
  });
  if(!proceed) return;
  try{
    await deleteDoc(doc(db,"stock_areas",id));
    toast('Area removed.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.saveAreaQty = async (model, color, areaName, value, inputEl)=>{
  const workshopArea = findWorkshopArea();
  if(workshopArea && areaName === workshopArea.name){
    // Workshop is a computed leftover bucket, not an independently editable value — ignore.
    return;
  }
  const key = areaStockKey(model,color);
  let qty = Math.max(0, parseInt(value)||0);
  const available = stockReportGrouped?.[model]?.colours?.[color] || 0;
  const existing = areaStockMap[key]?.areas || {};
  // Cap against the OTHER non-Workshop areas only — Workshop always absorbs
  // whatever is left over, so it never competes for the same units and the
  // row total can never mismatch the real available count.
  const sumOthers = stockAreas.reduce((s,a)=>{
    if(a.name===areaName || (workshopArea && a.id===workshopArea.id)) return s;
    return s + (Number(existing[a.name])||0);
  }, 0);
  const maxAllowed = Math.max(0, available - sumOthers);
  if(qty > maxAllowed){
    qty = maxAllowed;
    toast(`${model} · ${color} — only ${available} available, other areas already have ${sumOthers}. Adjusted ${areaName} to ${maxAllowed} (the rest will show in Workshop).`,'warn');
    if(inputEl) inputEl.value = qty;
  }
  try{
    await setDoc(doc(db,"area_stock",key), {
      model, color, areas: { ...existing, [areaName]: qty }
    }, { merge:true });
  }catch(e){ toast('Error saving area stock: '+friendlyError(e),'err'); }
};

let areaEditMode = false;

window.toggleAreaEditMode = ()=>{
  areaEditMode = !areaEditMode;
  const btn = document.getElementById('areaEditModeBtn');
  if(btn){
    btn.innerHTML = areaEditMode
      ? '<i class="fas fa-lock-open"></i> Editing — Tap to Lock'
      : '<i class="fas fa-lock"></i> View Only — Tap to Edit';
    btn.classList.toggle('area-edit-on', areaEditMode);
  }
  renderAreaStockTable();
};

function findWorkshopArea(){
  return stockAreas.find(a => (a.name||'').trim().toLowerCase()==='workshop');
}

// Area-wise numbers are typed in by hand and don't auto-shrink the moment a
// unit gets marked Sold / HH Hide elsewhere. Without this, a bike that just
// sold could keep showing as "in Showroom" (or another area) even though it
// no longer counts as available stock at all. This scales every non-Workshop
// area down proportionally so the areas can never add up to more than the
// unit's real current available count — Workshop (the leftover bucket)
// absorbs whatever's left after that, same as before.
function computeAreaBreakdown(available, saved, workshopArea){
  const nonWorkshopAreas = stockAreas.filter(a => !(workshopArea && a.id===workshopArea.id));
  const rawVals = {};
  let sumRaw = 0;
  nonWorkshopAreas.forEach(a=>{
    const v = Math.max(0, Number(saved[a.name])||0);
    rawVals[a.name] = v;
    sumRaw += v;
  });
  const scale = (sumRaw > available && sumRaw > 0) ? available / sumRaw : 1;
  const perArea = {};
  let sumScaled = 0;
  nonWorkshopAreas.forEach(a=>{
    const val = scale < 1 ? Math.floor(rawVals[a.name] * scale) : rawVals[a.name];
    perArea[a.name] = val;
    sumScaled += val;
  });
  if(workshopArea) perArea[workshopArea.name] = Math.max(0, available - sumScaled);
  return { perArea, wasCapped: scale < 1 };
}

function renderAreaStockTable(){
  const head = document.getElementById('areaStockHead');
  const body = document.getElementById('areaStockBody');
  if(!head || !body) return;

  // De-dupe areas by name (case-insensitive) so a stray duplicate doc can't
  // show the same column (e.g. Showroom/Workshop) twice.
  const uniqAreas = [];
  const _seenArea = new Set();
  stockAreas.forEach(a=>{ const k=String(a.name||'').trim().toLowerCase(); if(k && !_seenArea.has(k)){ _seenArea.add(k); uniqAreas.push(a); } });

  head.innerHTML = `<th class="px-4 py-3 text-left text-[11px] font-extrabold text-slate-400 uppercase tracking-wider border-b border-slate-200 whitespace-nowrap">Model</th>
    <th class="px-4 py-3 text-left text-[11px] font-extrabold text-slate-400 uppercase tracking-wider border-b border-slate-200 whitespace-nowrap">Colour</th>
    ${uniqAreas.map(a=>`<th class="px-3 py-3 text-center text-[11px] font-extrabold text-slate-400 uppercase tracking-wider border-b border-slate-200 whitespace-nowrap">
        ${escapeHtml(a.name)}
      </th>`).join('')}
    <th class="px-4 py-3 text-center text-[11px] font-extrabold text-slate-400 uppercase tracking-wider border-b border-slate-200 whitespace-nowrap">Row Total</th>`;

  // Group in-stock units by model → colour straight from invData, so this
  // section stands on its own (doesn't depend on the Stock Report loading).
  const byModel = {};
  invData.forEach(s=>{
    if((s.status||'Available')==='Sold' || s.hhFlag==='Hide') return;
    const m = s.model||'—', c = s.color||'—';
    byModel[m] = byModel[m] || { total:0, colours:{} };
    byModel[m].total++; byModel[m].colours[c] = (byModel[m].colours[c]||0)+1;
  });
  const models = Object.keys(byModel).sort((a,b)=>byModel[b].total-byModel[a].total);
  if(!models.length){
    body.innerHTML = `<tr><td colspan="${uniqAreas.length+3}" class="px-4 py-10 text-center text-slate-400 text-sm">No stock in yet — this fills in automatically once units are added.</td></tr>`;
    return;
  }
  if(!uniqAreas.length){
    body.innerHTML = `<tr><td colspan="3" class="px-4 py-10 text-center text-slate-400 text-sm">No areas added yet. Use "Manage Areas" to add areas like Showroom, Workshop, Taplejung.</td></tr>`;
    return;
  }

  const rows = [];
  models.forEach(m=>{
    Object.entries(byModel[m].colours).sort((a,b)=>b[1]-a[1]).forEach(([c,available])=>{
      // Read-only, auto: count in-stock units of this model+colour in each
      // area from their own `area` field. No manual entry — selling from one
      // area only reduces that area's count.
      const cells = uniqAreas.map(a=>{
        const qtyHere = invData.filter(s =>
          (s.model||'')===m && (s.color||'')===c &&
          (s.status||'Available')!=='Sold' && s.hhFlag!=='Hide' &&
          (s.area||'Workshop')===a.name
        ).length;
        return `<td class="px-3 py-2 text-center text-sm font-semibold ${qtyHere>0?'text-slate-700':'text-slate-300'}" data-th="${escapeHtml(a.name||'')}">${qtyHere}</td>`;
      }).join('');

      rows.push(`<tr class="border-b border-slate-100">
        <td class="px-4 py-2.5 font-bold text-slate-800 text-sm whitespace-nowrap" data-th="Model">${escapeHtml(m)}</td>
        <td class="px-4 py-2.5" data-th="Colour"><span class="flex items-center gap-1.5 text-sm text-slate-600"><span class="colour-dot" style="background:${colourHex(c)}"></span>${escapeHtml(c)}</span></td>
        ${cells}
        <td class="px-3 py-2 text-center" data-th="Row Total"><span class="area-total-chip">${available}</span></td>
      </tr>`);
    });
  });
  body.innerHTML = rows.join('');
}

function _oldAreaStockRenderUnused(){
  const workshopArea = findWorkshopArea();
  const models = [], byModel = {}, rows = [], pendingAreaFocus = null;
  models.forEach(m=>{
    Object.entries(byModel[m].colours).sort((a,b)=>b[1]-a[1]).forEach(([c,available])=>{
      const key = areaStockKey(m,c);
      const saved = areaStockMap[key]?.areas || {};
      const sumEnteredNonWorkshop = stockAreas.reduce((s,a)=> (workshopArea && a.id===workshopArea.id) ? s : s + (Number(saved[a.name])||0), 0);
      // Any stock not explicitly assigned elsewhere defaults to Workshop — nothing
      // gets silently lost, and no area combo can ever exceed the real stock count.
      const unallocated = Math.max(0, available - sumEnteredNonWorkshop);
      // View-only display uses the capped/scaled breakdown so a unit that
      // just got Sold / HH Hidden elsewhere doesn't keep showing as sitting
      // in an area it's no longer actually in.
      const { perArea: displayPerArea } = computeAreaBreakdown(available, saved, workshopArea);

      const cells = stockAreas.map(a=>{
        const raw = Number(saved[a.name])||0;
        const isWorkshop = workshopArea && a.id===workshopArea.id;
        const thLabel = escapeHtml(a.name||'');
        if(isWorkshop){
          // Workshop is always the computed leftover — shown, never typed into.
          return `<td class="px-3 py-2 text-center text-sm font-semibold text-slate-700" data-th="${thLabel}">${displayPerArea[a.name] ?? unallocated}</td>`;
        }
        if(areaEditMode){
          const maxForThis = Math.max(raw, available - sumEnteredNonWorkshop + raw);
          const mEsc = escapeJsAttr(m), cEsc = escapeJsAttr(c), aEsc = escapeJsAttr(a.name);
          return `<td class="px-3 py-2 text-center" data-th="${thLabel}">
            <input type="number" min="0" max="${maxForThis}" class="area-qty-input" value="${raw}"
              data-model="${escapeHtml(m)}" data-color="${escapeHtml(c)}" data-area="${escapeHtml(a.name||'')}"
              onfocus="this.select()" onkeydown="handleAreaKey(event,this)"
              onchange="saveAreaQty('${mEsc}','${cEsc}','${aEsc}', this.value, this);">
          </td>`;
        }
        return `<td class="px-3 py-2 text-center text-sm font-semibold text-slate-700" data-th="${thLabel}">${displayPerArea[a.name] ?? raw}</td>`;
      }).join('');

      rows.push(`<tr class="border-b border-slate-100">
        <td class="px-4 py-2.5 font-bold text-slate-800 text-sm whitespace-nowrap" data-th="Model">${escapeHtml(m)}</td>
        <td class="px-4 py-2.5" data-th="Colour"><span class="flex items-center gap-1.5 text-sm text-slate-600"><span class="colour-dot" style="background:${colourHex(c)}"></span>${escapeHtml(c)}</span></td>
        ${cells}
        <td class="px-3 py-2 text-center" data-th="Row Total"><span class="area-total-chip">${available}</span></td>
      </tr>`);
    });
  });
  body.innerHTML = rows.join('');

  if(pendingAreaFocus){
    try{
      const sel = `.area-qty-input[data-model="${CSS.escape(pendingAreaFocus.model)}"][data-color="${CSS.escape(pendingAreaFocus.color)}"][data-area="${CSS.escape(pendingAreaFocus.area)}"]`;
      const el = body.querySelector(sel);
      if(el){ el.focus(); el.select(); }
    }catch(e){ /* ignore selector edge cases */ }
    pendingAreaFocus = null;
  }
}

let pendingAreaFocus = null;

window.handleAreaKey = function(e, el){
  if(e.key !== 'Enter') return;
  e.preventDefault();
  const td = el.closest('td');
  const tr = el.closest('tr');
  let target = null;
  const nextTd = td && td.nextElementSibling;
  if(nextTd) target = nextTd.querySelector('.area-qty-input');
  if(!target && tr && tr.nextElementSibling) target = tr.nextElementSibling.querySelector('.area-qty-input');
  if(target){
    pendingAreaFocus = { model: target.dataset.model, color: target.dataset.color, area: target.dataset.area };
  }
  el.blur(); // triggers the onchange save
};
