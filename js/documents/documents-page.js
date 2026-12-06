/* ==========================================================================
   js/documents/documents-page.js
   Document vault page — upload, preview, download, filters
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

window.setDocTypeFilter = (type)=>{
  docTypeFilter = type;
  document.querySelectorAll('.doc-type-tab').forEach(t=>t.classList.toggle('active', t.dataset.type===type));
  renderDocumentsPage();
};

function renderDocumentsPage(){
  const wrap = document.getElementById('docsListWrap');
  if(!wrap) return;
  if(!documentsReady){ renderDocumentsSkeleton(); startDocsForceReadyTimer(); return; }
  // A Recondition ID's Document Vault is just the Blue Books — the rest of
  // the vault (bank letters, licences, staff paperwork) isn't theirs to
  // see. Filtering the source list here means every count, tab and card
  // below is automatically limited too, rather than needing a check in
  // each place.
  const docsView = currentUserRole === 'recondition' ? documents.filter(d=>d.category === 'Blue Book') : documents;
  // Keep each tab's count in sync with the full (unfiltered) list, not just
  // whatever's currently showing — otherwise switching filters would make
  // the numbers drift.
  const countEls = { all:'docCountAll', pdf:'docCountPdf', photo:'docCountPhoto', word:'docCountWord', excel:'docCountExcel', audio:'docCountAudio' };
  Object.entries(countEls).forEach(([key, elId])=>{
    const el = document.getElementById(elId);
    if(!el) return;
    const n = key==='all' ? docsView.length : docsView.filter(d=>(DOC_TYPE_GROUPS[key]||[]).includes(String(d.fileExt||'').toLowerCase())).length;
    el.textContent = n ? String(n) : '';
    el.classList.toggle('hidden', !n);
  });
  const blueBookCountEl = document.getElementById('docCountBlueBook');
  if(blueBookCountEl){
    const n = docsView.filter(d=>d.category==='Blue Book').length;
    blueBookCountEl.textContent = n ? String(n) : '';
    blueBookCountEl.classList.toggle('hidden', !n);
  }
  const filtered0 = docTypeFilter==='all' ? docsView
    : docTypeFilter==='bluebook' ? docsView.filter(d=>d.category==='Blue Book')
    : docsView.filter(d => (DOC_TYPE_GROUPS[docTypeFilter]||[]).includes(String(d.fileExt||'').toLowerCase()));
  const q = (docSearchTerm||'').trim().toLowerCase();
  const filtered = q
    ? filtered0.filter(d => String(d.name||'').toLowerCase().includes(q) || String(d.description||'').toLowerCase().includes(q) || String(d.fileName||'').toLowerCase().includes(q))
    : filtered0;
  if(!filtered.length){
    wrap.innerHTML = `<div class="col-span-full text-center py-12 text-slate-400"><i class="fas fa-folder-open text-3xl opacity-25 block mb-2"></i><p class="text-sm">${q ? 'No documents match “'+escapeHtml(docSearchTerm)+'”.' : (docsView.length ? 'No documents match this filter.' : 'No documents uploaded yet.')}</p></div>`;
    return;
  }
  const sorted = [...filtered].sort((a,b)=>{
    const at = a.uploadedAt?.toDate ? a.uploadedAt.toDate() : new Date(a.uploadedAt||0);
    const bt = b.uploadedAt?.toDate ? b.uploadedAt.toDate() : new Date(b.uploadedAt||0);
    return bt-at;
  });
  wrap.innerHTML = sorted.map(d=>{
    const ext = String(d.fileExt||'').toLowerCase();
    const iconInfo = DOC_FILE_ICONS[ext] || {icon:'fa-file', color:'#64748B', label:(ext||'FILE').slice(0,3).toUpperCase()};
    const at = d.uploadedAt?.toDate ? d.uploadedAt.toDate() : new Date(d.uploadedAt||Date.now());
    return `<div class="yng-card-shell p-4 cursor-pointer hover:shadow-md transition-shadow" onclick="openDocPreview('${d.id}')">
      <div class="flex items-start justify-between gap-2 mb-3">
        <div class="flex items-center gap-2">
          <div class="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0" style="background:${iconInfo.color}15">
            <i class="fas ${iconInfo.icon} text-lg" style="color:${iconInfo.color}"></i>
          </div>
          <span class="text-[10px] font-extrabold tracking-wide px-1.5 py-0.5 rounded" style="background:${iconInfo.color}15;color:${iconInfo.color}">${ext.toUpperCase()||'FILE'}</span>
        </div>
        <button type="button" class="kebab-btn flex-shrink-0" onclick="event.stopPropagation(); window._toggleKebab(this,'documents','${d.id}')" aria-label="Document actions"><i class="fas fa-ellipsis-vertical"></i></button>
      </div>
      <div class="font-bold text-slate-800 text-sm leading-snug mb-1 truncate" title="${escapeHtml(d.name||'')}">${escapeHtml(d.name||'Untitled')}</div>
      ${d.description ? `<div class="text-xs text-slate-500 leading-snug line-clamp-2 mb-1">${escapeHtml(d.description)}</div>` : ''}
      <div class="text-[11px] text-slate-400 flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
        <span>${formatBytes(d.sizeBytes||0)}</span>
        <span>${at.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}</span>
      </div>
    </div>`;
  }).join('');
}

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
