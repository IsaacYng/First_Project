/* ==========================================================================
   js/inventory/inventory-live.js
   loadLiveStock + infinite-scroll load-more
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

function loadLiveStock(){
  if(invUnsub) invUnsub(); // drop the previous listener before opening a wider one
  const tbody = document.getElementById('stockTableBody');
  // Load the FULL inventory (no page limit) — search must cover every unit,
  // not just a loaded page. Fine for a dealership's scale; if it ever grows
  // into the thousands, reintroduce paging with a search-all fallback.
  const q = query(collection(db,"inventory"), orderBy('sn','asc'));
  invUnsub = onSnapshot(q, snap=>{
    invData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markDashReady('inv');
    markPageReady('pg_inv');
    invHasMore = false; // full list loaded — no "Load more" needed
    const liveIds = new Set(invData.map(s=>s.id));
    selectedInvIds.forEach(id=>{ if(!liveIds.has(id)) selectedInvIds.delete(id); });
    renderInvTable(getFilteredInv());
    updateInvStats();
    renderInvLoadMore();
    if(document.getElementById('secStock')?.classList.contains('active')) renderAreaStockTable();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
    if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
    if(document.getElementById('secCustomers')?.classList.contains('active')) renderCustomersPage();
  }, err=>{
    console.error('inventory listener failed', err);
    tbody.innerHTML = `<tr><td colspan="9"><div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load inventory — check your connection.</p>
      <button onclick="loadLiveStock()" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div></td></tr>`;
    toast('Inventory sync failed: '+err.message,'err');
  });
}

// Shared scroll-triggered auto-loader — watches a sentinel element and
// fires the callback once it scrolls near the viewport, instead of making
// the person hunt for and tap a "Load More" button every time. The button
// stays too, as a fallback for browsers without IntersectionObserver.
function observeLoadMoreSentinel(el, onTrigger){
  if(!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries)=>{
    if(entries[0].isIntersecting){ io.disconnect(); onTrigger(); }
  }, { rootMargin: '400px' }); // fires a bit before it's actually on-screen, so scrolling feels seamless
  io.observe(el);
}

function renderInvLoadMore(){
  let bar = document.getElementById('invLoadMoreBar');
  const table = document.getElementById('stockTableBody')?.closest('.overflow-x-auto');
  if(!table) return;
  if(!invHasMore){ bar?.remove(); return; }
  if(!bar){
    bar = document.createElement('div');
    bar.id = 'invLoadMoreBar';
    bar.className = 'px-5 py-3 border-t border-slate-100 text-center';
    bar.innerHTML = `<button id="invLoadMoreBtn" class="cta-secondary !py-2 !px-4 !text-xs">Load ${INV_PAGE_SIZE} more units</button>`;
    table.after(bar);
    const trigger = ()=>{ invPageLimit += INV_PAGE_SIZE; loadLiveStock(); };
    bar.querySelector('button').addEventListener('click', trigger);
    observeLoadMoreSentinel(bar, trigger);
  }
}

function renderHHInvLoadMore(){
  let bar = document.getElementById('hhInvLoadMoreBar');
  const table = document.getElementById('hhInvTableBody')?.closest('.overflow-x-auto');
  if(!table) return;
  if(!hhHasMore){ bar?.remove(); return; }
  if(!bar){
    bar = document.createElement('div');
    bar.id = 'hhInvLoadMoreBar';
    bar.className = 'px-5 py-3 border-t border-slate-100 text-center';
    bar.innerHTML = `<button id="hhInvLoadMoreBtn" class="cta-secondary !py-2 !px-4 !text-xs">Load ${HH_PAGE_SIZE} more units</button>`;
    table.after(bar);
    const trigger = ()=>{ hhPageLimit += HH_PAGE_SIZE; loadHHInventory(); };
    bar.querySelector('button').addEventListener('click', trigger);
    observeLoadMoreSentinel(bar, trigger);
  }
}
