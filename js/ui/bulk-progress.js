/* ==========================================================================
   js/ui/bulk-progress.js
   Bulk-operation lock + progress bar
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// ---- Bulk operation progress + lock -----------------------------------
// The lock is what actually fixes the duplicate-Trash bug: a bulk delete
// used to have no way to tell if it was already running, so clicking the
// button again mid-operation (easy to do with zero visual feedback) ran
// the same delete a second time, moving the same units to Trash twice.
// The progress banner is what makes it obvious something IS happening, so
// there's no reason to feel like re-clicking is needed in the first place.
const _bulkOpsRunning = new Set();

function isBulkOpRunning(key){ return _bulkOpsRunning.has(key); }

function startBulkOp(key){ _bulkOpsRunning.add(key); }

function endBulkOp(key){ _bulkOpsRunning.delete(key); }

function showBulkProgress(label, current, total){
  const banner = document.getElementById('bulkProgressBanner');
  if(!banner) return;
  const pct = total>0 ? Math.round((current/total)*100) : 0;
  banner.classList.remove('hidden');
  const lbl = document.getElementById('bulkProgressLabel');
  const pctEl = document.getElementById('bulkProgressPct');
  const bar = document.getElementById('bulkProgressBar');
  if(lbl) lbl.textContent = `${label} ${current} of ${total}…`;
  if(pctEl) pctEl.textContent = pct+'%';
  if(bar) bar.style.width = pct+'%';
}

function hideBulkProgress(){
  const banner = document.getElementById('bulkProgressBanner');
  if(banner) banner.classList.add('hidden');
}
