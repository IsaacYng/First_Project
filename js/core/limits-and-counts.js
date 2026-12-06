/* ==========================================================================
   js/core/limits-and-counts.js
   System limits (MAX_*), recommended limits, cached unit counts
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Inventory ─── */
// Combined cap across Inventory + HH Inventory — keeps the two Firestore
// collections from growing unbounded and running into storage/performance
// trouble. Only blocks ADDING a brand-new unit; editing an existing one
// never changes the total count, so it's never blocked by this.
//
// IMPORTANT: invData is loaded PAGINATED (200 at a time, "Load More" button),
// so invData.length alone can badly undercount the real total once Inventory
// grows past one page — that would let the cap silently stop working right
// when it matters most. This asks Firestore directly for the true document
// counts instead of trusting whatever happens to be loaded locally.
/* Record limits — deliberately generous. These aren't technical ceilings;
   they exist so a runaway import can't quietly fill the database. Every
   record here is tiny (roughly 0.1-1.2 KB), so even with all of these
   maxed out the total lands near 45 MB — under 5% of Firestore's 1 GiB
   no-cost allowance. Files no longer live in Firestore at all, which is
   what makes limits this size safe. A Master ID can change any of them
   from the gear icon in Storage. */
let MAX_TOTAL_INVENTORY_UNITS = 20000;

let MAX_EXCHANGE_STOCK = 10000; // shared cap — Mela + Showroom Exchange combined, same idea as Inventory + HH Inventory sharing MAX_TOTAL_INVENTORY_UNITS

let MAX_RECONDITION_STOCK = 10000; // Recondition Stock's own independent cap — deliberately separate from MAX_EXCHANGE_STOCK, since the two stocks are unrelated

let MAX_EVENTS = 500;

let MAX_FINANCE_CATEGORIES = 100;

let MAX_STOCK_AREAS = 100;

let MAX_BIKES = 500;

let MAX_ACCESSORIES = 500;

let MAX_FINANCE_SCHEMES = 200;

let MAX_CHALANS = 20000;

let MAX_IMPORTANT_INFO = 1000;

let MAX_MODEL_ALIASES = 1000;

// What "Use Recommended Maximums" fills the System Limits form with — kept
// beside the defaults above so the two can't drift apart.
const RECOMMENDED_LIMITS = {
  limitMaxBikes:500, limitMaxInventory:20000, limitMaxExchange:10000, limitMaxAccessories:500,
  limitMaxFinanceSchemes:200, limitMaxChalans:20000, limitMaxImportant:1000, limitMaxAliases:1000,
  limitMaxEvents:500, limitMaxFinCats:100, limitMaxAreas:100
};

let COMMISSION_1ST_PARTY = 1200;

let COMMISSION_3RD_PARTY = 200;

let cachedTotalUnitCount = null;

let cachedTotalUnitCountAt = 0;

const TOTAL_COUNT_CACHE_MS = 15000; // avoid hitting Firestore on every render/keystroke

async function getAccurateTotalInventoryCount(forceRefresh){
  const now = Date.now();
  if(!forceRefresh && cachedTotalUnitCount!==null && (now-cachedTotalUnitCountAt) < TOTAL_COUNT_CACHE_MS){
    return cachedTotalUnitCount;
  }
  try{
    const [invSnap, hhSnap] = await Promise.all([
      getCountFromServer(collection(db,'inventory')),
      getCountFromServer(collection(db,'hh_inventory'))
    ]);
    cachedTotalUnitCount = invSnap.data().count + hhSnap.data().count;
  }catch(e){
    console.error('Accurate count fetch failed — falling back to loaded-data estimate (may undercount if Inventory is paginated)', e);
    cachedTotalUnitCount = invData.length + hhInvData.length;
  }
  cachedTotalUnitCountAt = now;
  return cachedTotalUnitCount;
}

async function updateStorageUsageChip(){
  const chip = document.getElementById('storageUsageChip');
  if(!chip) return;
  const used = await getAccurateTotalInventoryCount();
  const pct = used / MAX_TOTAL_INVENTORY_UNITS;
  let cls, icon;
  if(pct >= 1){ cls = 'bg-red-50 border-red-200 text-red-600'; icon = 'fa-triangle-exclamation'; }
  else if(pct >= 0.9){ cls = 'bg-amber-50 border-amber-200 text-amber-600'; icon = 'fa-triangle-exclamation'; }
  else { cls = 'bg-slate-100 border-slate-200 text-slate-500'; icon = 'fa-database'; }
  chip.className = `items-center gap-1 border rounded-md px-2 py-0.5 text-xs font-mono flex ${cls}`;
  chip.innerHTML = `<i class="fas ${icon} text-[10px]"></i> ${used} / ${MAX_TOTAL_INVENTORY_UNITS} storage used`;
}

// Exchange Stock is tracked and capped independently of the Inventory +
// HH Inventory combined count — it's a genuinely separate collection with
// its own document budget, same reasoning as Chalans/Model Aliases having
// their own caps rather than being folded into the main inventory number.
let cachedExchangeCount = null;

let cachedExchangeCountAt = 0;

async function getAccurateExchangeCount(forceRefresh){
  const now = Date.now();
  if(!forceRefresh && cachedExchangeCount!==null && (now-cachedExchangeCountAt) < TOTAL_COUNT_CACHE_MS){
    return cachedExchangeCount;
  }
  try{
    const snap = await getCountFromServer(collection(db,'exchange_stock'));
    cachedExchangeCount = snap.data().count;
  }catch(e){
    console.error('Accurate exchange_stock count fetch failed — falling back to loaded-data estimate', e);
    cachedExchangeCount = exchangeData.length;
  }
  cachedExchangeCountAt = now;
  return cachedExchangeCount;
}

let cachedExchangeSrCount = null;

let cachedExchangeSrCountAt = 0;

async function getAccurateExchangeSrCount(forceRefresh){
  const now = Date.now();
  if(!forceRefresh && cachedExchangeSrCount!==null && (now-cachedExchangeSrCountAt) < TOTAL_COUNT_CACHE_MS){
    return cachedExchangeSrCount;
  }
  try{
    const snap = await getCountFromServer(collection(db,'exchange_stock_showroom'));
    cachedExchangeSrCount = snap.data().count;
  }catch(e){
    console.error('Accurate exchange_stock_showroom count fetch failed — falling back to loaded-data estimate', e);
    cachedExchangeSrCount = exchangeSrData.length;
  }
  cachedExchangeSrCountAt = now;
  return cachedExchangeSrCount;
}

// The actual limit-enforcement number — Mela + Showroom Exchange share one
// 2000-unit budget, not 2000 each, same idea as Inventory + HH Inventory
// sharing MAX_TOTAL_INVENTORY_UNITS. The two functions above stay around
// just for the per-collection breakdown shown in Storage.
let cachedCombinedExchangeCount = null;

let cachedCombinedExchangeCountAt = 0;

async function getAccurateCombinedExchangeCount(forceRefresh){
  const now = Date.now();
  if(!forceRefresh && cachedCombinedExchangeCount!==null && (now-cachedCombinedExchangeCountAt) < TOTAL_COUNT_CACHE_MS){
    return cachedCombinedExchangeCount;
  }
  try{
    const [meSnap, srSnap] = await Promise.all([
      getCountFromServer(collection(db,'exchange_stock')),
      getCountFromServer(collection(db,'exchange_stock_showroom'))
    ]);
    cachedCombinedExchangeCount = meSnap.data().count + srSnap.data().count;
  }catch(e){
    console.error('Accurate combined exchange count fetch failed — falling back to loaded-data estimate', e);
    cachedCombinedExchangeCount = exchangeData.length + exchangeSrData.length;
  }
  cachedCombinedExchangeCountAt = now;
  return cachedCombinedExchangeCount;
}
