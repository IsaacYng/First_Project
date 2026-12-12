/* ==========================================================================
   js/inventory/unit-transfers.js
   Transfers between Inventory and HH, unit status / HH flag setters
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// A unit physically moves between the showroom and a mela/outdoor stall
// often enough that it needs to be a one-tap action, not "delete here,
// retype everything there." Both directions carry over model/chassis/
// engine/regNo/color as-is; whatever's specific to the side it's leaving
// (HH's event name, Inventory's HH-report flag) doesn't carry over since
// it doesn't mean anything on the other side.
// Math.max() over hhInvData/invData alone isn't reliable here — those
// arrays only ever hold the current page (30 by default), so on a
// dealership with more stock than that, the loaded page's highest S.N
// isn't the REAL highest one, and reusing it would silently collide with
// a unit that exists beyond the current page. A tiny orderBy-desc-limit-1
// query sidesteps that by asking Firestore directly instead of guessing
// from whatever happens to be loaded.
async function getAccurateNextSn(colName){
  try{
    const snap = await getDocs(query(collection(db,colName), orderBy('sn','desc'), limit(1)));
    if(snap.empty) return 1;
    return (Number(snap.docs[0].data().sn) || 0) + 1;
  }catch(e){
    console.error('getAccurateNextSn failed, falling back to loaded-page max', e);
    const arr = colName==='hh_inventory' ? hhInvData : invData;
    return arr.length ? Math.max(...arr.map(x=>Number(x.sn)||0)) + 1 : 1;
  }
}

window.transferToHH = async (id) => {
  const s = invData.find(x=>x.id===id);
  if(!s){ toast('Unit not found.','err'); return; }
  const isSold = s.status==='Sold' || s.hhFlag==='Hide';
  const ok = await showConfirm({
    title: isSold ? 'Transfer this sale to HH Inventory?' : 'Transfer to HH Inventory?',
    message: isSold
      ? `Move "${s.model}" (${s.chassis}) from showroom Inventory to HH Inventory? It's Sold${s.customerName?' to '+escapeHtml(s.customerName):''} — that status and customer carry over, it won't reset to Available.`
      : `Move "${s.model}" (${s.chassis}) from showroom Inventory to HH Inventory (mela/outdoor stock)? It'll show up there as Available.`,
    okText: 'Yes, Transfer',
    okColorClass: 'text-bajaj-blue hover:bg-blue-50',
    iconClass: 'fa-right-left', iconColor: '#0FA4AF', iconBg: '#DFF3F4'
  });
  if(!ok) return;
  try{
    const nextSn = await getAccurateNextSn('hh_inventory');
    const payload = {
      sn: nextSn, model: s.model||'', chassis: s.chassis||'', engine: s.engine||'', regNo: s.regNo||'', color: s.color||'', makeYear: normalizeMakeYear(s.makeYear) || currentMakeYear(),
      eventName: '', owner: 'dealer', ownerName: '',
      status: isSold ? 'Sold' : 'Available', customerName: isSold ? (s.customerName||'') : '', addedAt: new Date()
    };
    if(isSold){ payload.soldAt = s.soldAt || new Date(); payload.soldFrom = s.soldFrom || 'Showroom'; }
    await addDoc(collection(db,'hh_inventory'), payload);
    await deleteDoc(doc(db,'inventory', id));
    logActivity('Transferred to HH Inventory', 'inventory', { model: s.model, chassis: s.chassis, customerName: s.customerName });
    toast(`"${s.model}" moved to HH Inventory — S.N ${nextSn} assigned${isSold?' (Sold carried over)':''}.`);
    // A brand-new unit always lands with the highest S.N, which the
    // ascending, page-limited HH Inventory query can push past the
    // default page — bump the limit enough to cover it and jump straight
    // there, so "where did it go" never comes up in the first place.
    hhPageLimit = Math.max(hhPageLimit, nextSn + 5);
    loadHHInventory();
    window.switchSec('hhinv');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

// Same core steps as the manual transferToInventory() button above — proper
// server-side S.N, Sold status/customer/soldAt/soldFrom carried over — just
// without the confirm dialog, since this runs automatically right after
// _setHHInvStatus marks a unit Sold rather than from a person clicking a
// "Transfer" button on purpose.
async function autoTransferSoldHHToInventory(id, s){
  try{
    const nextSn = await getAccurateNextSn('inventory');
    const payload = {
      sn: nextSn, model: s.model||'', chassis: s.chassis||'', engine: s.engine||'', regNo: s.regNo||'', color: s.color||'', makeYear: normalizeMakeYear(s.makeYear) || currentMakeYear(),
      status: 'Sold', customerName: s.customerName||'', addedAt: new Date(),
      soldAt: s.soldAt || new Date(), soldFrom: s.soldFrom || 'Mela/Event'
    };
    await addDoc(collection(db,'inventory'), payload);
    await deleteDoc(doc(db,'hh_inventory', id));
    logActivity('Auto-Transferred to Inventory', 'hh_inventory', { model: s.model, chassis: s.chassis, customerName: s.customerName });
    invPageLimit = Math.max(invPageLimit, nextSn + 5);
    loadLiveStock();
  }catch(e){ console.error('autoTransferSoldHHToInventory failed', e); }
}

window.transferToInventory = async (id) => {
  const s = hhInvData.find(x=>x.id===id);
  if(!s){ toast('Unit not found.','err'); return; }
  const isSold = s.status==='Sold';
  const ok = await showConfirm({
    title: isSold ? 'Transfer this sale to showroom Inventory?' : 'Transfer to Showroom Inventory?',
    message: isSold
      ? `Move "${s.model}" (${s.chassis}) from HH Inventory back to showroom Inventory? It's Sold${s.customerName?' to '+escapeHtml(s.customerName):''} — that status and customer carry over, it won't reset to Available.`
      : `Move "${s.model}" (${s.chassis}) from HH Inventory back to showroom Inventory? It'll show up there as Available.`,
    okText: 'Yes, Transfer',
    okColorClass: 'text-bajaj-blue hover:bg-blue-50',
    iconClass: 'fa-right-left', iconColor: '#0FA4AF', iconBg: '#DFF3F4'
  });
  if(!ok) return;
  try{
    const nextSn = await getAccurateNextSn('inventory');
    const payload = {
      sn: nextSn, model: s.model||'', chassis: s.chassis||'', engine: s.engine||'', regNo: s.regNo||'', color: s.color||'', makeYear: normalizeMakeYear(s.makeYear) || currentMakeYear(),
      status: isSold ? 'Sold' : 'Available', customerName: isSold ? (s.customerName||'') : '', addedAt: new Date()
    };
    if(isSold){ payload.soldAt = s.soldAt || new Date(); payload.soldFrom = s.soldFrom || 'Mela/Event'; }
    await addDoc(collection(db,'inventory'), payload);
    await deleteDoc(doc(db,'hh_inventory', id));
    logActivity('Transferred to Inventory', 'hh_inventory', { model: s.model, chassis: s.chassis, customerName: s.customerName });
    toast(`"${s.model}" moved back to showroom Inventory — S.N ${nextSn} assigned${isSold?' (Sold carried over)':''}.`);
    invPageLimit = Math.max(invPageLimit, nextSn + 5);
    loadLiveStock();
    window.switchSec('inv');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window._setUnitStatus = async (id, status) => {
  const s = invData.find(x=>x.id===id);
  const modelLabel = s ? `${escapeHtml(s.model)} — ${escapeHtml(s.color||'')}`.trim() : 'this unit';
  const needsCustomer = (status==='Booked' || status==='Sold');
  const existingName = escapeHtml(s?.customerName||'');
  // No "Sold From" here — main Inventory is showroom stock only (that's
  // the whole distinction from HH Inventory's mela/event stock), so
  // asking where a sale came from would just be asking a question with
  // only one possible answer.
  const message = needsCustomer
    ? `<b>${modelLabel}</b> will be marked <b>${status}</b>.<br><br>
       <label style="font-size:10.5px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:5px;">Customer Name (optional)</label>
       <input id="confirmCustomerNameInput_invStatus" type="text" value="${existingName}" placeholder="e.g. Santosh Gahatraj Kami"
         style="width:100%;padding:9px 12px;border:2px solid #E2E8F0;border-radius:8px;font-size:13.5px;font-weight:600;color:#1F2430;box-sizing:border-box;outline:none;">`
    : `<b>${modelLabel}</b> will be marked <b>${status}</b>. Confirm?`;
  const proceed = await showConfirm({
    title: 'Mark as '+status+'?',
    message,
    okText:'Confirm',
    okColorClass:'text-bajaj-blue hover:bg-blue-50',
    iconClass:'fa-rotate', iconColor:'#0FA4AF', iconBg:'#DFF3F4'
  });
  if(!proceed) return;
  // Read the embedded input's value right after the modal resolves — the
  // DOM node is still there (only hidden), and nothing else touches it yet.
  const customerName = needsCustomer ? (document.getElementById('confirmCustomerNameInput_invStatus')?.value.trim() || '') : '';
  try{
    const payload = {status, customerName};
    // Timestamp used to auto-archive Sold units to Trash after 6 months —
    // only set (or refreshed) when actually landing on Sold. Always
    // Showroom for main Inventory, so it's set directly rather than asked.
    if(status==='Sold'){ payload.soldAt = new Date(); payload.soldFrom = 'Showroom'; }
    await updateDoc(doc(db,"inventory",id),payload);
    logActivity(status==='Sold' ? 'Marked Sold' : 'Status: '+status, 'inventory', {...s, customerName});
    toast('Unit marked as '+status+(customerName?' — '+customerName:'')+'.');
    if(status==='Sold') maybePromptChalan(id, 'inventory');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window._setHHFlag = async (id, hhFlag) => {
  const s = invData.find(x=>x.id===id);
  const modelLabel = s ? `${escapeHtml(s.model)} — ${escapeHtml(s.color||'')}`.trim() : 'this unit';
  const existingName = escapeHtml(s?.customerName||'');
  const customerField = `<br><br>
    <label style="font-size:10.5px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:5px;">Customer Name (optional)</label>
    <input id="confirmCustomerNameInput_invHHFlag" type="text" value="${existingName}" placeholder="e.g. Santosh Gahatraj Kami"
      style="width:100%;padding:9px 12px;border:2px solid #E2E8F0;border-radius:8px;font-size:13.5px;font-weight:600;color:#1F2430;box-sizing:border-box;outline:none;">`;
  let title, message;
  if(hhFlag==='Sales'){
    title = 'Mark as HH Sales?';
    message = `<b>${modelLabel}</b> will be counted in our stock and reported to HH as sold. Confirm?`;
  } else if(hhFlag==='Hide'){
    title = 'Mark as HH Hide?';
    // HH Hide means the bike is really sold — capture who it went to, same as Mark Sold does.
    message = `<b>${modelLabel}</b> will be removed from our stock count and held back from HH's report.${customerField}`;
  } else {
    title = 'Undo HH flag?';
    message = `Remove the HH flag from <b>${modelLabel}</b> and go back to normal status-based counting. Confirm?`;
  }
  const proceed = await showConfirm({
    title, message, okText:'Confirm',
    okColorClass:'text-bajaj-blue hover:bg-blue-50',
    iconClass:'fa-bullseye', iconColor:'#0FA4AF', iconBg:'#DFF3F4'
  });
  if(!proceed) return;
  const customerName = hhFlag==='Hide' ? (document.getElementById('confirmCustomerNameInput_invHHFlag')?.value.trim() || '') : undefined;
  try{
    const payload = { hhFlag: hhFlag || null };
    if(customerName !== undefined) payload.customerName = customerName;
    await updateDoc(doc(db,"inventory",id), payload);
    logActivity(hhFlag==='Sales' ? 'HH Sales' : (hhFlag==='Hide' ? 'HH Hide (Sold)' : 'HH Flag Undone'), 'inventory', {...s, customerName: customerName!==undefined?customerName:s?.customerName});
    if(hhFlag==='Sales') toast('Marked as HH Sales — counted in our stock, reported to HH.');
    else if(hhFlag==='Hide') toast('Marked as HH Hide'+(customerName?' — '+customerName:'')+' — NOT counted in our stock, held back from HH\'s report.');
    else toast('HH flag cleared.');
    if(hhFlag==='Hide') maybePromptChalan(id, 'inventory');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};
