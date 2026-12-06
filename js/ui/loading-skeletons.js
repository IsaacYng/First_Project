/* ==========================================================================
   js/ui/loading-skeletons.js
   Page-ready tracking, table/card skeleton loaders
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// Tracks whether each collection the dashboard needs has arrived at least
// once. Until all have, the dashboard shows a loading skeleton instead of
// flashing "0" for stats that simply haven't loaded yet.
// ---- Generic loading-readiness + skeleton system -------------------------
// The same bug shape kept showing up across the app: every Firestore-backed
// list starts from an empty local array, and switchSec renders its page
// immediately on navigation — before that collection's very first snapshot
// has actually arrived. Without this, opening a page (especially on a slow
// connection) shows a false "nothing here yet" for a moment even when the
// collection is full. Dashboard and Documents each got a bespoke fix for
// this earlier; every other page can now share this instead of repeating
// the same three pieces (ready-flag, skeleton, safety-timeout) from scratch.
const _pageReady = {};

const _pageReadyTimers = {};

function markPageReady(key, rerender){
  _pageReady[key] = true;
  if(_pageReadyTimers[key]){ clearTimeout(_pageReadyTimers[key]); delete _pageReadyTimers[key]; }
  if(typeof rerender === 'function') rerender();
}

function isPageReady(key){ return !!_pageReady[key]; }

// Safety net: if a listener never fires (dropped connection, permissions
// hiccup), force the page past its skeleton after 8s rather than leaving
// it stuck forever with no way out short of a hard refresh.
function ensurePageReadyTimeout(key, forceRerender){
  if(_pageReadyTimers[key]) return;
  _pageReadyTimers[key] = setTimeout(()=>{
    delete _pageReadyTimers[key];
    if(_pageReady[key]) return;
    _pageReady[key] = true;
    if(typeof forceRerender === 'function') forceRerender();
  }, 8000);
}

// Renders placeholder rows into a <tbody> — sized to roughly match the
// real table (same column count) so the swap-in doesn't jump around.
function renderTableSkeleton(tbodyId, cols, rows){
  const el = document.getElementById(tbodyId);
  if(!el) return;
  const widths = [92,65,80,55,70,60,85,50,75,62];
  el.innerHTML = Array(rows||5).fill(0).map(()=>
    '<tr>'+Array(cols).fill(0).map((_,i)=>'<td class="px-4 py-3"><div class="skel skel-line" style="width:'+(widths[i%widths.length])+'%"></div></td>').join('')+'</tr>'
  ).join('');
}

// Renders placeholder cards into a grid/flex container (non-table pages
// like Model Aliases, Events, Accessories).
function renderCardSkeleton(containerId, count){
  const el = document.getElementById(containerId);
  if(!el) return;
  el.innerHTML = Array(count||4).fill(
    '<div style="border:1px solid var(--border-soft);border-radius:14px;padding:16px;">'+
      '<div class="skel skel-line" style="width:70%;margin-bottom:8px"></div>'+
      '<div class="skel skel-line" style="width:45%"></div>'+
    '</div>'
  ).join('');
}
