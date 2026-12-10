/* ==========================================================================
   js/documents/documents-page.js
   Document vault page — upload, preview, download, filters
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ───────────────────────── Document Vault page ─────────────────────────
   Header filters (Type · People · Sort) → stat cards by file type → recent
   uploads → all files (list or grid). Everything is drawn from the same
   `documents` array; no data is changed here. */
let docPeopleFilter = 'all';
let docSortKey = 'recent';
let docView = 'list';
try{ docView = localStorage.getItem('yng_docView') === 'grid' ? 'grid' : 'list'; }catch(e){}

const DOC_SORTS = [
  { key:'recent',  label:'Recently added' },
  { key:'oldest',  label:'Oldest first' },
  { key:'name',    label:'Name A–Z' },
  { key:'name-d',  label:'Name Z–A' },
  { key:'size-d',  label:'Largest first' },
  { key:'size',    label:'Smallest first' }
];
const DOC_STAT_TYPES = [
  { key:'pdf',   label:'PDF',    icon:'fa-file-pdf' },
  { key:'photo', label:'Photos', icon:'fa-image' },
  { key:'word',  label:'Word',   icon:'fa-file-word' },
  { key:'excel', label:'Excel',  icon:'fa-file-excel' },
  { key:'audio', label:'Audio',  icon:'fa-music' }
];
const docTime = d => { const v = d.uploadedAt; return v?.toDate ? v.toDate() : new Date(v || 0); };
const docExt = d => String(d.fileExt||'').toLowerCase();
const docIcon = d => DOC_FILE_ICONS[docExt(d)] || {icon:'fa-file', color:'#64748B', label:(docExt(d)||'FILE').slice(0,3).toUpperCase()};
const docDate = d => docTime(d).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});
function docPerson(d){
  const raw = String(d.uploadedBy || '').trim();
  if(!raw) return 'Unknown';
  const base = raw.includes('@') ? raw.split('@')[0] : raw;
  return base.replace(/[._-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase()).trim() || 'Unknown';
}
const DOC_AV_COLORS = ['#0FA4AF','#D93F5C','#6C63D9','#E8890C','#08724C','#2563EB'];
const docAvColor = name => DOC_AV_COLORS[[...name].reduce((x,c)=>x+c.charCodeAt(0),0) % DOC_AV_COLORS.length];

// The list exactly as the page shows it — also what "Download All (ZIP)" uses.
function getDocsFiltered(){
  let list = documents.slice();
  if(docTypeFilter !== 'all') list = list.filter(d=>(DOC_TYPE_GROUPS[docTypeFilter]||[]).includes(docExt(d)));
  if(docPeopleFilter !== 'all') list = list.filter(d=>docPerson(d) === docPeopleFilter);
  const q = (docSearchTerm||'').trim().toLowerCase();
  if(q) list = list.filter(d=>String(d.name||'').toLowerCase().includes(q) || String(d.description||'').toLowerCase().includes(q) || String(d.fileName||'').toLowerCase().includes(q));
  const byName = (a,b)=>String(a.name||'').localeCompare(String(b.name||''), undefined, {sensitivity:'base'});
  const cmp = {
    'recent': (a,b)=>docTime(b)-docTime(a),
    'oldest': (a,b)=>docTime(a)-docTime(b),
    'name':   byName,
    'name-d': (a,b)=>byName(b,a),
    'size-d': (a,b)=>(b.sizeBytes||0)-(a.sizeBytes||0),
    'size':   (a,b)=>(a.sizeBytes||0)-(b.sizeBytes||0)
  }[docSortKey] || ((a,b)=>docTime(b)-docTime(a));
  return list.sort(cmp);
}

window.setDocTypeFilter = (type)=>{
  docTypeFilter = type;
  document.querySelectorAll('.doc-type-tab').forEach(t=>t.classList.toggle('active', t.dataset.type===type));
  renderDocumentsPage();
};
window.setDocPeople = (p)=>{ docPeopleFilter = p; renderDocumentsPage(); };
window.setDocSort = (k)=>{ docSortKey = k; renderDocumentsPage(); };
window.setDocView = (v)=>{ docView = v==='grid' ? 'grid' : 'list'; try{ localStorage.setItem('yng_docView', docView); }catch(e){} renderDocumentsPage(); };
// column headers: first click sorts one way, second click flips it
window.toggleDocSort = (a,b)=>{ docSortKey = docSortKey===a ? b : a; renderDocumentsPage(); };

/* small dropdowns (same look as the other filter dropdowns) */
let docOpenMenu = null;
document.addEventListener('click', e=>{ if(docOpenMenu && !docOpenMenu.parentElement.contains(e.target)){ docOpenMenu.classList.remove('open'); docOpenMenu = null; } });
document.addEventListener('keydown', e=>{ if(e.key==='Escape' && docOpenMenu){ docOpenMenu.classList.remove('open'); docOpenMenu = null; } });
function buildDocDropdown(hostId, icon, options, current, onPickName){
  const host = document.getElementById(hostId); if(!host) return;
  const cur = options.find(o=>o.value===current) || options[0];
  host.innerHTML = `<button type="button" class="tabdd-btn" aria-haspopup="listbox" aria-expanded="false"><i class="fas ${icon} tabdd-ico"></i><span class="tabdd-label">${escapeHtml(cur.label)}</span><i class="fas fa-chevron-down tabdd-chev"></i></button>
    <div class="tabdd-menu" role="listbox">${options.map(o=>`<button type="button" class="tabdd-opt${o.value===cur.value?' is-active':''}" data-v="${escapeHtml(String(o.value))}"><span class="tabdd-opt-l">${escapeHtml(o.label)}</span>${o.count!==undefined?`<span class="tabdd-opt-c">${o.count}</span>`:''}</button>`).join('')}</div>`;
  const btn = host.querySelector('.tabdd-btn'), menu = host.querySelector('.tabdd-menu');
  btn.onclick = e=>{
    e.stopPropagation();
    const was = menu.classList.contains('open');
    if(docOpenMenu){ docOpenMenu.classList.remove('open'); docOpenMenu = null; }
    if(!was){
      menu.classList.remove('align-right'); menu.classList.add('open'); docOpenMenu = menu;
      const r = btn.getBoundingClientRect(); if(r.left + 240 > window.innerWidth - 12) menu.classList.add('align-right');
    }
  };
  menu.querySelectorAll('.tabdd-opt').forEach(o=>o.onclick = e=>{ e.stopPropagation(); docOpenMenu = null; window[onPickName](o.dataset.v); });
}

function renderDocStats(all){
  const wrap = document.getElementById('docStatCards'); if(!wrap) return;
  const totalBytes = all.reduce((s,d)=>s+(d.sizeBytes||0),0);
  const cards = DOC_STAT_TYPES.map(t=>{
    const items = all.filter(d=>(DOC_TYPE_GROUPS[t.key]||[]).includes(docExt(d)));
    return { ...t, count:items.length, bytes:items.reduce((s,d)=>s+(d.sizeBytes||0),0) };
  }).filter((c,i)=>i<4 || c.count>0);
  wrap.innerHTML = cards.map(c=>{
    const pct = totalBytes ? Math.max(c.bytes ? 7 : 0, Math.round(c.bytes/totalBytes*100)) : 0;
    const on = docTypeFilter === c.key;
    return `<button type="button" class="dv-stat${on?' is-on':''}" onclick="window.setDocTypeFilter('${on?'all':c.key}')" aria-pressed="${on}">
      <span class="dv-stat-bar"><i style="width:${pct}%"></i><b>${formatBytes(c.bytes)}</b></span>
      <span class="dv-stat-foot"><span class="dv-stat-ico"><i class="fas ${c.icon}"></i></span><strong>${c.label}</strong><em>${c.count} ${c.count===1?'file':'files'}</em></span>
    </button>`;
  }).join('');
}

function docKebab(d){
  return `<button type="button" class="kebab-btn flex-shrink-0" onclick="event.stopPropagation(); window._toggleKebab(this,'documents','${d.id}')" aria-label="Document actions"><i class="fas fa-ellipsis-vertical"></i></button>`;
}

function renderDocumentsPage(){
  const wrap = document.getElementById('docsListWrap');
  if(!wrap) return;
  if(!documentsReady){ renderDocumentsSkeleton(); startDocsForceReadyTimer(); return; }
  const all = documents;

  // tab counts (the hidden tab row still feeds the Type dropdown) + stat cards
  const countEls = { all:'docCountAll', pdf:'docCountPdf', photo:'docCountPhoto', word:'docCountWord', excel:'docCountExcel', audio:'docCountAudio' };
  Object.entries(countEls).forEach(([key, elId])=>{
    const el = document.getElementById(elId); if(!el) return;
    const n = key==='all' ? all.length : all.filter(d=>(DOC_TYPE_GROUPS[key]||[]).includes(docExt(d))).length;
    el.textContent = n ? String(n) : '';
    el.classList.toggle('hidden', !n);
  });
  renderDocStats(all);

  // People + Sort dropdowns
  const people = [...new Set(all.map(docPerson))].sort((a,b)=>a.localeCompare(b));
  if(docPeopleFilter !== 'all' && !people.includes(docPeopleFilter)) docPeopleFilter = 'all';
  buildDocDropdown('docPeopleDD','fa-user-group',
    [{value:'all',label:'All people',count:all.length}, ...people.map(p=>({value:p,label:p,count:all.filter(d=>docPerson(d)===p).length}))],
    docPeopleFilter, 'setDocPeople');
  buildDocDropdown('docSortDD','fa-arrow-down-wide-short', DOC_SORTS.map(s=>({value:s.key,label:s.label})), docSortKey, 'setDocSort');
  document.getElementById('docViewList')?.classList.toggle('on', docView==='list');
  document.getElementById('docViewGrid')?.classList.toggle('on', docView==='grid');

  const list = getDocsFiltered();
  const q = (docSearchTerm||'').trim();
  const cnt = document.getElementById('docFilesCount'); if(cnt) cnt.textContent = list.length ? `· ${list.length}` : '';

  // Recent uploads (newest four of what's being shown)
  const recentWrap = document.getElementById('docRecentWrap'), recentNote = document.getElementById('docRecentNote');
  const recent = [...list].sort((a,b)=>docTime(b)-docTime(a)).slice(0,4);
  if(recentWrap){
    recentWrap.classList.toggle('hidden', !recent.length);
    recentWrap.previousElementSibling?.classList.toggle('hidden', !recent.length);
    if(recentNote) recentNote.textContent = recent.length ? 'Newest first' : '';
    recentWrap.innerHTML = recent.map(d=>{
      const ic = docIcon(d);
      return `<div class="dv-recent-card" onclick="openDocPreview('${d.id}')" style="--c:${ic.color}">
        <div class="dv-rc-top"><span class="dv-fileico"><i class="fas ${ic.icon}"></i></span>${docKebab(d)}</div>
        <div class="dv-rc-name" title="${escapeHtml(d.name||'')}">${escapeHtml(d.name||'Untitled')}</div>
        <div class="dv-rc-desc">${escapeHtml(d.description || (docExt(d).toUpperCase()+' file'))}</div>
        <div class="dv-rc-meta"><span>${formatBytes(d.sizeBytes||0)}</span><span>${docDate(d)}</span></div>
      </div>`;
    }).join('');
  }

  if(!list.length){
    wrap.className = 'dv-list';
    const filtering = q || docTypeFilter!=='all' || docPeopleFilter!=='all';
    wrap.innerHTML = `<div class="dv-empty"><i class="fas fa-folder-open"></i><p>${q ? 'No documents match “'+escapeHtml(q)+'”.' : filtering ? 'Nothing here with these filters.' : 'No documents uploaded yet.'}</p>${filtering?'<button type="button" onclick="resetDocFilters()">Clear filters</button>':''}</div>`;
    return;
  }

  if(docView === 'grid'){
    wrap.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4';
    wrap.innerHTML = list.map(d=>{
      const ic = docIcon(d), ext = docExt(d);
      return `<div class="yng-card-shell p-4 cursor-pointer hover:shadow-md transition-shadow" onclick="openDocPreview('${d.id}')">
        <div class="flex items-start justify-between gap-2 mb-3">
          <div class="flex items-center gap-2">
            <div class="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0" style="background:${ic.color}15"><i class="fas ${ic.icon} text-lg" style="color:${ic.color}"></i></div>
            <span class="text-[11px] font-extrabold tracking-wide px-1.5 py-0.5 rounded" style="background:${ic.color}15;color:${ic.color}">${ext.toUpperCase()||'FILE'}</span>
          </div>
          ${docKebab(d)}
        </div>
        <div class="font-bold text-slate-800 text-sm leading-snug mb-1 truncate" title="${escapeHtml(d.name||'')}">${escapeHtml(d.name||'Untitled')}</div>
        ${d.description ? `<div class="text-xs text-slate-500 leading-snug line-clamp-2 mb-1">${escapeHtml(d.description)}</div>` : ''}
        <div class="text-[11px] text-slate-400 flex items-center justify-between mt-2 pt-2 border-t border-slate-100"><span>${formatBytes(d.sizeBytes||0)}</span><span>${docDate(d)}</span></div>
      </div>`;
    }).join('');
    return;
  }

  // list view
  const arrow = (a,b)=> docSortKey===a ? '<i class="fas fa-arrow-up-long"></i>' : docSortKey===b ? '<i class="fas fa-arrow-down-long"></i>' : '';
  wrap.className = 'dv-list';
  wrap.innerHTML = `<div class="dv-table" role="table">
    <div class="dv-row dv-row-head" role="row">
      <button type="button" class="dv-th" onclick="toggleDocSort('name','name-d')">Name ${arrow('name','name-d')}</button>
      <button type="button" class="dv-th dv-col-size" onclick="toggleDocSort('size-d','size')">Size ${arrow('size','size-d')}</button>
      <span class="dv-th dv-col-type">Type</span>
      <span class="dv-th dv-col-by">Uploaded by</span>
      <button type="button" class="dv-th dv-col-date" onclick="toggleDocSort('recent','oldest')">Added ${arrow('oldest','recent')}</button>
      <span></span>
    </div>
    ${list.map(d=>{
      const ic = docIcon(d), who = docPerson(d);
      return `<div class="dv-row" role="row" onclick="openDocPreview('${d.id}')" style="--c:${ic.color}">
        <div class="dv-cell-name"><span class="dv-fileico sm"><i class="fas ${ic.icon}"></i></span>
          <div class="dv-nm"><b title="${escapeHtml(d.name||'')}">${escapeHtml(d.name||'Untitled')}</b><small>${escapeHtml(d.description || d.fileName || '')}</small></div></div>
        <div class="dv-col-size">${formatBytes(d.sizeBytes||0)}</div>
        <div class="dv-col-type"><span class="dv-type">${docExt(d).toUpperCase()||'FILE'}</span></div>
        <div class="dv-col-by"><span class="dv-av" style="background:${docAvColor(who)}">${escapeHtml(who.charAt(0).toUpperCase())}</span><span class="dv-by-name">${escapeHtml(who)}</span></div>
        <div class="dv-col-date">${docDate(d)}</div>
        <div class="dv-col-act">${docKebab(d)}</div>
      </div>`;
    }).join('')}
  </div>`;
}

window.resetDocFilters = ()=>{
  docTypeFilter = 'all'; docPeopleFilter = 'all'; docSearchTerm = '';
  const inp = document.getElementById('docSearchInput'); if(inp) inp.value = '';
  document.getElementById('docSearchClear')?.classList.add('hidden');
  document.querySelectorAll('.doc-type-tab').forEach(t=>t.classList.toggle('active', t.dataset.type==='all'));
  renderDocumentsPage();
};

/* ── Download everything that is currently showing, as one .zip ──
   (Individual downloads in a row get blocked as a popup storm; one zip is
   reliable. Falls back to staggered single downloads if JSZip didn't load.) */
async function downloadDocsAsZip(docs, zipName, describe){
  if(!docs.length){ toast(`No ${describe} to download.`,'warn'); return; }
  if(typeof JSZip === 'undefined'){
    toast(`Zip tool unavailable — downloading ${docs.length} file(s) one by one…`,'warn');
    docs.forEach((d,i)=>setTimeout(()=>window.downloadDocument(d.id), i*400));
    return;
  }
  const btn = document.getElementById('docDownloadAllBtn');
  const label = document.getElementById('docDownloadAllLabel');
  const restore = label ? label.textContent : null;
  if(btn) btn.disabled = true;
  if(label) label.textContent = 'Zipping…';
  try{
    const zip = new JSZip();
    const usedNames = new Set();
    let added = 0;
    for(const d of docs){
      const src = docFileSrc(d);
      if(!src) continue;
      // Old records hold the bytes inline as a data: URL; new ones point at
      // Storage and have to be fetched. One failed file shouldn't sink the
      // whole zip, so a fetch error just skips that entry.
      let payload, payloadIsBase64;
      if(d.storageUrl){
        try{
          const resp = await fetch(src);
          if(!resp.ok) throw new Error('HTTP '+resp.status);
          payload = await resp.blob();
          payloadIsBase64 = false;
        }catch(err){ console.warn('skipped file in zip', d.name, err); continue; }
      } else {
        payload = String(src).split(',')[1];
        payloadIsBase64 = true;
        if(!payload) continue;
      }
      const ext = docExt(d);
      let name = (d.fileName || d.name || 'document').trim().replace(/[\\/:*?"<>|]/g,'-');
      if(ext && !name.toLowerCase().endsWith('.'+ext)) name += '.'+ext;
      let unique = name, n = 2;                       // two records can share a filename; keep both
      while(usedNames.has(unique)){
        const dot = name.lastIndexOf('.');
        unique = dot > 0 ? `${name.slice(0,dot)} (${n})${name.slice(dot)}` : `${name} (${n})`;
        n++;
      }
      usedNames.add(unique);
      zip.file(unique, payload, payloadIsBase64 ? { base64:true } : undefined);
      added++;
    }
    if(!added){ toast('Those records have no attached files.','warn'); return; }
    const blob = await zip.generateAsync({ type:'blob', compression:'DEFLATE' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${zipName}_${new Date().toISOString().slice(0,10)}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 1000);
    toast(`${added} file(s) downloaded as one zip.`);
  }catch(e){
    console.error('zip build failed', e);
    toast('Could not build the zip: '+friendlyError(e),'err');
  }finally{
    if(btn) btn.disabled = false;
    if(label && restore !== null) label.textContent = restore;
  }
}

// Downloads whatever the Document Vault is currently showing (type, person and
// search filters all apply), so what you get matches what you can see.
window.downloadAllDocuments = async ()=>{
  await downloadDocsAsZip(getDocsFiltered(), 'Documents', 'documents in this view');
};

window.openDocUploadModal = (id)=>{
  const d = id ? documents.find(x=>x.id===id) : null;
  docEditingId = id || null;
  document.getElementById('docName').value = d?.name || '';
  document.getElementById('docDescription').value = d?.description || '';
  document.getElementById('docFileInput').value = '';
  pendingDocFile = null;
  const fileFieldWrap = document.getElementById('docFileFieldWrap');
  const fileNameFieldWrap = document.getElementById('docFileNameFieldWrap');
  if(d){
    document.getElementById('docModalTitle').innerHTML = '<i class="fas fa-folder-open text-amber-500 text-lg"></i> Edit Document';
    document.getElementById('docUploadBtn').innerHTML = '<i class="fas fa-check mr-1"></i> Save Changes';
    if(fileFieldWrap) fileFieldWrap.classList.add('hidden');
    if(fileNameFieldWrap){ fileNameFieldWrap.classList.remove('hidden'); document.getElementById('docFileNameInput').value = d.fileName || ''; }
  } else {
    document.getElementById('docModalTitle').innerHTML = '<i class="fas fa-folder-open text-amber-500 text-lg"></i> Upload Document';
    document.getElementById('docUploadBtn').innerHTML = '<i class="fas fa-upload mr-1"></i> Upload';
    document.getElementById('docFileLabel').textContent = 'Click to choose a file…';
    if(fileFieldWrap) fileFieldWrap.classList.remove('hidden');
    if(fileNameFieldWrap) fileNameFieldWrap.classList.add('hidden');
  }
  document.getElementById('docUploadProgress').classList.add('hidden');
  document.getElementById('docUploadModal').classList.remove('hidden');
  document.getElementById('docUploadModal').classList.add('flex');
};

window.closeDocUploadModal = ()=>{
  document.getElementById('docUploadModal').classList.add('hidden');
  document.getElementById('docUploadModal').classList.remove('flex');
  docEditingId = null;
};

window.handleDocFileSelect = (event)=>{
  try{
    const file = event.target.files[0];
    if(!file) return;
    const ext = (file.name.split('.').pop()||'').toLowerCase();
    if(!DOC_ALLOWED_EXT.includes(ext)){
      toast('Only PDF, JPG/PNG, Word, Excel, MP3, or MP4 files are allowed.','err');
      event.target.value = '';
      return;
    }
    const isImage = ['jpg','jpeg','png'].includes(ext);
    const rawLimit = isImage ? 20*1024*1024 : Math.floor(DOC_MAX_FILE_SIZE / 1.37);
    if(file.size > rawLimit){
      toast(isImage ? `That photo is too large — try a smaller one (max 20 MB original).` : `File is too large — max ~${formatBytes(rawLimit)} for this file type.`, 'err');
      event.target.value = '';
      return;
    }
    pendingDocFile = file;
    const labelEl = document.getElementById('docFileLabel');
    if(labelEl) labelEl.textContent = file.name;
  }catch(e){
    console.error('[docUpload] file selection failed:', e);
    toast('Could not read that file: '+(e.message||'unknown error'),'err');
  }
};

window.uploadDocument = async ()=>{
 try{
  const nameEl = document.getElementById('docName');
  const descriptionEl = document.getElementById('docDescription');
  const name = nameEl.value.trim();
  const description = descriptionEl?.value.trim() || '';
  if(!name){ toast('Document name is required.','err'); return; }

  if(docEditingId){
    const fileNameInput = document.getElementById('docFileNameInput');
    const fileName = fileNameInput?.value.trim() || undefined;
    try{
      await updateDoc(doc(db,'documents',docEditingId), { name, description, ...(fileName ? {fileName} : {}) });
      logActivity('Updated', 'documents', { model: name });
      toast('Document updated.');
      closeDocUploadModal();
    }catch(e){ toast('Error: '+friendlyError(e),'err'); }
    return;
  }

  if(!pendingDocFile){ toast('Choose a file to upload first.','err'); return; }

  const btn = document.getElementById('docUploadBtn');
  const progressWrap = document.getElementById('docUploadProgress');
  const progressBar = document.getElementById('docUploadProgressBar');
  const progressText = document.getElementById('docUploadProgressText');
  const progressPct = document.getElementById('docUploadProgressPct');
  if(btn) btn.disabled = true;
  if(progressWrap) progressWrap.classList.remove('hidden');
  if(progressBar) progressBar.style.width = '0%';
  if(progressText) progressText.textContent = 'Preparing…';
  if(progressPct) progressPct.textContent = '0%';

  const ext = (pendingDocFile.name.split('.').pop()||'').toLowerCase();
  const isImage = ['jpg','jpeg','png'].includes(ext);

  const finish = async (fileData)=>{
    const realBytes = dataUrlByteSize(fileData);
    const used = getTotalStorageUsed();
    if(used + realBytes > STORAGE_CAP_BYTES){
      closeDocUploadModal();
      openDocUpgradeModal();
      if(btn) btn.disabled = false;
      if(progressWrap) progressWrap.classList.add('hidden');
      return;
    }
    try{
      // The bytes go to Firebase Storage; Firestore only keeps a pointer.
      // That's the whole point — the document list stays a few KB, so
      // opening the app no longer means downloading every file first.
      const { url, path } = await uploadFileToStorage(fileData, pendingDocFile.name, ext, (sent, total)=>{
        const pct = total ? Math.round((sent/total)*100) : 0;
        if(progressBar) progressBar.style.width = pct + '%';
        if(progressPct) progressPct.textContent = pct + '%';
        if(progressText) progressText.textContent = `${formatBytes(sent)} of ${formatBytes(total)}`;
      });
      if(progressText) progressText.textContent = 'Finishing…';
      await addDoc(collection(db,'documents'), {
        name, description, fileExt: ext, fileName: pendingDocFile.name,
        storageUrl: url, storagePath: path, sizeBytes: realBytes,
        uploadedBy: currentUserEmail || currentUserName || 'Unknown',
        uploadedAt: new Date()
      });
      if(progressBar) progressBar.style.width = '100%';
      if(progressPct) progressPct.textContent = '100%';
      logActivity('Uploaded', 'documents', { model: name });
      toast('Document uploaded.');
      closeDocUploadModal();
    }catch(e){ toast('Error: '+friendlyError(e),'err'); }
    finally{
      if(btn) btn.disabled = false;
      if(progressWrap) progressWrap.classList.add('hidden');
    }
  };

  const reader = new FileReader();
  reader.onerror = ()=>{
    toast('Could not read that file.','err');
    if(btn) btn.disabled = false;
    if(progressWrap) progressWrap.classList.add('hidden');
  };

  if(isImage){
    reader.onload = (e)=>{
      const img = new Image();
      img.onload = ()=>{
        const maxDim = 1600;
        let w = img.width, h = img.height;
        const scale = Math.min(maxDim/w, maxDim/h, 1);
        w = Math.round(w*scale); h = Math.round(h*scale);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        let quality = 0.82;
        let fileData = canvas.toDataURL('image/jpeg', quality);
        while(fileData.length > DOC_MAX_FILE_SIZE && quality > 0.3){
          quality -= 0.1;
          fileData = canvas.toDataURL('image/jpeg', quality);
        }
        if(fileData.length > DOC_MAX_FILE_SIZE){
          toast(`Even compressed, this photo is too large (max ~${formatBytes(DOC_MAX_FILE_SIZE)}).`,'err');
          if(btn) btn.disabled = false;
          if(progressWrap) progressWrap.classList.add('hidden');
          return;
        }
        finish(fileData);
      };
      img.onerror = ()=>{ toast('Could not read that image.','err'); if(btn) btn.disabled = false; if(progressWrap) progressWrap.classList.add('hidden'); };
      img.src = e.target.result;
    };
    reader.readAsDataURL(pendingDocFile);
  } else {
    reader.onload = (e)=>{
      const fileData = e.target.result;
      if(fileData.length > DOC_MAX_FILE_SIZE){
        toast(`File is too large once stored (max ~${formatBytes(DOC_MAX_FILE_SIZE)}).`,'err');
        if(btn) btn.disabled = false;
        if(progressWrap) progressWrap.classList.add('hidden');
        return;
      }
      finish(fileData);
    };
    reader.readAsDataURL(pendingDocFile);
  }
 }catch(outerErr){
   console.error('[docUpload] unexpected error:', outerErr);
   toast('Something went wrong: '+(outerErr.message||'unknown error'),'err');
   const btn = document.getElementById('docUploadBtn');
   const progressWrap = document.getElementById('docUploadProgress');
   if(btn) btn.disabled = false;
   if(progressWrap) progressWrap.classList.add('hidden');
 }
};

window.downloadDocument = (id)=>{
  const d = documents.find(x=>x.id===id);
  const src = docFileSrc(d);
  if(!src) return;
  let filename = (d.fileName || d.name || 'document').trim();
  const ext = String(d.fileExt||'').toLowerCase();
  if(ext && !filename.toLowerCase().endsWith('.'+ext)) filename += '.'+ext;
  const a = document.createElement('a');
  a.href = src;
  // Storage URLs are cross-origin, so the download attribute alone won't
  // force a save — opening in a new tab is the reliable fallback there.
  if(d.storageUrl) a.target = '_blank';
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
};

window.openDocPreview = (id)=>{
  const d = documents.find(x=>x.id===id);
  if(!d) return;
  const ext = String(d.fileExt||'').toLowerCase();
  document.getElementById('docPreviewTitle').textContent = d.name || 'Document';
  document.getElementById('docPreviewMeta').textContent = `${ext.toUpperCase()} · ${formatBytes(d.sizeBytes||0)}${d.description ? ' · '+d.description : ''}`;
  document.getElementById('docPreviewDownloadBtn').onclick = ()=>downloadDocument(id);
  const body = document.getElementById('docPreviewBody');
  if(['jpg','jpeg','png'].includes(ext)){
    body.innerHTML = `<img src="${escapeHtml(docFileSrc(d))}" class="max-w-full max-h-[70vh] object-contain rounded-lg" alt="${escapeHtml(d.name||'Document preview')}">`;
  } else if(ext==='pdf'){
    body.innerHTML = `<embed src="${escapeHtml(docFileSrc(d))}" type="application/pdf" class="w-full h-[70vh] rounded-lg">`;
  } else if(ext==='mp3'){
    body.innerHTML = `<audio controls class="w-full" src="${escapeHtml(docFileSrc(d))}"></audio>`;
  } else if(ext==='mp4'){
    body.innerHTML = `<video controls class="max-w-full max-h-[70vh] rounded-lg" src="${escapeHtml(docFileSrc(d))}"></video>`;
  } else {
    const iconInfo = DOC_FILE_ICONS[ext] || {icon:'fa-file', color:'#64748B', label:(ext||'FILE').slice(0,3).toUpperCase()};
    body.innerHTML = `<div class="text-center py-10">
      <div class="w-16 h-16 rounded-xl flex items-center justify-center mx-auto mb-3" style="background:${iconInfo.color}15"><i class="fas ${iconInfo.icon} text-2xl" style="color:${iconInfo.color}"></i></div>
      <p class="text-sm text-slate-500 mb-4">Preview isn't available for this file type — download it to view.</p>
      <button onclick="downloadDocument('${id}')" class="cta-primary !py-2 !px-4 !text-xs"><i class="fas fa-download"></i> Download</button>
    </div>`;
  }
  const overlay = document.getElementById('docPreviewModal');
  overlay.classList.remove('hidden');
  overlay.classList.add('flex');
};

window.closeDocPreview = ()=>{
  const overlay = document.getElementById('docPreviewModal');
  overlay.classList.add('hidden');
  overlay.classList.remove('flex');
  document.getElementById('docPreviewBody').innerHTML = '';
};
