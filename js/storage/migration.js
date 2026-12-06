/* ==========================================================================
   js/storage/migration.js
   Migrate inline Firestore files to Firebase Storage
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// A snapshot backup, separate from Firebase — every section gets its own
// sheet in one workbook, using the same field names staff already see in
// each section's own Export button, so a backup is just as readable as
// what they're used to.
/* ═══════════════════════════════════════════════════════════════════════
   MIGRATION — moves files that are still stored inline in Firestore over
   to Firebase Storage, one at a time. Deliberately cautious: each file is
   uploaded and its Firestore record repointed BEFORE the inline copy is
   cleared, so a failure at any step leaves that record still working off
   its original data. Safe to stop and re-run — already-migrated records
   are skipped.
   ═══════════════════════════════════════════════════════════════════════ */
// Migration is deliberately a manual, consented action — moving someone's
// files shouldn't start on its own. But leaving it entirely to memory just
// means the app stays slow forever, so a Master ID gets one reminder per
// session pointing at the button, rather than silence.
let storageMigrationPrompted = false;

function maybePromptStorageMigration(){
  if(storageMigrationPrompted) return;
  if(currentUserRole !== 'owner') return;
  const pending = documents.filter(d=>d.fileData && !d.storageUrl);
  if(!pending.length) return;
  storageMigrationPrompted = true;
  const bytes = pending.reduce((s,d)=>s+(d.sizeBytes||0),0);
  // Delayed so it lands after the app has settled, not on top of the
  // login/dashboard render.
  setTimeout(()=>{
    toast(`${pending.length} file(s) are slowing this app down (~${formatBytes(bytes)} loaded every time). Open Storage → "Move Files to Storage" to fix it — takes under a minute.`, 'warn');
  }, 2500);
}

function pendingMigrationDocs(){
  return documents.filter(d=>d.fileData && !d.storageUrl);
}

function refreshMigrationCard(){
  const card = document.getElementById('migrateStorageCard');
  if(!card) return;
  const pending = pendingMigrationDocs();
  const isMaster = currentUserRole === 'owner';
  card.classList.toggle('hidden', !isMaster || pending.length === 0);
  const status = document.getElementById('migrateStorageStatus');
  if(status){
    const bytes = pending.reduce((s,d)=>s+(d.sizeBytes||0),0);
    status.textContent = `${pending.length} file(s) still inline — about ${formatBytes(bytes)} downloaded on every single app open.`;
  }
}

window.migrateDocsToStorage = async ()=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can run this.','err'); return; }
  const pending = pendingMigrationDocs();
  if(!pending.length){ toast('Nothing left to move — all files are already in Storage.'); return; }

  const ok = await showConfirm({
    title: `Move ${pending.length} file(s) to Storage?`,
    message: `Each file is copied to Firebase Storage first, and only then unlinked from the database. Nothing is deleted until its copy is confirmed, so your files stay safe even if this is interrupted.<br><br>You can keep using the app afterwards exactly as before — it will just open much faster.`,
    okText: 'Start',
    okColorClass:'text-amber-600 hover:bg-amber-50',
    iconClass:'fa-rocket', iconColor:'#723627', iconBg:'#F3E3DE'
  });
  if(!ok) return;

  const btn = document.getElementById('migrateStorageBtn');
  const btnText = document.getElementById('migrateStorageBtnText');
  const log = document.getElementById('migrateStorageLog');
  if(btn) btn.disabled = true;
  if(log){ log.classList.remove('hidden'); log.innerHTML = ''; }
  const addLog = (msg, bad)=>{
    if(!log) return;
    log.insertAdjacentHTML('beforeend', `<div class="${bad?'text-red-500':'text-slate-500'}">${escapeHtml(msg)}</div>`);
    log.scrollTop = log.scrollHeight;
  };

  let done = 0, failed = 0;
  for(let i=0;i<pending.length;i++){
    const d = pending[i];
    if(btnText) btnText.textContent = `Moving ${i+1} of ${pending.length}…`;
    try{
      const { url, path } = await uploadFileToStorage(d.fileData, d.fileName || d.name || 'file', String(d.fileExt||'').toLowerCase());
      // Repoint first, clear the inline copy second — never the other way
      // round, so an interruption can't strand a record with no file.
      await updateDoc(doc(db,'documents',d.id), {
        storageUrl: url, storagePath: path,
        sizeBytes: dataUrlByteSize(d.fileData),
        fileData: null
      });
      done++;
      addLog(`✓ ${d.name || d.fileName || d.id}`);
    }catch(e){
      failed++;
      addLog(`✗ ${d.name || d.id} — ${friendlyError(e)}`, true);
    }
  }

  if(btn) btn.disabled = false;
  if(btnText) btnText.textContent = 'Move Files to Storage';
  logActivity('Files Moved to Storage', 'documents', { model: `${done} moved${failed?`, ${failed} failed`:''}` });
  toast(`${done} file(s) moved to Storage${failed?`, ${failed} failed — try again for those`:''}.`, failed ? 'err' : 'ok');
  refreshMigrationCard();
};
