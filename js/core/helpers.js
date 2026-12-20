/* ==========================================================================
   js/core/helpers.js
   Generic helpers: escapeHtml, friendlyError, highlightMatch, colourHex, setBtnState...
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Duplicate detection (chassis / engine no. must be unique per unit) ─── */
// The page shell is fixed (sidebar/topbar don't move) — actual scrolling
// happens inside .main-scroll, not on window/body. Edit buttons need to
// scroll THAT to bring the form into view, not the (now-static) window.
function scrollFormIntoView(){
  document.querySelector('.main-scroll')?.scrollTo({top:0,behavior:'smooth'});
}

// Every field a person can type (customer name, model, chassis, colour,
// etc.) gets rendered straight into innerHTML all over this app. Without
// escaping, a customer name like `<img src=x onerror=...>` would execute as
// real HTML/JS the moment that record is displayed anywhere — Inventory,
// Trash, Activity Log, printed reports, all of it. This neutralizes that,
// safe to use in both text content and quoted attribute values.
function escapeHtml(v){
  return (v==null ? '' : String(v)).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  }[c]));
}

// Small round avatar + name for "Added by" / "By" columns. Looks the person up
// by email or name in the team profiles (loaded once, lazily); falls back to a
// coloured initial so it always renders something sensible.
let __avDir = null, __avLoading = false;
function userAvatarHtml(who){
  const raw = String(who == null ? '' : who).trim();
  if(!raw) return '<span class="text-slate-300">—</span>';
  if(!__avDir && !__avLoading && typeof getDocs === 'function' && typeof auth !== 'undefined' && auth.currentUser){
    __avLoading = true;
    getDocs(collection(db,'profiles')).then(snap=>{
      __avDir = snap.docs.map(d=>d.data());
      try{ if(typeof renderChalanTable==='function') renderChalanTable(); }catch(e){}
      try{ if(typeof renderActivityLog==='function' && document.getElementById('secHistory')?.classList.contains('active')) renderActivityLog(); }catch(e){}
    }).catch(()=>{ __avDir = []; });
  }
  const key = raw.toLowerCase();
  const m = (__avDir || []).find(p => (p.email||'').toLowerCase() === key || (p.name||'').toLowerCase() === key);
  const name = (m && m.name) || (raw.includes('@') ? raw.split('@')[0] : raw);
  const palette = ['#0FA4AF','#7C5CFC','#F25F78','#E8A33D','#2F9E6E','#3B82F6'];
  let h = 0; for(const ch of key) h = (h*31 + ch.charCodeAt(0)) >>> 0;
  const bg = (m && m.avatarColor) || palette[h % palette.length];
  const inner = (m && m.photoBase64) ? `<img src="${escapeHtml(m.photoBase64)}" alt="">` : escapeHtml(name.charAt(0).toUpperCase());
  return `<span class="ds-av"><i style="background:${escapeHtml(bg)}">${inner}</i><span>${escapeHtml(name)}</span></span>`;
}

// For a value embedded like onclick="doThing('VALUE')" — a JS string
// literal sitting inside an HTML attribute. The browser decodes the HTML
// attribute FIRST, then hands the JS engine the decoded text to parse as
// code, so escaping has to run in that same order (JS-string-escape, then
// HTML-attribute-escape) or one of the two layers leaks straight through.
function escapeJsAttr(v){
  const jsEscaped = (v==null?'':String(v)).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/\n/g,'\\n');
  return escapeHtml(jsEscaped);
}

// Raw Firebase/Firestore error text (e.message) can hint at collection
// names, security-rule internals, or just confirm "this app runs on
// Firebase" to anyone poking around — none of that should reach the
// screen. This maps known error codes to plain, generic wording and falls
// back to one safe catch-all for anything unrecognized.
// @page can't be scoped to a section — it's a whole-print-job setting, not
// a per-element one — so Sheet Tool (landscape) and Finance Tool (portrait)
// share this one dynamic <style> tag, updated right before each print call.
function setPrintPageOrientation(orientation){
  const el = document.getElementById('dynamicPageSize');
  if(el) el.textContent = `@page{ size:A4 ${orientation}; margin:0; }`;
}

function friendlyError(e){
  const code = (e && e.code) || '';
  if(code === 'duplicate-chassis' || code === 'offline') return e.message;
  const map = {
    'auth/wrong-password': 'That password is incorrect.',
    'auth/user-not-found': 'No account found with that email.',
    'auth/email-already-in-use': 'That email is already registered.',
    'auth/invalid-email': 'That email address looks invalid.',
    'auth/weak-password': 'Please choose a stronger password (at least 6 characters).',
    'auth/too-many-requests': 'Too many attempts — please wait a moment and try again.',
    'auth/network-request-failed': 'Network issue — check your connection and try again.',
    'auth/requires-recent-login': 'Please sign out and back in, then try that again.',
    'permission-denied': "You don't have permission to do that.",
    'not-found': 'That record could not be found.',
    'unavailable': 'Connection issue — please try again.',
    'unauthenticated': 'Your session expired — please sign in again.',
    // Storage errors are shown with the actual cause rather than
    // genericized — this app is admin-only, and these two specifically
    // mean the Firebase project needs a one-time setup step (enabling
    // Storage, or adding a security rule) that only the Master ID can
    // actually go fix in the Firebase Console.
    'storage/unauthorized': "Storage security rules are blocking this — the Firebase Console needs a rule allowing signed-in users to write to Storage.",
    'storage/unauthenticated': 'Your session expired — please sign in again.',
    'storage/unknown': "Firebase Storage may not be set up for this project yet — check the Firebase Console (Build → Storage → Get Started).",
    'storage/object-not-found': 'That file could not be found in storage.',
    'storage/quota-exceeded': "Firebase's storage quota has been used up — check the Firebase Console.",
    'storage/retry-limit-exceeded': 'Upload timed out — check your connection and try again.',
    'storage/canceled': 'Upload was canceled.'
  };
  for(const key in map){ if(code.includes(key)) return map[key]; }
  return 'Something went wrong — please try again.';
}

function escapeRegExp(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function highlightMatch(text, q){
  // Escape FIRST, then highlight — otherwise this was returning raw,
  // unescaped user text (chassis/model/etc.) with only the matched portion
  // wrapped in <mark>, which is exactly the same XSS hole as everywhere else.
  text = escapeHtml((text ?? '').toString());
  if(!q || !q.trim()) return text || '—';
  const re = new RegExp('('+escapeRegExp(escapeHtml(q.trim()))+')', 'ig');
  return (text || '—').replace(re, '<mark class="bg-amber-200 text-slate-900 rounded-sm px-0.5">$1</mark>');
}

function colourHex(col='') {
  const map={red:'#ef4444',blue:'#3b82f6',black:'#374151',white:'#e2e8f0',orange:'#f97316',green:'#22c55e',yellow:'#eab308',silver:'#94a3b8',grey:'#64748b',gray:'#64748b',maroon:'#be123c',brown:'#92400e',purple:'#7c3aed',pink:'#ec4899'};
  const k = col.toLowerCase().split(/\s+/).find(w=>map[w]);
  return k ? map[k] : '#6366f1';
}

function setBtnState(loading) {
  const btn = document.getElementById('loginBtn');
  const txt = document.getElementById('loginBtnText');
  const sp = document.getElementById('loginSpin');
  btn.disabled = loading;
  txt.style.display = loading ? 'none' : 'flex';
  sp.style.display = loading ? 'block' : 'none';
}
