/* ==========================================================================
   js/import/drop-zones.js
   Excel import drop zones
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─────────────────────────────────────────────────────────────────────
   Import drop zones. Every "Bulk Import from Excel" box already has a
   hidden file <input> inside a <label>. This upgrades each of them, in one
   place, to (a) accept drag-and-drop and (b) show the picked file's size —
   so all the import boxes across the app behave the same without touching
   each block's markup or its own change handler.
   ───────────────────────────────────────────────────────────────────── */
(function installImportDropzones(){
  function bytes(n){ return (typeof formatBytes==='function') ? formatBytes(n) : (Math.round(n/1024)+' KB'); }
  function extIcon(name){
    const e = (String(name).split('.').pop()||'').toLowerCase();
    if(['xlsx','xls','csv'].includes(e)) return 'fa-file-excel';
    if(e==='pdf') return 'fa-file-pdf';
    if(['jpg','jpeg','png','gif','webp'].includes(e)) return 'fa-file-image';
    if(['doc','docx'].includes(e)) return 'fa-file-word';
    if(['mp3','wav'].includes(e)) return 'fa-file-audio';
    if(['mp4','mov'].includes(e)) return 'fa-file-video';
    return 'fa-file';
  }
  function enhance(input){
    if(input.dataset.dropEnhanced) return;
    input.dataset.dropEnhanced = '1';
    const zone = input.closest('label');
    if(!zone) return;
    const nameSpan = zone.querySelector('[id$="FileLabel"]'); // keep its id — block handlers target it
    const accept = (input.getAttribute('accept')||'').toLowerCase();
    const isSheet = /csv|xls/.test(accept);
    const title = isSheet ? 'Drag your Excel / CSV file here' : 'Drag your file here';

    // Build the reference-style zone. The original <input> and the
    // [id$=FileLabel] span are preserved (re-parented), so every existing
    // change handler that reads/sets them keeps working untouched.
    zone.classList.add('imp-zone');
    zone.classList.remove('flex-1','items-center','gap-3','px-4','py-3');

    const prompt = document.createElement('div');
    prompt.className = 'imp-prompt flex flex-col items-center';
    prompt.innerHTML =
      '<div class="imp-illus"><span class="imp-chip l">XLS</span><span class="imp-chip r">CSV</span><span class="imp-chip m"><i class="fas fa-file-arrow-up"></i></span></div>'+
      '<div class="imp-title">'+title+'</div>'+
      '<div class="imp-sub">or click to browse</div>'+
      '<span class="imp-browse">Browse File</span>';

    const card = document.createElement('div');
    card.className = 'imp-filecard hidden';
    const icHolder = document.createElement('div'); icHolder.className='imp-file-ic'; icHolder.innerHTML='<i class="fas fa-file"></i>';
    const mid = document.createElement('div'); mid.className='min-w-0 flex-1';
    const meta = document.createElement('div'); meta.className='imp-file-meta'; meta.textContent='';
    if(nameSpan){ nameSpan.className='imp-file-name'; mid.appendChild(nameSpan); }
    mid.appendChild(meta);
    const xBtn = document.createElement('button'); xBtn.type='button'; xBtn.className='imp-file-x'; xBtn.innerHTML='<i class="fas fa-xmark"></i>';
    const bar = document.createElement('div'); bar.className='imp-bar'; bar.innerHTML='<div class="imp-bar-fill"></div>';
    card.appendChild(icHolder); card.appendChild(mid); card.appendChild(xBtn); card.appendChild(bar);

    // rebuild label children: keep input, add prompt + card. Clear any
    // leftover original nodes (e.g. the old cloud icon) so only the new
    // structure remains — the input is preserved.
    Array.from(zone.childNodes).forEach(n => { if(n !== input) zone.removeChild(n); });
    zone.appendChild(prompt);
    zone.appendChild(card);
    // Put the input OUTSIDE the label and open it explicitly on tap. Relying
    // on a label to wrap + auto-open a hidden input is unreliable on mobile
    // (Samsung Internet / Android Chrome) — a direct input.click() fired
    // from the tap gesture opens the picker everywhere, desktop and mobile.
    input.classList.remove('hidden');
    input.classList.add('imp-file-hidden');
    if(zone.parentNode) zone.parentNode.insertBefore(input, zone.nextSibling);
    else zone.appendChild(input);
    zone.style.cursor = 'pointer';
    zone.addEventListener('click', e=>{
      if(e.target.closest('.imp-file-x')) return; // remove button handles itself
      input.click();
    });

    // Layout: make the drop zone full-width and drop the action buttons
    // (Sample Template / Import Rows / Restore) into a row *below* it,
    // instead of squeezed to the right — matches the reference mock.
    const parent = zone.parentElement;
    if(parent){
      parent.classList.remove('sm:flex-row','sm:items-center','items-stretch','items-center');
      parent.classList.add('flex-col');
      const btns = Array.from(parent.children).filter(c => c.tagName === 'BUTTON');
      if(btns.length){
        const row = document.createElement('div');
        row.className = 'flex gap-3 w-full mt-1';
        btns.forEach(b => { b.classList.remove('whitespace-nowrap'); b.classList.add('flex-1','justify-center'); row.appendChild(b); });
        parent.appendChild(row);
      }
    }

    function showFile(f){
      prompt.classList.add('hidden');
      card.classList.remove('hidden');
      icHolder.innerHTML = '<i class="fas '+extIcon(f.name)+'"></i>';
      if(nameSpan) nameSpan.textContent = f.name;
      meta.textContent = bytes(f.size);
      const fill = bar.querySelector('.imp-bar-fill');
      fill.style.width='0'; requestAnimationFrame(()=>{ fill.style.width='100%'; });
    }
    function reset(){
      prompt.classList.remove('hidden');
      card.classList.add('hidden');
      bar.querySelector('.imp-bar-fill').style.width='0';
    }

    ['dragenter','dragover'].forEach(ev => zone.addEventListener(ev, e=>{ e.preventDefault(); e.stopPropagation(); zone.classList.add('drop-active'); }));
    ['dragleave','dragend'].forEach(ev => zone.addEventListener(ev, e=>{ e.preventDefault(); e.stopPropagation(); zone.classList.remove('drop-active'); }));
    zone.addEventListener('drop', e=>{
      e.preventDefault(); e.stopPropagation(); zone.classList.remove('drop-active');
      if(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length){
        try { input.files = e.dataTransfer.files; } catch(_){}
        input.dispatchEvent(new Event('change', { bubbles:true }));
      }
    });
    input.addEventListener('change', ()=>{
      const f = input.files && input.files[0];
      // run after the block's own change handler (which may set the name span)
      setTimeout(()=>{ if(f) showFile(f); else reset(); }, 0);
    });
    xBtn.addEventListener('click', e=>{
      e.preventDefault(); e.stopPropagation();
      input.value=''; reset();
      input.dispatchEvent(new Event('change', { bubbles:true })); // let handlers disable their Import/Upload button
    });
  }
  function scan(){
    document.querySelectorAll('input[type="file"][accept*=".xls"], input[type="file"][accept*=".csv"], input[type="file"][accept*="xlsx"], input[type="file"][accept*=".pdf"]').forEach(enhance);
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan);
  else scan();
})();
