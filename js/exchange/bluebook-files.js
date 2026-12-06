/* ==========================================================================
   js/exchange/bluebook-files.js
   Blue-book file upload + download-all-documents (zip)
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// Shared by both Mela and Showroom Exchange — reuses the exact same
// storage mechanism as the Document Vault (inline fileData in the
// 'documents' collection, same image compression, same size caps), so a
// Blue Book upload here shows up in — and counts against — the same
// Document Vault storage the rest of the app already uses, rather than a
// separate file-storage system.
function uploadBlueBookFile(file, regNo, customerName, sourceCollection){
  return new Promise((resolve, reject) => {
    const ext = (file.name.split('.').pop()||'').toLowerCase();
    const isImage = ['jpg','jpeg','png'].includes(ext);
    // Auto-renamed regardless of whatever the file was originally called —
    // "Reg-No_Customer-Name.ext" is what makes a pile of Blue Books
    // actually findable later.
    const safeReg = String(regNo||'Unknown').trim().replace(/[^\w-]+/g,'_').slice(0,40) || 'Unknown';
    const safeCust = String(customerName||'Customer').trim().replace(/[^\w-]+/g,'_').slice(0,40) || 'Customer';
    const autoFileName = `${safeReg}_${safeCust}.${ext||'pdf'}`;

    const finish = async (fileData) => {
      const realBytes = dataUrlByteSize(fileData);
      const used = getTotalStorageUsed();
      if(used + realBytes > STORAGE_CAP_BYTES){
        reject(new Error(`Document Vault storage is full — can't add this Blue Book right now.`));
        return;
      }
      try{
        const { url, path } = await uploadFileToStorage(fileData, autoFileName, ext);
        const docRef = await addDoc(collection(db,'documents'), {
          name: `Blue Book — ${regNo||'Unknown'} (${customerName||'Customer'})`,
          description: `Auto-attached from ${sourceCollection==='exchange_stock_showroom'?'Showroom':'Mela'} Exchange`,
          fileExt: ext, fileName: autoFileName,
          storageUrl: url, storagePath: path, sizeBytes: realBytes,
          category: 'Blue Book',
          linkedCollection: sourceCollection,
          uploadedBy: currentUserEmail || currentUserName || 'Unknown',
          uploadedAt: new Date()
        });
        resolve(docRef.id);
      }catch(e){ reject(e); }
    };

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that file.'));
    if(isImage){
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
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
            reject(new Error(`Even compressed, this photo is too large (max ~${formatBytes(DOC_MAX_FILE_SIZE)}).`));
            return;
          }
          finish(fileData);
        };
        img.onerror = () => reject(new Error('Could not read that image.'));
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = (e) => {
        const fileData = e.target.result;
        if(fileData.length > DOC_MAX_FILE_SIZE){
          reject(new Error(`File is too large once stored (max ~${formatBytes(DOC_MAX_FILE_SIZE)}).`));
          return;
        }
        finish(fileData);
      };
      reader.readAsDataURL(file);
    }
  });
}

// Bulk "Download All Blue Books" — sequential downloads (staggered, since
// browsers block several simultaneous downloads triggered at once)
// instead of a client-side ZIP, since no ZIP library is available here.
// Downloading a local copy also gives a reason to eventually clear older
// ones out of Document Vault if cloud storage ever gets tight.
// Bundles a set of stored documents into a single .zip. Individual
// downloads were the old approach, but firing a dozen of them in a row is
// exactly the pattern browsers block as a popup storm — one zip is both
// more reliable and what "download everything at once" actually means.
// Falls back to the old staggered method if JSZip didn't load.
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
      const ext = String(d.fileExt||'').toLowerCase();
      let name = (d.fileName || d.name || 'document').trim().replace(/[\\/:*?"<>|]/g,'-');
      if(ext && !name.toLowerCase().endsWith('.'+ext)) name += '.'+ext;
      // Two records can legitimately share a filename; keep both.
      let unique = name, n = 2;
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

// Downloads whatever the Document Vault filter is currently showing, so
// what you get matches what you can see.
window.downloadAllDocuments = async ()=>{
  let list = currentUserRole === 'recondition'
    ? documents.filter(d=>d.category === 'Blue Book')
    : documents.slice();
  if(docTypeFilter === 'bluebook') list = list.filter(d=>d.category==='Blue Book');
  else if(docTypeFilter !== 'all') list = list.filter(d=>(DOC_TYPE_GROUPS[docTypeFilter]||[]).includes(String(d.fileExt||'').toLowerCase()));
  await downloadDocsAsZip(list, 'Documents', 'documents in this filter');
};

window.downloadAllBlueBooks = async ()=>{
  const blueBookDocs = documents.filter(d=>d.category==='Blue Book');
  await downloadDocsAsZip(blueBookDocs, 'Blue-Books', 'Blue Book files');
};
