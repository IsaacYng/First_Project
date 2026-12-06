/* ==========================================================================
   js/customers/customers.js
   Customers — computed view + detail
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   CUSTOMERS — a computed view, not a stored collection. Built fresh on
   every render from whatever's already loaded in Inventory, HH Inventory,
   Chalans, and Exchange Stock, grouped by the customer name typed into
   each record. No new Firestore collection, no extra storage cost, no
   separate "add customer" step to remember — it just reflects what's
   already on file.
   ═══════════════════════════════════════════════════════════════════════ */
let customerSearchTerm = '';

function toDateSafe(v){
  if(!v) return null;
  if(v?.toDate) return v.toDate();
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

function buildCustomerIndex(){
  const map = new Map(); // key: normalized name -> record
  const touch = (rawName)=>{
    const name = (rawName||'').trim();
    if(!name) return null;
    const key = name.toLowerCase();
    if(!map.has(key)) map.set(key, { name, purchases:[], chalans:[], exchanges:[], lastActivity:null, contact:'', address:'' });
    return map.get(key);
  };
  const bump = (rec, date)=>{ if(date && (!rec.lastActivity || date > rec.lastActivity)) rec.lastActivity = date; };

  [...invData.map(u=>({...u,_src:'inventory'})), ...hhInvData.map(u=>({...u,_src:'hh_inventory'}))].filter(u=>u.status==='Sold' && u.customerName).forEach(u=>{
    const rec = touch(u.customerName); if(!rec) return;
    const date = toDateSafe(u.soldAt);
    rec.purchases.push({ model:u.model, chassis:u.chassis, regNo:u.regNo, date, soldFrom:u.soldFrom, id:u.id, source:u._src });
    bump(rec, date);
  });
  chalanData.forEach(c=>{
    const rec = touch(c.custName); if(!rec) return;
    const date = toDateSafe(c.createdAt);
    rec.chalans.push({ model:c.model, chalanNo:c.chalanNo, deliveryDate:c.deliveryDate, date, id:c.id });
    if(c.contact) rec.contact = c.contact;
    if(c.address) rec.address = c.address;
    bump(rec, date);
  });
  [...exchangeData, ...exchangeSrData].forEach(e=>{
    const rec = touch(e.customerName); if(!rec) return;
    const date = toDateSafe(e.addedAt);
    rec.exchanges.push({ model:e.model, regNo:e.regNo, valuation:e.valuation, date });
    bump(rec, date);
  });

  return [...map.values()].sort((a,b)=>{
    const at = a.lastActivity?.getTime()||0, bt = b.lastActivity?.getTime()||0;
    return bt - at;
  });
}

function renderCustomersPage(){
  const wrap = document.getElementById('customersListWrap');
  if(!wrap) return;
  const all = buildCustomerIndex();
  const q = customerSearchTerm.toLowerCase().trim();
  const list = q ? all.filter(c=>c.name.toLowerCase().includes(q)) : all;

  document.getElementById('customersTotalChip').textContent = `${all.length} customer${all.length!==1?'s':''}`;

  if(!list.length){
    wrap.innerHTML = `<div class="col-span-full py-16 text-center text-slate-400"><i class="fas fa-address-card text-3xl opacity-25 block mb-2"></i><p class="text-sm">${all.length ? 'No matching customers.' : 'No customer activity on file yet — Sold units, Chalans, and Exchanges will show up here automatically.'}</p></div>`;
    return;
  }

  wrap.innerHTML = list.map(c=>{
    const initials = c.name.split(/\s+/).slice(0,2).map(w=>w[0]?.toUpperCase()||'').join('');
    const lastLabel = c.lastActivity ? c.lastActivity.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}) : '—';
    return `
    <div class="yng-card-shell p-4 cursor-pointer hover:shadow-md transition-shadow" onclick="openCustomerDetail('${escapeJsAttr(c.name)}')">
      <div class="flex items-center gap-3 mb-3">
        <div class="w-11 h-11 rounded-full bg-amber-50 flex items-center justify-center flex-shrink-0 font-black text-amber-600 text-sm">${escapeHtml(initials||'?')}</div>
        <div class="min-w-0">
          <div class="font-bold text-slate-800 text-sm truncate" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</div>
          <div class="text-[11px] text-slate-400">Last activity: ${lastLabel}</div>
        </div>
      </div>
      <div class="flex gap-2 flex-wrap text-[11px] font-bold">
        <span class="px-2 py-1 rounded-md bg-emerald-50 text-emerald-600"><i class="fas fa-motorcycle mr-1"></i>${c.purchases.length} bought</span>
        <span class="px-2 py-1 rounded-md bg-blue-50 text-bajaj-blue"><i class="fas fa-file-invoice mr-1"></i>${c.chalans.length} chalan</span>
        <span class="px-2 py-1 rounded-md bg-orange-50 text-orange-600"><i class="fas fa-right-left mr-1"></i>${c.exchanges.length} exchange</span>
      </div>
    </div>`;
  }).join('');
}

document.getElementById('customerSearch')?.addEventListener('input', function(){
  customerSearchTerm = this.value;
  renderCustomersPage();
});

window.openCustomerDetail = (name)=>{
  const all = buildCustomerIndex();
  const c = all.find(x=>x.name===name);
  if(!c){ toast('Customer not found.','err'); return; }
  document.getElementById('customerDetailName').textContent = c.name;
  const fmt = d => d ? d.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}) : '—';
  const section = (title, icon, items, renderItem) => !items.length ? '' : `
    <div class="mb-5">
      <div class="text-xs font-extrabold text-slate-400 uppercase tracking-wide mb-2 flex items-center gap-1.5"><i class="fas ${icon}"></i> ${title} (${items.length})</div>
      <div class="space-y-2">${items.sort((a,b)=>(b.date?.getTime()||0)-(a.date?.getTime()||0)).map(renderItem).join('')}</div>
    </div>`;
  const body = document.getElementById('customerDetailBody');
  body.innerHTML = `
    ${(c.contact || c.address) ? `<div class="mb-5 p-3 bg-slate-50 rounded-xl text-sm text-slate-600">
      ${c.contact ? `<div class="flex items-center gap-2 mb-1"><i class="fas fa-phone text-slate-400 text-xs"></i>${escapeHtml(c.contact)}</div>` : ''}
      ${c.address ? `<div class="flex items-center gap-2"><i class="fas fa-location-dot text-slate-400 text-xs"></i>${escapeHtml(c.address)}</div>` : ''}
    </div>` : ''}
    ${section('Purchases', 'fa-motorcycle', c.purchases, p=>`<div class="flex items-center justify-between px-3 py-2 bg-emerald-50/50 rounded-lg text-sm"><span class="font-semibold text-slate-700">${escapeHtml(p.model||'—')}${p.soldFrom?` <span class="text-[10px] text-slate-400 font-normal">· ${escapeHtml(p.soldFrom)}</span>`:''}</span><span class="text-slate-400 text-xs">${fmt(p.date)}</span></div>`)}
    ${section('Chalans', 'fa-file-invoice', c.chalans, ch=>`<div class="flex items-center justify-between px-3 py-2 bg-blue-50/50 rounded-lg text-sm"><span class="font-semibold text-slate-700">${escapeHtml(ch.model||'—')} ${ch.chalanNo?'#'+escapeHtml(ch.chalanNo):''}</span><span class="text-slate-400 text-xs">${fmt(ch.date)}</span></div>`)}
    ${section('Exchanges', 'fa-right-left', c.exchanges, e=>`<div class="flex items-center justify-between px-3 py-2 bg-orange-50/50 rounded-lg text-sm"><span class="font-semibold text-slate-700">${escapeHtml(e.model||'—')}</span><span class="text-slate-400 text-xs">${e.valuation?'Rs. '+Number(e.valuation).toLocaleString('en-IN'):''} · ${fmt(e.date)}</span></div>`)}
  `;
  const modal = document.getElementById('customerDetailModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
};

window.closeCustomerDetail = ()=>{
  const modal = document.getElementById('customerDetailModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
};
