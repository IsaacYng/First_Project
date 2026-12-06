/* ==========================================================================
   js/import/import-modals.js
   Moves the Bulk Import cards into popups
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─────────────────────────────────────────────────────────────────────
   Move every "Bulk Import from Excel" card into a popup. Inline, the big
   import card made each page look cluttered; now each section shows a neat
   "Import from Excel" button that opens the same card in a modal. Generic —
   no per-section markup changes, and all input ids/handlers are preserved
   (the card is moved whole, not rebuilt).
   ───────────────────────────────────────────────────────────────────── */
(function installImportModals(){
  function run(){
    document.querySelectorAll('.yng-card-shell').forEach(card=>{
     try {
      if(card.dataset.modalized) return;
      const heading = card.querySelector('.section-title');
      if(!heading || !/bulk import from excel/i.test(heading.textContent)) return;
      card.dataset.modalized = '1';
      const parent = card.parentElement;

      const trigger = document.createElement('button');
      trigger.type = 'button';

      const overlay = document.createElement('div');
      overlay.className = 'import-modal-overlay';
      const box = document.createElement('div');
      box.className = 'import-modal-box';
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'import-modal-close';
      close.innerHTML = '<i class="fas fa-xmark"></i>';
      box.appendChild(close);

      // Prefer to sit next to the section's "Add Unit / Add Model" button in
      // the header; fall back to where the card used to be.
      const section = card.closest('.sec-panel');
      const addBtn = section && Array.from(section.querySelectorAll('button.cta-primary'))
        .find(b => /add (unit|model)/i.test(b.textContent));
      const exportBtn = section && section.querySelector('button[onclick*="ToExcel"]');
      // The Add-Unit modal's actual white card — put Import/Export INSIDE it
      // (after Save Unit), so they sit within the card, not on the dim wrapper.
      const addModal = section && section.querySelector('.form-modal-overlay');
      const modalCard = addModal && addModal.querySelector('.yng-card-shell');
      if(modalCard){
        if(exportBtn) exportBtn.style.display = 'none'; // keep for its onclick, hide in header
        const row = document.createElement('div');
        row.className = 'flex items-center gap-2 flex-wrap mt-4 pt-4 border-t border-slate-100';
        const impBtn = document.createElement('button');
        impBtn.type = 'button';
        impBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 border border-emerald-200 text-emerald-600 text-xs font-bold rounded-lg hover:bg-emerald-500 hover:text-white hover:border-emerald-500 transition-all';
        impBtn.innerHTML = '<i class="fas fa-file-import text-[11px]"></i> Import from Excel';
        impBtn.addEventListener('click', ()=>{ if(addModal) addModal.classList.remove('open'); overlay.classList.add('flex'); });
        row.appendChild(impBtn);
        if(exportBtn){
          const expBtn = document.createElement('button');
          expBtn.type = 'button';
          expBtn.className = 'flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-700 hover:text-white hover:border-slate-700 transition-all';
          expBtn.innerHTML = '<i class="fas fa-file-export text-[11px]"></i> Export to Excel';
          expBtn.addEventListener('click', ()=>{ exportBtn.click(); });
          row.appendChild(expBtn);
        }
        modalCard.appendChild(row); // inside the white card, after Save Unit
      } else if(addBtn && addBtn.parentElement){
        // fallback: compact Import button in the header
        trigger.className = 'cta-secondary !py-2 !px-4 !text-xs flex-shrink-0';
        trigger.innerHTML = '<i class="fas fa-file-excel" style="color:#059669"></i> Import';
        addBtn.parentElement.insertBefore(trigger, addBtn);
        trigger.addEventListener('click', ()=> overlay.classList.add('flex'));
      } else {
        trigger.className = 'import-trigger-btn';
        trigger.innerHTML = '<i class="fas fa-file-excel"></i> Import from Excel';
        parent.insertBefore(trigger, card);
        trigger.addEventListener('click', ()=> overlay.classList.add('flex'));
      }

      // strip the card's own frame/margins — the modal box provides those
      card.classList.remove('yng-card-shell','mb-5');
      box.appendChild(card);
      overlay.appendChild(box);
      document.body.appendChild(overlay);

      const shut = ()=>{ overlay.classList.remove('flex'); };
      close.addEventListener('click', shut);
      overlay.addEventListener('click', e=>{ if(e.target===overlay) shut(); });
     } catch(e){ console.error('import modal enhance failed for a card', e); }
    });
  }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
})();
