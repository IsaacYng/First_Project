/* ==========================================================================
   js/payments/payment-ledger.js
   Payment Ledger — table, dashboard, form, export
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   PAYMENT LEDGER — cash actually received, date/mela-wise. Deliberately
   NOT tied 1:1 to Exchange Stock units (one entry can cover several bikes
   sold the same day at the same mela) — it reconciles against Exchange's
   Valuation/Payable totals rather than duplicating per-unit numbers.
   ═══════════════════════════════════════════════════════════════════════ */
let paymentLedgerData = [];

let paymentLedgerUnsub = null;

let currentEditPlId = null;

let plMelaFilter = 'all';

let plSearchTerm = '';

function loadPaymentLedger(){
  if(paymentLedgerUnsub) paymentLedgerUnsub();
  const tbody = document.getElementById('paymentLedgerTableBody');
  paymentLedgerUnsub = onSnapshot(query(collection(db,'payment_ledger'), orderBy('date','desc')), snap=>{
    paymentLedgerData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markPageReady('pg_ledger');
    renderPaymentLedgerTable();
    renderPaymentLedgerDashboard();
  }, err=>{
    console.error('payment_ledger listener failed', err);
    if(tbody) tbody.innerHTML = `<tr><td colspan="8"><div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load payment ledger — check your connection.</p>
      <button onclick="loadPaymentLedger()" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div></td></tr>`;
    toast('Payment ledger sync failed: '+friendlyError(err),'err');
  });
}

window.loadPaymentLedger = loadPaymentLedger;

function populatePlMelaDatalist(){
  const allMela = new Set();
  melaAreas.forEach(m=>{ const v=(m.name||'').trim(); if(v) allMela.add(v); });
  exchangeData.forEach(s=>{ const v=(s.mela||'').trim(); if(v) allMela.add(v); });
  paymentLedgerData.forEach(p=>{ const v=(p.mela||'').trim(); if(v) allMela.add(v); });
  allMela.add('Showroom');
  const optionsHtml = [...allMela].sort((a,b)=>a.localeCompare(b)).map(v=>`<option value="${escapeHtml(v)}"></option>`).join('');
  const dl = document.getElementById('plMelaOptions');
  if(dl) dl.innerHTML = optionsHtml;
}

window.setPlMelaFilter = (mela)=>{
  plMelaFilter = mela;
  renderPaymentLedgerTable();
};

function plSearchMatches(p,q){
  return String(p.mela||'').toLowerCase().includes(q)
      || String(p.remarks||'').toLowerCase().includes(q)
      || String(p.date||'').toLowerCase().includes(q);
}

function getFilteredPaymentLedger(){
  let base = paymentLedgerData;
  if(plMelaFilter !== 'all') base = base.filter(p=>(p.mela||'—')===plMelaFilter);
  if(!plSearchTerm) return base;
  const q = plSearchTerm.toLowerCase().trim();
  return base.filter(p=>plSearchMatches(p,q));
}

document.getElementById('paymentLedgerSearch')?.addEventListener('input', function(){
  plSearchTerm = this.value;
  renderPaymentLedgerTable();
});

function fmtRs(n){ return 'Rs. '+Number(n||0).toLocaleString('en-IN'); }

function renderPaymentLedgerTable(){
  const tbody = document.getElementById('paymentLedgerTableBody');
  if(!tbody) return;
  if(!isPageReady('pg_ledger')){ renderTableSkeleton('paymentLedgerTableBody', 8, 6); ensurePageReadyTimeout('pg_ledger', renderPaymentLedgerTable); return; }
  const list = getFilteredPaymentLedger();
  document.getElementById('paymentLedgerTotalChip').textContent = paymentLedgerData.length+' entr'+(paymentLedgerData.length!==1?'ies':'y');
  document.getElementById('paymentLedgerCount').textContent = list.length+' entr'+(list.length!==1?'ies':'y');

  const melaCounts = {};
  paymentLedgerData.forEach(p=>{ const k = p.mela || '—'; melaCounts[k] = (melaCounts[k]||0)+1; });
  const melaKeys = Object.keys(melaCounts).sort((a,b)=>melaCounts[b]-melaCounts[a]);
  if(!melaKeys.includes(plMelaFilter) && plMelaFilter!=='all') plMelaFilter = 'all';
  const wrap = document.getElementById('paymentLedgerMelaFilterWrap');
  if(wrap){
    wrap.innerHTML = melaKeys.length <= 1 ? '' : buildFilterSelect('setPlMelaFilter', plMelaFilter,
      `All Melas (${paymentLedgerData.length})`, melaKeys.map(k=>({value:k, label:`${k} (${melaCounts[k]})`})));
  }

  if(!list.length){
    tbody.innerHTML = `<tr><td colspan="8"><div class="py-12 text-center text-slate-400"><i class="fas fa-money-bill-wave text-3xl opacity-25 block mb-2"></i><p class="text-sm">${plSearchTerm?'No entries match your search.':'No payment entries yet. Add one above.'}</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(p=>{
    const total = p.total ?? ((p.cash||0)+(p.fonePay||0)+(p.cheque||0)+(p.other||0));
    return `
    <tr class="border-b border-slate-100">
      <td class="px-4 py-3 text-sm text-slate-600 whitespace-nowrap" data-th="Date">${p.date ? new Date(p.date+'T00:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}) : '—'}</td>
      <td class="px-4 py-3 font-semibold text-sm text-slate-800" data-th="Mela">${escapeHtml(p.mela||'—')}
        ${p.remarks ? `<div class="text-[11px] text-slate-400 mt-0.5 max-w-[200px] truncate" title="${escapeHtml(p.remarks)}">${escapeHtml(p.remarks)}</div>` : ''}
      </td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Cash">${p.cash ? fmtRs(p.cash) : '—'}</td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Fone Pay">${p.fonePay ? fmtRs(p.fonePay) : '—'}</td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Cheque">${p.cheque ? fmtRs(p.cheque) : '—'}</td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Other">${p.other ? fmtRs(p.other) : '—'}</td>
      <td class="px-4 py-3 text-sm font-extrabold text-emerald-600" data-th="Total">${fmtRs(total)}</td>
      <td class="px-4 py-3" data-th="Actions">
        <button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'payment_ledger','${p.id}')"><i class="fas fa-ellipsis-vertical"></i></button>
      </td>
    </tr>`;
  }).join('');
}

// Mini dashboard — reconciles this ledger's Collected totals against
// Mela Exchange's own Valuation/Payable totals, grouped by Mela name (the
// two only line up if the same Mela name is used in both places).
function renderPaymentLedgerDashboard(){
  const totalValEl = document.getElementById('plTotalValuation');
  if(!totalValEl) return;
  const melaUnits = exchangeData; // Mela Exchange only — Showroom has no "mela"
  const totalValuation = melaUnits.reduce((sum,s)=>sum+(Number(s.valuation)||0), 0);
  const totalPayable = melaUnits.reduce((sum,s)=>sum+(Number(s.payableAmount) ?? ((Number(s.valuation)||0)-(Number(s.additionalValuation)||0))), 0);
  const totalCollected = paymentLedgerData.reduce((sum,p)=>sum+(Number(p.total) ?? ((p.cash||0)+(p.fonePay||0)+(p.cheque||0)+(p.other||0))), 0);
  const outstanding = totalPayable - totalCollected;

  document.getElementById('plTotalValuation').textContent = fmtRs(totalValuation);
  document.getElementById('plTotalPayable').textContent = fmtRs(totalPayable);
  document.getElementById('plTotalCollected').textContent = fmtRs(totalCollected);
  const outEl = document.getElementById('plOutstanding');
  outEl.textContent = fmtRs(Math.abs(outstanding)) + (outstanding>0 ? ' due' : outstanding<0 ? ' over' : '');
  outEl.className = 'text-xl font-extrabold ' + (outstanding>0 ? 'text-amber-600' : outstanding<0 ? 'text-red-600' : 'text-emerald-600');

  // Per-Mela breakdown — union of Mela names appearing in either Exchange
  // units or ledger entries, so a mela with payments but (not yet) any
  // exchange unit logged still shows up, and vice versa.
  const byMela = {};
  const touch = (name)=>{
    const k = (name||'').trim() || '(No Mela)';
    if(!byMela[k]) byMela[k] = { valuation:0, payable:0, collected:0 };
    return byMela[k];
  };
  melaUnits.forEach(s=>{
    const rec = touch(s.mela);
    rec.valuation += Number(s.valuation)||0;
    rec.payable += Number(s.payableAmount) ?? ((Number(s.valuation)||0)-(Number(s.additionalValuation)||0));
  });
  paymentLedgerData.forEach(p=>{
    const rec = touch(p.mela);
    rec.collected += Number(p.total) ?? ((p.cash||0)+(p.fonePay||0)+(p.cheque||0)+(p.other||0));
  });
  const body = document.getElementById('plByMelaBody');
  const keys = Object.keys(byMela).sort((a,b)=>byMela[b].valuation-byMela[a].valuation);
  if(!keys.length){
    body.innerHTML = `<tr><td colspan="5" class="px-3 py-6 text-center text-slate-400 text-xs">No data yet.</td></tr>`;
  } else {
    body.innerHTML = keys.map(k=>{
      const r = byMela[k];
      const diff = r.payable - r.collected;
      const diffCls = diff>0 ? 'text-amber-600' : diff<0 ? 'text-red-600' : 'text-emerald-600';
      return `<tr class="border-b border-slate-100">
        <td class="px-3 py-2 font-semibold text-slate-700">${escapeHtml(k)}</td>
        <td class="px-3 py-2 text-right text-slate-600">${fmtRs(r.valuation)}</td>
        <td class="px-3 py-2 text-right text-slate-600">${fmtRs(r.payable)}</td>
        <td class="px-3 py-2 text-right text-slate-600">${fmtRs(r.collected)}</td>
        <td class="px-3 py-2 text-right font-bold ${diffCls}">${fmtRs(Math.abs(diff))}${diff!==0?(diff>0?' due':' over'):''}</td>
      </tr>`;
    }).join('');
  }
}

window.openPaymentLedgerFormModal = ()=>{ populatePlMelaDatalist(); document.getElementById('paymentLedgerFormModal').classList.add('open'); };

window.closePaymentLedgerFormModal = ()=>{ document.getElementById('paymentLedgerFormModal').classList.remove('open'); };

function updatePlTotal(){
  const cash = Number(document.getElementById('plCash').value)||0;
  const fonePay = Number(document.getElementById('plFonePay').value)||0;
  const cheque = Number(document.getElementById('plCheque').value)||0;
  const other = Number(document.getElementById('plOther').value)||0;
  document.getElementById('plTotalDisplay').textContent = fmtRs(cash+fonePay+cheque+other);
}

window.updatePlTotal = updatePlTotal;

window.cancelPaymentLedgerEdit = ()=>{
  currentEditPlId = null;
  ['plDate','plMela','plCash','plFonePay','plCheque','plOther','plRemarks'].forEach(id=>document.getElementById(id).value='');
  updatePlTotal();
  const btn = document.getElementById('savePaymentLedgerBtn');
  btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Save Entry';
  document.getElementById('paymentLedgerFormTitle').textContent = 'Add Payment Entry';
  const cancel = document.getElementById('cancelPaymentLedgerBtn');
  cancel.classList.add('hidden'); cancel.classList.remove('flex');
  closePaymentLedgerFormModal();
};

window._editPaymentLedger = (id)=>{
  const p = paymentLedgerData.find(x=>x.id===id); if(!p) return;
  document.getElementById('plDate').value = p.date||'';
  document.getElementById('plMela').value = p.mela||'';
  document.getElementById('plCash').value = p.cash||'';
  document.getElementById('plFonePay').value = p.fonePay||'';
  document.getElementById('plCheque').value = p.cheque||'';
  document.getElementById('plOther').value = p.other||'';
  document.getElementById('plRemarks').value = p.remarks||'';
  updatePlTotal();
  currentEditPlId = id;
  const btn = document.getElementById('savePaymentLedgerBtn');
  btn.innerHTML = '<i class="fas fa-rotate"></i> Update Entry';
  document.getElementById('paymentLedgerFormTitle').textContent = 'Edit Payment Entry';
  const cancel = document.getElementById('cancelPaymentLedgerBtn');
  cancel.classList.remove('hidden'); cancel.classList.add('flex');
  openPaymentLedgerFormModal();
};

document.getElementById('savePaymentLedgerBtn').addEventListener('click', async ()=>{
  const dateVal = document.getElementById('plDate').value;
  if(!dateVal){ toast('Pick a date.','err'); return; }
  const melaCheck = Validate.text(document.getElementById('plMela').value, { min:0, max:80, label:'Mela' });
  if(!melaCheck.ok){ toast(melaCheck.error,'err'); return; }
  const cash = Number(document.getElementById('plCash').value)||0;
  const fonePay = Number(document.getElementById('plFonePay').value)||0;
  const cheque = Number(document.getElementById('plCheque').value)||0;
  const other = Number(document.getElementById('plOther').value)||0;
  if([cash,fonePay,cheque,other].some(v=>v<0)){ toast('Amounts cannot be negative.','err'); return; }
  const total = cash+fonePay+cheque+other;
  if(total<=0){ toast('Enter at least one payment amount.','err'); return; }
  const remarksCheck = Validate.text(document.getElementById('plRemarks').value, { min:0, max:500, label:'Remarks' });
  if(!remarksCheck.ok){ toast(remarksCheck.error,'err'); return; }
  const payload = { date:dateVal, mela:melaCheck.value, cash, fonePay, cheque, other, total, remarks:remarksCheck.value };
  const saveBtn = document.getElementById('savePaymentLedgerBtn');
  const saveBtnOrigHtml = saveBtn.innerHTML;
  saveBtn.disabled = true;
  try{
    if(currentEditPlId){
      await updateDoc(doc(db,'payment_ledger',currentEditPlId), payload);
      logActivity('Updated', 'payment_ledger', { model:payload.mela||'Payment Entry' });
      toast('Payment entry updated!');
    } else {
      await addDoc(collection(db,'payment_ledger'), {...payload, addedAt:new Date()});
      logActivity('Added', 'payment_ledger', { model:payload.mela||'Payment Entry' });
      toast('Payment entry added!');
    }
    window.cancelPaymentLedgerEdit();
    document.getElementById('paymentLedgerFormModal')?.classList.remove('open');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
  finally{
    saveBtn.disabled = false;
    saveBtn.innerHTML = saveBtnOrigHtml;
  }
});

window.exportPaymentLedgerToExcel = ()=>{
  const list = getFilteredPaymentLedger();
  if(!list.length){ toast('Nothing to export in the current view.','warn'); return; }
  const rows = list.map(p=>({
    'Date': p.date||'', 'Mela': p.mela||'', 'Cash': p.cash||0, 'Fone Pay': p.fonePay||0,
    'Cheque': p.cheque||0, 'Other': p.other||0, 'Total': p.total ?? ((p.cash||0)+(p.fonePay||0)+(p.cheque||0)+(p.other||0)),
    'Remarks': p.remarks||''
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{wch:12},{wch:24},{wch:12},{wch:12},{wch:12},{wch:12},{wch:14},{wch:30}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Payment Ledger');
  XLSX.writeFile(wb, `payment_ledger_export_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`Exported ${rows.length} entr${rows.length!==1?'ies':'y'}.`);
};
