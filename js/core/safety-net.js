/* ==========================================================================
   js/core/safety-net.js — the "things go wrong quietly" toolkit
   1. Error log     : uncaught errors / failed promises -> Firestore `client_errors` (Master reads them)
   2. Edit stamps   : every write to a unit (inventory / hh_inventory) records updatedBy + updatedAt
   3. Backup nudge  : Master sees a banner when the last Excel backup is 7+ days old (or never)
   Classic script. Loaded before the other app scripts so it also catches load-time errors.
   ========================================================================== */
'use strict';

/* ───────── helpers ───────── */
function timeAgo(v){
  const d = v && v.toDate ? v.toDate() : (v ? new Date(v) : null);
  if(!d || isNaN(d.getTime())) return '';
  const s = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if(s < 60) return 'just now';
  if(s < 3600) return Math.floor(s / 60) + ' min ago';
  if(s < 86400) return Math.floor(s / 3600) + ' h ago';
  const days = Math.floor(s / 86400);
  return days === 1 ? 'yesterday' : days + ' days ago';
}
function appVersionTag(){
  const src = Array.from(document.scripts).map(s => s.src || '').find(x => /\?v=/.test(x)) || '';
  return (src.match(/\?v=([0-9a-z]+)/) || [])[1] || '';
}
const _snIsOwner = () => typeof currentUserRole !== 'undefined' && currentUserRole === 'owner';
const _snDb = () => (typeof db !== 'undefined' ? db : null);

/* ───────── 1) ERROR LOG ───────── */
(function(){
  const MAX_PER_SESSION = 20, QUEUE_MAX = 10;
  const IGNORE = /ResizeObserver loop|^Script error\.?$|net::ERR|Load failed$|The operation was aborted|AbortError/i;
  const seen = new Set(), queue = []; let sent = 0, busy = false;

  function record(kind, message, source, line, col, stack){
    message = String(message || '').slice(0, 400);
    if(!message || IGNORE.test(message)) return;
    if(/^(chrome|moz|safari|edge)-extension:/.test(source || '')) return;
    const key = message + '|' + (source || '') + '|' + (line || 0);
    if(seen.has(key)) return;
    seen.add(key);
    if(queue.length >= QUEUE_MAX) queue.shift();
    queue.push({
      kind, message,
      source: String(source || '').replace(location.origin, '').slice(0, 160),
      line: line | 0, col: col | 0,
      stack: String(stack || '').replace(new RegExp(location.origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '').slice(0, 800),
      page: (document.querySelector('.sec-panel.active')?.id || '').slice(0, 40),
      version: appVersionTag()
    });
    flush();
  }
  async function flush(){
    if(busy) return;
    if(typeof auth === 'undefined' || !auth.currentUser || typeof addDoc !== 'function' || !_snDb()) return;
    busy = true;
    try{
      while(queue.length && sent < MAX_PER_SESSION){
        const e = queue.shift(); sent++;
        try{
          await addDoc(collection(db, 'client_errors'), {
            ...e, uid: auth.currentUser.uid, email: (auth.currentUser.email || '').slice(0, 120),
            user: String((typeof currentUserName !== 'undefined' && currentUserName) || '').slice(0, 80),
            ua: navigator.userAgent.slice(0, 160), at: new Date()
          });
        }catch(_){ /* logging must never raise errors itself */ }
      }
    }finally{ busy = false; }
  }
  window.addEventListener('error', ev => record('error', ev.message, ev.filename, ev.lineno, ev.colno, ev.error && ev.error.stack));
  window.addEventListener('unhandledrejection', ev => {
    const r = ev.reason;
    record('promise', (r && r.message) || String(r), '', 0, 0, r && r.stack);
  });
  setInterval(() => { if(!document.hidden && queue.length) flush(); }, 5000);
  window.__logClientError = (msg, extra) => record('manual', msg, '', 0, 0, extra);   // for deliberate use / tests
})();

/* Master: Activity Log → "App errors" */
window.openClientErrors = async function(){
  if(!_snIsOwner()) return;
  const esc = typeof escapeHtml === 'function' ? escapeHtml : String;
  let rows = [];
  try{
    const snap = await getDocs(query(collection(db, 'client_errors'), orderBy('at', 'desc'), limit(50)));
    rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    // housekeeping: anything older than 30 days is dropped
    const cutoff = Date.now() - 30 * 86400000;
    rows.filter(r => (r.at?.toDate ? r.at.toDate() : new Date(r.at)).getTime() < cutoff).forEach(r => deleteDoc(doc(db, 'client_errors', r.id)).catch(() => {}));
    rows = rows.filter(r => (r.at?.toDate ? r.at.toDate() : new Date(r.at)).getTime() >= cutoff);
  }catch(e){ toast('Could not load errors: ' + friendlyError(e), 'err'); return; }
  const body = rows.length ? rows.map(r => `<div class="ce-row">
      <div class="ce-top"><b>${esc(r.message)}</b></div>
      <div class="ce-meta">${esc(timeAgo(r.at))} · ${esc(r.user || r.email || 'unknown')} · ${esc(r.page || '—')} · build ${esc(r.version || '—')}</div>
      <div class="ce-meta">${esc(r.source || '')}${r.line ? ':' + esc(r.line) : ''}</div>
    </div>`).join('') : '<div class="my-sub">No errors recorded in the last 30 days. 🎉</div>';
  myModal({
    title: 'App errors (' + rows.length + ')', bodyHTML: '<div class="ce-list">' + body + '</div>',
    okText: rows.length ? 'Clear all' : 'OK', cancelText: 'Close', wide: true,
    onOk: async () => {
      if(!rows.length) return;
      for(let i = 0; i < rows.length; i += 400){
        const b = writeBatch(db); rows.slice(i, i + 400).forEach(r => b.delete(doc(db, 'client_errors', r.id))); await b.commit();
      }
      toast('Error log cleared.'); refreshErrCount();
    }
  });
};
async function refreshErrCount(){
  if(!_snIsOwner() || !_snDb() || typeof getCountFromServer !== 'function') return;
  try{
    const c = (await getCountFromServer(collection(db, 'client_errors'))).data().count;
    const badge = document.getElementById('errLogCount'); if(!badge) return;
    badge.textContent = c > 99 ? '99+' : c; badge.style.display = c ? '' : 'none';
  }catch(_){}
}
function ensureErrorButton(){
  const sec = document.getElementById('secHistory');
  if(!sec || document.getElementById('errLogBtn')) return;
  if(!_snIsOwner()){ return; }
  const row = sec.firstElementChild; if(!row) return;
  const b = document.createElement('button');
  b.id = 'errLogBtn'; b.type = 'button'; b.className = 'ce-btn';
  b.innerHTML = '<i class="fas fa-bug"></i> App errors <span id="errLogCount" class="ce-count" style="display:none">0</span>';
  b.addEventListener('click', () => window.openClientErrors());
  row.appendChild(b);
  refreshErrCount();
}

/* ───────── 2) EDIT STAMPS (updatedBy / updatedAt on units) ───────── */
function unitStamp(isNew){
  const by = String((typeof currentUserName !== 'undefined' && currentUserName) || (typeof auth !== 'undefined' && auth.currentUser?.email) || '').slice(0, 80);
  const s = { updatedBy: by, updatedAt: new Date() };
  if(isNew) s.createdBy = by;
  return s;
}
function lastEditLabel(unit){
  if(!unit || !unit.updatedBy || !unit.updatedAt) return '';
  return 'Last edit: ' + unit.updatedBy + ' · ' + timeAgo(unit.updatedAt);
}
(function(){
  const isUnitPath = p => typeof p === 'string' && /^(inventory|hh_inventory)(\/[^/]+)?$/.test(p);
  const plain = d => d && typeof d === 'object' && !Array.isArray(d);
  // Renumbering (S.N shifts after a delete / Fix Numbering) writes { sn } only — that is not somebody editing the unit.
  const onlySn = d => Object.keys(d).every(k => k === 'sn');
  const stamped = (path, data, isNew) => (!window.__noStamp && isUnitPath(path) && plain(data) && !('updatedAt' in data) && !onlySn(data)) ? { ...data, ...unitStamp(isNew) } : data;
  function patch(){
    if(!window.updateDoc || !window.setDoc || !window.addDoc || !window.writeBatch) return false;
    if(window.updateDoc.__stamped) return true;
    const _update = window.updateDoc, _set = window.setDoc, _add = window.addDoc, _batch = window.writeBatch;
    window.updateDoc = Object.assign(function(ref, data, ...rest){ return _update.call(this, ref, rest.length ? data : stamped(ref && ref.path, data, false), ...rest); }, { __stamped: true });
    window.setDoc = function(ref, data, ...rest){ return _set.call(this, ref, stamped(ref && ref.path, data, false), ...rest); };
    window.addDoc = function(ref, data, ...rest){ return _add.call(this, ref, stamped(ref && ref.path, data, true), ...rest); };
    window.writeBatch = function(...a){
      const b = _batch.apply(this, a), u = b.update.bind(b), s = b.set.bind(b);
      b.update = (ref, data, ...r) => u(ref, r.length ? data : stamped(ref && ref.path, data, false), ...r);
      b.set = (ref, data, ...r) => s(ref, stamped(ref && ref.path, data, false), ...r);
      return b;
    };
    return true;
  }
  if(!patch()){ const iv = setInterval(() => { if(patch()) clearInterval(iv); }, 100); setTimeout(() => clearInterval(iv), 30000); }
})();

/* ───────── 3) BACKUP REMINDER ───────── */
const BK = { info: null, loaded: false, loading: false };
const BACKUP_WARN_DAYS = 7;
function backupDaysAgo(){
  const t = BK.info && BK.info.lastBackupAt; const d = t && t.toDate ? t.toDate() : (t ? new Date(t) : null);
  return d && !isNaN(d.getTime()) ? Math.floor((Date.now() - d.getTime()) / 86400000) : null;
}
async function loadBackupInfo(){
  if(BK.loading || !_snDb()) return; BK.loading = true;
  try{ const s = await getDoc(doc(db, 'settings', 'backup')); BK.info = s.exists() ? s.data() : {}; }
  catch(e){ BK.info = {}; }
  BK.loaded = true; BK.loading = false; renderBackupReminder();
}
window.recordBackupDone = async function(){
  BK.info = { lastBackupAt: new Date(), by: (typeof currentUserName !== 'undefined' && currentUserName) || '' }; BK.loaded = true;
  renderBackupReminder();
  try{ if(_snIsOwner()) await setDoc(doc(db, 'settings', 'backup'), BK.info, { merge: true }); }catch(e){ console.warn('backup date not saved', e); }
};
function backupLabel(){
  const d = backupDaysAgo();
  if(d === null) return 'No backup on record yet';
  return 'Last backup: ' + (d === 0 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago') + (BK.info.by ? ' · ' + BK.info.by : '');
}
function renderBackupReminder(){
  // small status line in the Storage page's backup card
  const info = document.getElementById('lastBackupInfo');
  if(BK.loaded && _snIsOwner()){
    if(!info){
      const lab = Array.from(document.querySelectorAll('#secStorage .text-xs.font-bold')).find(e => /Full Data Backup/i.test(e.textContent));
      if(lab){ const n = document.createElement('div'); n.id = 'lastBackupInfo'; n.className = 'text-[11px] text-slate-500 mt-0.5'; lab.insertAdjacentElement('afterend', n); }
    }
    const el = document.getElementById('lastBackupInfo'); if(el) el.textContent = backupLabel();
  }
  const dash = document.getElementById('secDashboard'); let b = document.getElementById('backupReminder');
  const d = backupDaysAgo();
  const need = BK.loaded && _snIsOwner() && (d === null || d >= BACKUP_WARN_DAYS);
  if(!need){ if(b) b.remove(); return; }
  if(!dash) return;
  if(!b){
    b = document.createElement('div'); b.id = 'backupReminder'; b.className = 'my-banner';
    b.innerHTML = '<i class="fas fa-shield-halved"></i><span></span><button type="button" onclick="downloadFullBackup()">Back up now</button>';
    dash.insertBefore(b, dash.firstChild);
  }
  b.classList.toggle('is-red', d === null || d >= 14);
  b.querySelector('span').textContent = (d === null ? 'No backup has been downloaded yet.' : 'Last backup was ' + d + ' days ago.') + ' Download one — Firestore has no automatic undo.';
}
setInterval(() => {
  if(document.hidden) return;
  if(_snIsOwner() && !BK.loaded && !BK.loading) loadBackupInfo();
  renderBackupReminder(); ensureErrorButton();
}, 4000);
setInterval(() => { if(!document.hidden) refreshErrCount(); }, 300000);
