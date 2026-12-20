/* ==========================================================================
   js/inventory/make-year.js
   Make Year for Inventory + HH Inventory units.
   • New units get the CURRENT YEAR automatically (form default + Excel import).
   • Editable by hand: the "MY 2026" chip on every row, or the Make Year field
     in the unit form.
   • One-time helper (Master): stamps the current year on units that have none.
   ========================================================================== */
'use strict';
const MAKE_YEAR_MIN = 2000;
function currentMakeYear(){ return new Date().getFullYear(); }
// A vehicle can't be made in the future: valid = 2000 .. THIS year (earlier years are fine).
// Accepts 2026 / "2026"; anything else (blank, 1999, next year...) returns null = "not valid".
function normalizeMakeYear(v){
  const n = parseInt(String(v == null ? '' : v).trim(), 10);
  return (n >= MAKE_YEAR_MIN && n <= currentMakeYear()) ? n : null;
}
function makeYearHint(){ return 'Enter a year from ' + MAKE_YEAR_MIN + ' to ' + currentMakeYear() + ' — a future year is not allowed.'; }
/* Year filter state shared with the Inventory / HH Inventory / All Inventory filters */
const MY_FILTER = { inv:'all', hh:'all', allinv:'all' };
function myYearMatch(key, u){
  const f = MY_FILTER[key]; if(f === 'all') return true;
  const y = normalizeMakeYear(u.makeYear);
  return f === 'none' ? !y : String(y) === f;
}
function makeYearChipHTML(u){            // display only — edit via the row's 3-dot menu ("Edit Make Year")
  const y = normalizeMakeYear(u && u.makeYear);
  if(y) return `<span class="my-val">${y}</span>`;
  const raw = u && u.makeYear != null && String(u.makeYear).trim() !== '' ? escapeHtml(String(u.makeYear)) : '';
  return raw ? `<span class="my-val my-none" title="Make Year ${raw} is not valid (future / out of range) — fix it from the 3-dot menu">Invalid</span>`
             : '<span class="my-val my-none" title="Not set — use the 3-dot menu → Edit Make Year">Not set</span>';
}

/* ── tiny modal ── */
function myModal({ title, bodyHTML, okText, onOk, cancelText = 'Cancel', wide = false }){
  const ov = document.createElement('div');
  ov.className = 'my-overlay';
  ov.innerHTML = `<div class="my-box${wide ? ' wide' : ''}" role="dialog" aria-modal="true">
    <div class="my-title">${title}</div><div class="my-body">${bodyHTML}</div>
    <div class="my-actions"><button type="button" class="my-btn" data-x="cancel">${cancelText}</button><button type="button" class="my-btn pri" data-x="ok">${okText}</button></div></div>`;
  const close = () => ov.remove();
  ov.addEventListener('click', async e => {
    if(e.target === ov || e.target.dataset.x === 'cancel') return close();
    if(e.target.dataset.x === 'ok'){
      e.target.disabled = true;
      try{ const keep = await onOk(ov); if(keep !== false) close(); else e.target.disabled = false; }
      catch(err){ toast('Error: ' + friendlyError(err), 'err'); e.target.disabled = false; }
    }
  });
  document.body.appendChild(ov);
  return ov;
}

window.openMakeYearEdit = function(col, id){
  const isChalan = col === 'chalans';
  const list = isChalan ? chalanData : (col === 'hh_inventory' ? hhInvData : invData);
  const u = list.find(x => x.id === id); if(!u) return;
  const cur = normalizeMakeYear(u.makeYear) || currentMakeYear();
  // A chalan was made from a unit: offer to keep that unit's year in step with the corrected one.
  let unit = null, unitCol = null;
  if(isChalan){
    const ck = chalanChassisKey(u.chassis);
    const hit = x => (u.unitId && x.id === u.unitId) || (ck && chalanChassisKey(x.chassis) === ck);
    unit = invData.find(hit); unitCol = unit ? 'inventory' : null;
    if(!unit){ unit = hhInvData.find(hit); unitCol = unit ? 'hh_inventory' : null; }
  }
  const ov = myModal({
    title: 'Make Year',
    bodyHTML: `<div class="my-sub">${escapeHtml(u.model || '')} · ${escapeHtml(u.chassis || '')}${isChalan ? '<br>Chalan ' + escapeHtml(u.chalanNo || '') : ''}</div>
      <input id="myYearInput" type="number" inputmode="numeric" min="${MAKE_YEAR_MIN}" max="${currentMakeYear()}" value="${cur}" class="my-input">
      <div class="my-quick"><button type="button" data-y="${currentMakeYear()}">${currentMakeYear()}</button><button type="button" data-y="${currentMakeYear() - 1}">${currentMakeYear() - 1}</button><button type="button" data-y="${currentMakeYear() - 2}">${currentMakeYear() - 2}</button></div>
      ${unit ? `<label class="my-check"><input type="checkbox" id="myAlsoUnit" checked> Also update the unit in ${unitCol === 'inventory' ? 'Inventory' : 'HH Inventory'}</label>` : ''}`,
    okText: 'Save',
    onOk: async o => {
      const y = normalizeMakeYear(o.querySelector('#myYearInput').value);
      if(!y){ toast(makeYearHint(),'warn'); return false; }
      // chalan records keep the year as text (same as when the chalan was made)
      await updateDoc(doc(db, col, id), { makeYear: isChalan ? String(y) : y });
      if(isChalan && unit && o.querySelector('#myAlsoUnit')?.checked) await updateDoc(doc(db, unitCol, unit.id), { makeYear: y });
      logActivity('Make year updated', col, { model: u.model, chassis: u.chassis, makeYear: y });
      toast('Make year set to ' + y);
    }
  });
  ov.querySelector('.my-quick').addEventListener('click', e => { const b = e.target.closest('button[data-y]'); if(b) ov.querySelector('#myYearInput').value = b.dataset.y; });
  setTimeout(() => ov.querySelector('#myYearInput')?.select(), 30);
};

/* ── one-time fill for existing units (Master only) ── */
window.fillMakeYearForOldUnits = async function(){
  if(currentUserRole !== 'owner') return toast('Only a Master ID can do this.', 'err');
  const year = currentMakeYear();
  const missing = [];
  for(const col of ['inventory', 'hh_inventory']){
    const snap = await getDocs(collection(db, col));
    snap.docs.forEach(d => { if(!normalizeMakeYear(d.data().makeYear)) missing.push({ col, id: d.id }); });
  }
  if(!missing.length){ toast('Every unit already has a Make Year.'); refreshMyBanner(); return; }
  myModal({
    title: 'Fill Make Year',
    bodyHTML: `<div class="my-sub"><b>${missing.length}</b> unit(s) have no valid Make Year (missing or in the future). Set them all to <b>${year}</b>? You can still change any unit afterwards.</div>`,
    okText: 'Set to ' + year,
    onOk: async () => {
      window.__noStamp = true;                                   // a bulk fill is housekeeping, not 200 individual edits
      try{
        for(let i = 0; i < missing.length; i += 400){
          const batch = writeBatch(db);
          missing.slice(i, i + 400).forEach(m => batch.update(doc(db, m.col, m.id), { makeYear: year }));
          await batch.commit();
        }
      }finally{ window.__noStamp = false; }
      logActivity('Make year filled', 'inventory', { units: missing.length, makeYear: year });
      toast(missing.length + ' unit(s) set to ' + year);
      refreshMyBanner();
    }
  });
};

/* banner at the top of Inventory / HH Inventory — Master only, hidden when nothing is missing */
function refreshMyBanner(){
  const need = (typeof invData !== 'undefined' ? invData : []).concat(typeof hhInvData !== 'undefined' ? hhInvData : []).filter(u => !normalizeMakeYear(u.makeYear)).length;
  ['secInv', 'secHHInv'].forEach(secId => {
    const sec = document.getElementById(secId); if(!sec) return;
    let b = sec.querySelector('.my-banner');
    const show = need > 0 && typeof currentUserRole !== 'undefined' && currentUserRole === 'owner';
    if(!show){ if(b) b.remove(); return; }
    if(!b){
      b = document.createElement('div'); b.className = 'my-banner';
      b.innerHTML = '<i class="fas fa-calendar-days"></i><span></span><button type="button" onclick="fillMakeYearForOldUnits()">Set to ' + currentMakeYear() + '</button>';
      sec.insertBefore(b, sec.firstChild);
    }
    b.querySelector('span').textContent = need + ' unit(s) have no valid Make Year (missing or in the future).';
  });
}
setInterval(() => { if(!document.hidden) refreshMyBanner(); }, 3000);

/* default for the "add unit" forms */
['sMakeYear', 'hhMakeYear', 'chalanMfdDate'].forEach(id => { const el = document.getElementById(id); if(!el) return; el.min = MAKE_YEAR_MIN; el.max = currentMakeYear(); if(id !== 'chalanMfdDate' && !el.value) el.value = currentMakeYear(); });

/* ── Make Year filter (native select next to the Model filter) + Stock Report year cards ── */
const MY_FILTER_SPEC = [
  { key:'inv',    after:'invModelFilterWrap',    data:() => invData,                          render:() => renderInvTable(getFilteredInv()) },
  { key:'hh',     after:'hhInvModelFilterWrap',  data:() => hhInvData,                        render:() => renderHHInvTable() },
  { key:'allinv', after:'allInvModelFilterWrap', data:() => invData.concat(hhInvData),        render:() => renderAllInventoryTable() }
];
const _mySig = {};
const myYearLabel = v => v === 'all' ? 'All years' : (v === 'none' ? 'Year not set' : 'MY ' + v);
function closeYearMenus(except){
  document.querySelectorAll('.my-year-wrap .model-filter-menu').forEach(m => { if(m !== except) m.classList.add('hidden'); });
}
document.addEventListener('click', e => { if(!e.target.closest('.my-year-wrap')) closeYearMenus(); });
function syncYearFilters(){
  MY_FILTER_SPEC.forEach(spec => {
    const anchor = document.getElementById(spec.after); if(!anchor) return;
    let list = []; try{ list = spec.data(); }catch(e){ return; }
    const years = Array.from(new Set(list.map(u => normalizeMakeYear(u.makeYear)).filter(Boolean))).sort((a, b) => b - a);
    const hasNone = list.some(u => !normalizeMakeYear(u.makeYear));
    const allowed = ['all'].concat(years.map(String), hasNone ? ['none'] : []);
    if(!allowed.includes(MY_FILTER[spec.key])) MY_FILTER[spec.key] = 'all';
    const sig = allowed.join(',') + '|' + MY_FILTER[spec.key];
    let wrap = document.getElementById('myYearWrap_' + spec.key);
    if(!wrap){
      wrap = document.createElement('div'); wrap.id = 'myYearWrap_' + spec.key; wrap.className = 'relative flex-shrink-0 my-year-wrap';
      wrap.innerHTML = '<button type="button" class="model-filter-btn" title="Filter by make year"><i class="fas fa-calendar-days text-slate-400 text-xs flex-shrink-0"></i><span class="truncate" data-l></span><i class="fas fa-chevron-down text-slate-400 text-[10px] flex-shrink-0 ml-auto"></i></button><div class="model-filter-menu hidden"></div>';
      anchor.insertAdjacentElement('afterend', wrap);
      wrap.querySelector('button').addEventListener('click', e => {
        const m = wrap.querySelector('.model-filter-menu');
        closeYearMenus(m); m.classList.toggle('hidden');
      });
      wrap.querySelector('.model-filter-menu').addEventListener('click', e => {
        const o = e.target.closest('.model-filter-option'); if(!o) return;
        MY_FILTER[spec.key] = o.dataset.v; _mySig[spec.key] = null;
        closeYearMenus(); syncYearFilters(); try{ spec.render(); }catch(err){}
      });
    }
    if(_mySig[spec.key] === sig) return;
    _mySig[spec.key] = sig;
    wrap.querySelector('[data-l]').textContent = myYearLabel(MY_FILTER[spec.key]);
    wrap.querySelector('.model-filter-menu').innerHTML = allowed.map(v => {
      const on = v === MY_FILTER[spec.key];
      return '<div class="model-filter-option' + (on ? ' active' : '') + '" data-v="' + v + '"><span class="check-slot">' + (on ? '<i class="fas fa-check"></i>' : '') + '</span><span class="truncate">' + myYearLabel(v) + '</span></div>';
    }).join('');
  });
}
function yearCardHTML(title, units){
  const by = {}; let none = 0;
  units.forEach(u => { const y = normalizeMakeYear(u.makeYear); if(y) by[y] = (by[y] || 0) + 1; else none++; });
  const years = Object.keys(by).sort((a, b) => b - a);
  if(!years.length && !none) return '';
  return '<div class="fc-head"><h3>' + title + '</h3><span>units in stock</span></div><div class="my-year-row">' +
    years.map(y => '<div class="my-year-pill"><span>MY ' + y + '</span><b>' + by[y] + '</b></div>').join('') +
    (none ? '<div class="my-year-pill is-none"><span>Year not set</span><b>' + none + '</b></div>' : '') + '</div>';
}
function syncStockYearCards(){
  const inStock = u => (u.status || 'Available') !== 'Sold' && u.hhFlag !== 'Hide';
  [['stkCategoryWrap', 'myStkYears', () => invData.filter(inStock)], ['hhStockModelList', 'myHhStkYears', () => hhInvData.filter(inStock)]].forEach(([anchorId, id, get]) => {
    const anchor = document.getElementById(anchorId); if(!anchor) return;
    let box = document.getElementById(id);
    if(!box){ box = document.createElement('div'); box.id = id; box.className = 'my-year-card'; anchor.insertAdjacentElement(anchorId === 'stkCategoryWrap' ? 'afterend' : 'beforebegin', box); }
    let html = ''; try{ html = yearCardHTML('By make year', get()); }catch(e){}
    if(box.dataset.h !== html){ box.dataset.h = html; box.innerHTML = html; box.style.display = html ? '' : 'none'; }
  });
}
setInterval(() => { if(document.hidden) return; try{ syncYearFilters(); syncStockYearCards(); }catch(e){} }, 1500);
