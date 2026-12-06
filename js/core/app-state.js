/* ==========================================================================
   js/core/app-state.js
   Shared app-wide state vars (edit ids, cached data, unsub handles, page sizes)
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

let currentEditId = null;

// Which accessories (from the model's category) are toggled ON for the bike
// currently being added/edited — keyed by accessory name, e.g. {'Seat Cover':true}.
let currentEditInvId = null;

let currentEditFinId = null;

let currentEditAccId = null;

let allMasterBikes = [];

let invData = [];

let invUnsub = null;

// Unsubscribe handles for the remaining collection listeners, so
// teardownAllListenersAndData() below can stop every one of them on
// sign-out rather than leaving them streaming into a dead session.
let bikesUnsub = null;

let finCatsUnsub = null;

let finSchemesUnsub = null;

let accessoriesUnsub = null;

let documentsUnsub = null;

let invSearchTerm = '';

let financeSchemes = [];

let financeCategories = []; // dynamic list, e.g. Bike (60mo max), Scooter (36mo max), 3 Wheeler...

let stockAreas = [];

let areaStockMap = {};

let accessories = [];

/* ─── Pagination (bounded reads for the fast-growing inventory collection) ─── */
const INV_PAGE_SIZE = 30;

let invPageLimit = INV_PAGE_SIZE;

let invHasMore = false;

// HH Inventory previously had NO limit at all — it pulled the entire
// collection on every session regardless of size. Same paginated pattern
// as Inventory now applies here too.
const HH_PAGE_SIZE = 30;

let hhPageLimit = HH_PAGE_SIZE;

let hhHasMore = false;
