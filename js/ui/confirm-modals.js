/* ==========================================================================
   js/ui/confirm-modals.js
   Confirm / danger-confirm / limit-exceeded modals + clear-all helpers
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Custom confirm modal (replaces native browser confirm) ─── */
// Both showConfirm() and showDangerousConfirm() share this ONE modal
// element. Without a guard, a fast double-tap (very easy on mobile) could
// fire the function twice before the first dialog resolved — each call
// stacking its OWN onOk/onCancel/onBackdrop listeners onto the SAME
// buttons. A single later click would then fire every stacked listener at
// once, running the action multiple times (and Cancel could look like the
// dialog "came back", since a second stacked call resets the modal's
// countdown/content). This flag makes an already-open confirm ignore any
// extra trigger until it's actually dismissed.
let confirmModalBusy = false;

function showConfirm(opts){
  // Back-compat: showConfirm("some message") still works as a plain delete-style confirm
  if(typeof opts === 'string') opts = { message: opts };
  if(confirmModalBusy) return Promise.resolve(false);
  confirmModalBusy = true;
  const {
    title = 'Delete this entry?',
    message = "This action can't be undone.",
    okText = 'Delete',
    okColorClass = 'text-red-500 hover:bg-red-50',
    iconClass = 'fa-trash-can',
    iconColor = '#ef4444',
    iconBg = '#FDEDED'
  } = opts;

  return new Promise((resolve)=>{
    const modal = document.getElementById('confirmModal');
    const titleEl = document.getElementById('confirmModalTitle');
    const msgEl = document.getElementById('confirmModalMsg');
    const okBtn = document.getElementById('confirmModalOk');
    const cancelBtn = document.getElementById('confirmModalCancel');
    const iconEl = document.getElementById('confirmModalIcon');
    const iconWrap = document.getElementById('confirmModalIconWrap');

    titleEl.textContent = title;
    msgEl.innerHTML = message;
    okBtn.textContent = okText;
    okBtn.className = 'flex-1 py-3.5 text-sm font-bold transition-colors ' + okColorClass;
    iconEl.className = 'fas ' + iconClass + ' text-base';
    iconEl.style.color = iconColor;
    iconWrap.style.background = iconBg;

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    function cleanup(result){
      confirmModalBusy = false;
      modal.classList.add('hidden');
      modal.classList.remove('flex');
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      resolve(result);
    }
    function onOk(){ cleanup(true); }
    function onCancel(){ cleanup(false); }
    function onBackdrop(e){ if(e.target===modal) cleanup(false); }
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
  });
}

// A plain toast is easy to miss and disappears in a couple seconds — when a
// hard record limit is actually hit, staff need to know it's not a bug and
// who to reach out to about raising it, so this stays on screen until
// dismissed.
function showLimitExceededModal(title, message){
  const modal = document.getElementById('limitExceededModal');
  if(!modal) return;
  document.getElementById('limitModalTitle').textContent = title;
  document.getElementById('limitModalMsg').textContent = message;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

window.showLimitExceededModal = showLimitExceededModal;

// Same modal, but for very destructive actions (clear everything) — the OK
// button stays disabled for a countdown so it can't be tapped by accident.
function showDangerousConfirm(opts){
  if(confirmModalBusy) return Promise.resolve(false);
  confirmModalBusy = true;
  const { title='Are you sure?', message='', okText='Delete All', countdownSec=5 } = opts;
  return new Promise((resolve)=>{
    const modal = document.getElementById('confirmModal');
    const titleEl = document.getElementById('confirmModalTitle');
    const msgEl = document.getElementById('confirmModalMsg');
    const okBtn = document.getElementById('confirmModalOk');
    const cancelBtn = document.getElementById('confirmModalCancel');
    const iconEl = document.getElementById('confirmModalIcon');
    const iconWrap = document.getElementById('confirmModalIconWrap');

    titleEl.textContent = title;
    msgEl.innerHTML = message;
    okBtn.className = 'flex-1 py-3.5 text-sm font-bold transition-colors text-red-500 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed';
    okBtn.disabled = true;
    iconEl.className = 'fas fa-triangle-exclamation text-base';
    iconEl.style.color = '#ef4444';
    iconWrap.style.background = '#FDEDED';

    let remaining = countdownSec;
    okBtn.textContent = `Wait ${remaining}s…`;
    const timer = setInterval(()=>{
      remaining--;
      if(remaining<=0){
        clearInterval(timer);
        okBtn.disabled = false;
        okBtn.textContent = okText;
      } else {
        okBtn.textContent = `Wait ${remaining}s…`;
      }
    }, 1000);

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    function cleanup(result){
      confirmModalBusy = false;
      clearInterval(timer);
      modal.classList.add('hidden');
      modal.classList.remove('flex');
      okBtn.disabled = false; // reset so the plain showConfirm() isn't left disabled next time
      okBtn.removeEventListener('click', onOk);
      cancelBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      resolve(result);
    }
    function onOk(){ if(!okBtn.disabled) cleanup(true); }
    function onCancel(){ cleanup(false); }
    function onBackdrop(e){ if(e.target===modal) cleanup(false); }
    okBtn.addEventListener('click', onOk);
    cancelBtn.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
  });
}

async function clearAllInCollection(colName, dataArr, label){
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can Clear All.','err'); return; }
  if(!dataArr.length){ toast('Already empty — nothing to clear.'); return; }
  const proceed = await showDangerousConfirm({
    title: `Clear ALL ${label}?`,
    message: `This will move all <b>${dataArr.length} unit${dataArr.length!==1?'s':''}</b> from ${label} to Trash (recoverable for 7 days), then remove them from the live list.<br><br>The button unlocks in 5 seconds — please make sure this is really what you want.`,
    okText: 'Delete All'
  });
  if(!proceed) return;
  try{
    // Move every unit to Trash first, in the same chunk size as the delete
    // batches, so a Clear All is fully recoverable like any other delete.
    const items = [...dataArr];
    for(const x of items) await moveToTrash(colName, x.id, x);
    const chunks = [];
    for(let i=0;i<dataArr.length;i+=400) chunks.push(dataArr.slice(i,i+400));
    for(const chunk of chunks){
      const batch = writeBatch(db);
      chunk.forEach(x=>batch.delete(doc(db,colName,x.id)));
      await batch.commit();
    }
    logActivity('Cleared All', colName, { model: `${items.length} unit(s)`, sn: '' });
    toast(`Moved all ${dataArr.length} unit(s) from ${label} to Trash.`);
  }catch(e){ toast('Clear failed: '+friendlyError(e),'err'); }
}

window.clearAllInventory = ()=>clearAllInCollection('inventory', invData, 'Live Inventory');

window.clearAllHHInventory = ()=>clearAllInCollection('hh_inventory', hhInvData, 'HH Inventory');
