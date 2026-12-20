/* ==========================================================================
   js/export/excel-exports.js
   Excel exports (inventory, HH, all inventory, price list)
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Shared helpers for export columns (Entry Date / Days in Stock / Area) ─── */
function _xlToDate(v){
  if(!v) return null;
  const d = v.toDate ? v.toDate() : new Date(v);
  return isNaN(d.getTime()) ? null : d;
}
function _xlEntryDate(u){
  const d = _xlToDate(u.addedAt);
  return d ? d.toLocaleDateString('en-GB') : '';
}
// Days in stock: for sold units, counts from entry to the sold date (if known);
// otherwise from entry to today.
function _xlDaysInStock(u){
  const added = _xlToDate(u.addedAt);
  if(!added) return '';
  const isSold = u.status==='Sold' || u.hhFlag==='Hide';
  const end = (isSold && _xlToDate(u.soldAt)) || new Date();
  return Math.max(0, Math.floor((end.getTime() - added.getTime()) / 86400000));
}

/* ─── Excel Export (current view — respects active filter/search) ─── */
window.exportInventoryToExcel = ()=>{
  const list = getFilteredInv();
  if(!list.length){ toast('Nothing to export in the current view.','warn'); return; }
  const sorted = [...list].sort((a,b)=>(Number(a.sn)||9999)-(Number(b.sn)||9999));
  const rows = sorted.map(s=>({
    'S.N': s.sn||'',
    'Model': s.model||'',
    'Chassis No': s.chassis||'',
    'Engine No': s.engine||'',
    'Reg. No': s.regNo||'',
    'Colour': s.color||'', 'Make Year': s.makeYear||'',
    'Area': s.area||'Workshop',
    'Status': s.hhFlag==='Hide' ? 'Sold (HH Hide)' : (s.status||'Available'),
    'HH Flag': s.hhFlag||'',
    'Customer': s.customerName||'',
    'Entry Date': _xlEntryDate(s),
    'Days in Stock': _xlDaysInStock(s)
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{wch:6},{wch:26},{wch:20},{wch:16},{wch:18},{wch:12},{wch:10},{wch:14},{wch:12},{wch:14},{wch:22},{wch:12},{wch:13}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Inventory');
  XLSX.writeFile(wb, `inventory_export_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`Exported ${rows.length} unit(s).`);
};

window.exportHHInventoryToExcel = ()=>{
  const list = getFilteredHHInv();
  if(!list.length){ toast('Nothing to export in the current view.','warn'); return; }
  const sorted = [...list].sort((a,b)=>(Number(a.sn)||0)-(Number(b.sn)||0));
  const rows = sorted.map(s=>({
    'S.N': s.sn||'',
    'Model': s.model||'',
    'Chassis No': s.chassis||'',
    'Reg. No': s.regNo||'',
    'Colour': s.color||'', 'Make Year': s.makeYear||'',
    'Event / Mela': s.eventName||'',
    'Owner': s.owner==='other' ? (s.ownerName||'Other') : (s.owner==='hh' ? 'HH' : 'Dealer'),
    'Status': s.status||'Available',
    'Customer': s.customerName||'',
    'Entry Date': _xlEntryDate(s),
    'Days in Stock': _xlDaysInStock(s)
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{wch:6},{wch:26},{wch:20},{wch:18},{wch:12},{wch:10},{wch:20},{wch:14},{wch:12},{wch:22},{wch:12},{wch:13}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'HH Inventory');
  XLSX.writeFile(wb, `hh_inventory_export_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`Exported ${rows.length} HH unit(s).`);
};

window.exportAllInventoryToExcel = ()=>{
  const invDupIds = computeDuplicateIdSet();
  const hhDupIds = computeHHDuplicateIdSet();
  let combined = [
    ...invData.map(s=>({ ...s, __source:'Inventory', __isDup: invDupIds.has(s.id) })),
    ...hhInvData.map(s=>({ ...s, __source:'HH Inventory', __isDup: hhDupIds.has(s.id) }))
  ];
  if(allInvSourceFilter !== 'all') combined = combined.filter(s=>s.__source===(allInvSourceFilter==='inventory'?'Inventory':'HH Inventory'));
  const q = allInvSearchTerm.toLowerCase().trim();
  if(q){
    combined = combined.filter(s=>
      String(s.model||'').toLowerCase().includes(q) || String(s.chassis||'').toLowerCase().includes(q) ||
      String(s.engine||'').toLowerCase().includes(q) || String(s.regNo||'').toLowerCase().includes(q) ||
      String(s.color||'').toLowerCase().includes(q) || String(s.makeYear||'').includes(q) || String(s.customerName||'').toLowerCase().includes(q)
    );
  }
  if(!combined.length){ toast('Nothing to export in the current view.','warn'); return; }
  const sorted = combined.sort((a,b)=> (a.__source===b.__source ? (Number(a.sn)||9999)-(Number(b.sn)||9999) : (a.__source==='Inventory'?-1:1)));
  const rows = sorted.map((s,idx)=>({
    'Source': s.__source,
    'S.N': idx+1,
    'Source S.N': s.sn||'',
    'Model': s.model||'',
    'Chassis No': s.chassis||'',
    'Engine No': s.engine||'',
    'Reg. No': s.regNo||'',
    'Colour': s.color||'', 'Make Year': s.makeYear||'',
    'Status': s.__source==='Inventory' ? (s.hhFlag==='Hide' ? 'Sold (HH Hide)' : (s.status||'Available')) : (s.status||'Available'),
    'Customer': s.customerName||'',
    'Area': s.__source==='Inventory' ? (s.area||'Workshop') : '',
    'Entry Date': _xlEntryDate(s),
    'Days in Stock': _xlDaysInStock(s),
    'Duplicate': s.__isDup ? 'Yes' : ''
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{wch:12},{wch:6},{wch:10},{wch:26},{wch:20},{wch:16},{wch:18},{wch:12},{wch:10},{wch:14},{wch:22},{wch:12},{wch:12},{wch:13},{wch:10}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'All Inventory');
  XLSX.writeFile(wb, `all_inventory_export_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`Exported ${rows.length} unit(s).`);
};

window.exportPriceListToExcel = ()=>{
  if(!allMasterBikes.length){ toast('Price list is empty — nothing to export.','warn'); return; }
  const sorted = [...allMasterBikes].sort((a,b)=>(Number(a.sn)||9999)-(Number(b.sn)||9999));
  const rows = sorted.map(b=>({
    'S.N': b.sn||'',
    'Model': b.name||'',
    'Category': b.category||'',
    'Price': b.price||0,
    'Insurance': b.Insurance||0,
    'Finance Insurance': b.financeInsurance||0,
    '1st Party Insurance': b.firstPartyInsurance||0,
    '3rd Party Insurance': b.thirdPartyInsurance||0,
    'Image URL': b.img||''
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{wch:6},{wch:26},{wch:12},{wch:12},{wch:12},{wch:16},{wch:16},{wch:16},{wch:30}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Price List');
  XLSX.writeFile(wb, `price_list_export_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`Exported ${rows.length} model(s).`);
};
