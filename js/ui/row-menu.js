/* ==========================================================================
   js/ui/row-menu.js
   Row action kebab (3-dot) menu
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

let openKebabMenu = null;

let openKebabBtn = null;

function closeKebabMenu(){
  if(openKebabMenu){ openKebabMenu.remove(); openKebabMenu = null; }
  if(openKebabBtn){ openKebabBtn.classList.remove('active'); openKebabBtn = null; }
}

// actions: array of { label, icon, onClick, danger:bool }
function openKebabMenuFor(btn, actions){
  const alreadyOpenForThis = openKebabBtn === btn;
  closeKebabMenu();
  if(alreadyOpenForThis) return; // acts as toggle — clicking again closes it

  const menu = document.createElement('div');
  menu.className = 'kebab-menu';
  menu.innerHTML = actions.map((a,i)=>`
    <button type="button" data-idx="${i}" class="${a.danger?'kebab-del':'kebab-edit'}">
      <i class="fas ${a.icon}"></i> ${a.label}
    </button>`).join('');
  document.body.appendChild(menu);

  // position near the button, keeping inside viewport
  const r = btn.getBoundingClientRect();
  const mw = menu.offsetWidth || 150;
  const mh = menu.offsetHeight || 90;
  let left = r.right - mw;
  let top = r.bottom + 6;
  if(left < 8) left = 8;
  if(left + mw > window.innerWidth - 8) left = window.innerWidth - mw - 8;
  if(top + mh > window.innerHeight - 8) top = r.top - mh - 6;
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';

  menu.querySelectorAll('button').forEach(b=>{
    b.addEventListener('click', (e)=>{
      e.stopPropagation();
      const idx = Number(b.dataset.idx);
      closeKebabMenu();
      actions[idx].onClick();
    });
  });

  btn.classList.add('active');
  openKebabMenu = menu;
  openKebabBtn = btn;
}

document.addEventListener('click', (e)=>{
  if(openKebabMenu && !openKebabMenu.contains(e.target) && !(openKebabBtn && openKebabBtn.contains(e.target))){
    closeKebabMenu();
  }
});

window.addEventListener('scroll', closeKebabMenu, true);

window.addEventListener('resize', closeKebabMenu);

window._toggleKebab = (btn, type, id) => {
  if(type === 'bikes'){
    openKebabMenuFor(btn, [
      { label:'Edit', icon:'fa-pen', onClick:()=>window._editMaster(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('bikes', id) }
    ]);
  } else if(type === 'events'){
    openKebabMenuFor(btn, [
      { label:'Edit', icon:'fa-pen', onClick:()=>window.openEventFormModal(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('events', id) }
    ]);
  } else if(type === 'documents'){
    const docActions = [
      { label:'Preview', icon:'fa-eye', onClick:()=>window.openDocPreview(id) },
      { label:'Download', icon:'fa-download', onClick:()=>window.downloadDocument(id) },
      { label:'Edit', icon:'fa-pen', onClick:()=>window.openDocUploadModal(id) }
    ];
    // A Normal ID can delete their own upload; anyone else's still needs a
    // Master ID.
    const d = documents.find(x=>x.id===id);
    const isMine = d?.uploadedBy && (d.uploadedBy===currentUserEmail || d.uploadedBy===currentUserName);
    if(currentUserRole === 'owner' || isMine) docActions.push({ label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('documents', id) });
    openKebabMenuFor(btn, docActions);
  } else if(type === 'model_aliases'){
    openKebabMenuFor(btn, [
      { label:'Edit', icon:'fa-pen', onClick:()=>window.openAliasFormModal(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteModelAlias(id) }
    ]);
  } else if(type === 'chalans'){
    openKebabMenuFor(btn, [
      { label:'Select', icon:'fa-square-check', onClick:()=>window._selectRow('chalans', id) },
      { label:'Re-print', icon:'fa-print', onClick:()=>window.reprintChalan(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteChalan(id) }
    ]);
  } else if(type === 'important'){
    openKebabMenuFor(btn, [
      { label:'Edit', icon:'fa-pen', onClick:()=>window.openImportantFormModal(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteImportant(id) }
    ]);
  } else if(type === 'hh_inventory'){
    const s = hhInvData.find(x=>x.id===id);
    const cur = s?.status || 'Available';
    const hh = s?.hhFlag || null; // 'Sales' | 'Hide' | null — same field, same meaning as Inventory's own flag
    // "Finalized" = the unit has actually gone out the door (Sold, or HH
    // Hide which is functionally the same thing) — once there, Booked/HH
    // toggles stop making sense; only an undo-back-to-Available and the
    // Delivery Challan belong in the menu. Mirrors Inventory's own logic
    // exactly, on request — one flag system across both, not two
    // different concepts to keep straight.
    const isFinalized = !!hh || cur === 'Sold';
    let statusActions;
    if(hh){
      statusActions = [{ label: 'Undo HH '+hh, icon:'fa-bullseye', onClick:()=>window._setHHInvFlag(id, null) }];
    } else if(cur === 'Sold'){
      statusActions = [{ label:'Mark Available', icon:'fa-rotate-left', onClick:()=>window._setHHInvStatus(id, 'Available') }];
    } else {
      statusActions = ['Available','Booked','Sold']
        .filter(st => st !== cur)
        .map(st => ({
          label: 'Mark '+st,
          icon: st==='Sold' ? 'fa-tag' : (st==='Booked' ? 'fa-bookmark' : 'fa-rotate-left'),
          onClick: () => window._setHHInvStatus(id, st)
        }));
    }
    const hhActions = isFinalized ? [] : [
      { label:'Make HH Sales', icon:'fa-bullseye', onClick:()=>window._setHHInvFlag(id, 'Sales') },
      { label:'Make HH Hide', icon:'fa-bullseye', onClick:()=>window._setHHInvFlag(id, 'Hide') }
    ];
    // If this exact unit already has a Chalan on file, offer Re-print
    // instead of opening a fresh form — that form would otherwise let
    // staff generate a second, duplicate Chalan record for the same bike.
    const existingChalanHH = chalanData.find(c=>c.unitId===id);
    const chalanAction = isFinalized
      ? [existingChalanHH
          ? { label:'Re-print Delivery Challan', icon:'fa-print', onClick:()=>window.reprintChalan(existingChalanHH.id) }
          : { label:'Delivery Challan', icon:'fa-file-invoice', onClick:()=>window.openChalanModal(id, 'hh_inventory') }]
      : [];
    // Sold units transfer too — a mela sale still needs to land in the
    // main showroom Inventory records (that's where dealership-wide sales
    // reporting lives), so the transfer option stays available regardless
    // of status. transferToInventory() below carries status/customer over.
    const transferAction = [{ label: isFinalized ? 'Transfer Sale to Inventory' : 'Transfer to Inventory', icon:'fa-right-left', onClick:()=>window.transferToInventory(id) }];
    openKebabMenuFor(btn, [
      { label:'Select', icon:'fa-square-check', onClick:()=>window._selectRow('hh_inventory', id) },
      ...statusActions,
      ...hhActions,
      ...chalanAction,
      ...transferAction,
      { label:'Edit', icon:'fa-pen', onClick:()=>window._editHHInv(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('hh_inventory', id) }
    ]);
  } else if(type === 'inventory'){
    const s = invData.find(x=>x.id===id);
    const cur = s?.status || 'Available';
    const hh = s?.hhFlag || null; // 'Sales' | 'Hide' | null
    // HH (Hansraj Hulaschand — the distributor) reporting flag — a standalone
    // 3-state field (Sales / Hide / none):
    //  HH Sales -> counts in OUR stock, reported to HH as sold
    //  HH Hide  -> does NOT count in our stock, held back from HH's report
    //           (functionally the bike is really sold — same as Mark Sold)
    // "Finalized" = the unit has actually gone out the door (Sold, or HH
    // Hide which is functionally the same thing) — once there, Booked/HH
    // toggles stop making sense; only an undo-back-to-Available and the
    // Delivery Challan belong in the menu.
    const isFinalized = !!hh || cur === 'Sold';
    let statusActions;
    if(hh){
      statusActions = [{ label: 'Undo HH '+hh, icon:'fa-bullseye', onClick:()=>window._setHHFlag(id, null) }];
    } else if(cur === 'Sold'){
      statusActions = [{ label:'Mark Available', icon:'fa-rotate-left', onClick:()=>window._setUnitStatus(id, 'Available') }];
    } else {
      statusActions = ['Available','Booked','Sold']
        .filter(st => st !== cur)
        .map(st => ({
          label: 'Mark '+st,
          icon: st==='Sold' ? 'fa-tag' : (st==='Booked' ? 'fa-bookmark' : 'fa-rotate-left'),
          onClick: () => window._setUnitStatus(id, st)
        }));
    }
    const hhActions = isFinalized ? [] : [
      { label:'Make HH Sales', icon:'fa-bullseye', onClick:()=>window._setHHFlag(id, 'Sales') },
      { label:'Make HH Hide', icon:'fa-bullseye', onClick:()=>window._setHHFlag(id, 'Hide') }
    ];
    // Only a unit that's actually been delivered needs a Delivery Challan —
    // there's no insurance/handover to paper for one still sitting on
    // the floor as Available or Booked.
    // Same duplicate-prevention as HH Inventory — if a Chalan already
    // exists for this unit, jump straight to reprinting it.
    const existingChalanInv = chalanData.find(c=>c.unitId===id);
    const chalanAction = isFinalized
      ? [existingChalanInv
          ? { label:'Re-print Delivery Challan', icon:'fa-print', onClick:()=>window.reprintChalan(existingChalanInv.id) }
          : { label:'Delivery Challan', icon:'fa-file-invoice', onClick:()=>window.openChalanModal(id, 'inventory') }]
      : [];
    // Sold/HH-Hide units can still be transferred — e.g. a unit sold out of
    // the showroom that actually needs to be recorded against a mela/HH
    // stall's books. transferToHH() below carries status/customer over.
    const transferAction = [{ label: isFinalized ? 'Transfer Sale to HH Inventory' : 'Transfer to HH Inventory', icon:'fa-right-left', onClick:()=>window.transferToHH(id) }];
    openKebabMenuFor(btn, [
      { label:'Select', icon:'fa-square-check', onClick:()=>window._selectRow('inventory', id) },
      ...statusActions,
      ...hhActions,
      ...chalanAction,
      ...transferAction,
      { label:'Edit', icon:'fa-pen', onClick:()=>window._editInventory(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('inventory', id) }
    ]);
  } else if(type === 'exchange_stock'){
    const s = exchangeData.find(x=>x.id===id);
    const cur = s?.status || 'In Stock';
    const statusAction = cur === 'Sold'
      ? [{ label:'Mark In Stock', icon:'fa-rotate-left', onClick:()=>window._setExchangeStatus(id, 'In Stock') }]
      : [{ label:'Mark Sold', icon:'fa-tag', onClick:()=>window._setExchangeStatus(id, 'Sold') }];
    openKebabMenuFor(btn, [
      { label:'Select', icon:'fa-square-check', onClick:()=>window._selectRow('exchange_stock', id) },
      ...statusAction,
      { label:'Edit', icon:'fa-pen', onClick:()=>window._editExchange(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('exchange_stock', id) }
    ]);
  } else if(type === 'exchange_stock_showroom'){
    const s = exchangeSrData.find(x=>x.id===id);
    const cur = s?.status || 'In Stock';
    const statusAction = cur === 'Sold'
      ? [{ label:'Mark In Stock', icon:'fa-rotate-left', onClick:()=>window._setExchangeSrStatus(id, 'In Stock') }]
      : [{ label:'Mark Sold', icon:'fa-tag', onClick:()=>window._setExchangeSrStatus(id, 'Sold') }];
    openKebabMenuFor(btn, [
      { label:'Select', icon:'fa-square-check', onClick:()=>window._selectRow('exchange_stock_showroom', id) },
      ...statusAction,
      { label:'Edit', icon:'fa-pen', onClick:()=>window._editExchangeSr(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('exchange_stock_showroom', id) }
    ]);
  } else if(type === 'payment_ledger'){
    openKebabMenuFor(btn, [
      { label:'Edit', icon:'fa-pen', onClick:()=>window._editPaymentLedger(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('payment_ledger', id) }
    ]);
  } else if(type === 'recondition_stock'){
    const s = reconStockData.find(x=>x.id===id);
    const cur = s?.status || 'In Stock';
    const statusAction = cur === 'Sold'
      ? [{ label:'Mark In Stock', icon:'fa-rotate-left', onClick:()=>window._setReconStockStatus(id, 'In Stock') }]
      : [{ label:'Mark Sold', icon:'fa-tag', onClick:()=>window._setReconStockStatus(id, 'Sold') }];
    openKebabMenuFor(btn, [
      { label:'Select', icon:'fa-square-check', onClick:()=>window._selectRow('recondition_stock', id) },
      ...statusAction,
      { label:'Edit', icon:'fa-pen', onClick:()=>window._editReconStock(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('recondition_stock', id) }
    ]);
  } else if(type === 'finance_schemes'){
    openKebabMenuFor(btn, [
      { label:'Edit', icon:'fa-pen', onClick:()=>window._editFinance(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('finance_schemes', id) }
    ]);
  } else if(type === 'accessories'){
    openKebabMenuFor(btn, [
      { label:'Edit', icon:'fa-pen', onClick:()=>window._editAccessory(id) },
      { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>window._deleteEntry('accessories', id) }
    ]);
  }
};
