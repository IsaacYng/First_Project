/* ==========================================================================
   js/chalan/chalan-print.js
   Chalan document builder, reprint, print modes, print-now
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// Shared by both a fresh Preview and a Re-print of an already-saved
// record — fills the same template the same way either way, so there's
// only one place that knows how a Chalan is laid out.
// The one place the actual printable Chalan markup + stylesheet gets
// built — used identically by the live iframe Preview and the real print
// window, so there's exactly one design to keep in sync instead of two
// copies quietly drifting apart from each other.
function buildChalanDocumentHtml(content){
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Delivery Chalan</title>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no, url=no">
<style>
  @page{ size:A4 portrait; margin:8mm; }
  *{ box-sizing:border-box; }
  body{ font-family:'Times New Roman',Georgia,serif; margin:0; padding:8mm; color:#000; background:#fff; }
  /* The 8mm body padding above is only for on-screen preview, so the
     content doesn't sit flush against the iframe's edges — @page already
     handles the real margin when actually printing, so doubling it here
     too would push everything in by 16mm on paper. */
  @media print{ body{ padding:0; } }
  /* Each copy is a fixed 140.5mm box — exactly half of the 281mm printable
     area left after the @page's 8mm top+bottom margins (297mm - 16mm = 281mm,
     halved = 140.5mm). A straight cut at the paper's true physical center
     (148.5mm from the edge) now always lands exactly on the line between
     copy 1 and copy 2, giving two equal halves regardless of how much
     content either copy actually has — content is vertically centered
     inside that fixed box rather than pinned to the top with a loose gap
     below it. This stays byte-for-byte identical to the on-screen preview's
     version of this CSS on purpose, so the two can't quietly drift apart
     again the way they had before (preview had kept the original larger
     font sizes while this print version had been shrunk down separately). */
  .chalan-copy{
    height:140.5mm; box-sizing:border-box;
    display:flex; flex-direction:column; justify-content:center;
    border-bottom:1px dashed #999;
  }
  .chalan-copy:last-child{ border-bottom:none; }
  .chalan-blank-spacer{ height:140.5mm; box-sizing:border-box; }
  .chalan-head{ text-align:center; margin-bottom:4mm; }
  .chalan-company{ font-size:23px; font-weight:700; }
  .chalan-loc{ font-size:13px; margin-top:2px; }
  .chalan-title{ font-size:16px; font-weight:700; margin-top:4px; text-decoration:underline; }
  .chalan-meta-table{ width:100%; border-collapse:collapse; border:1px solid #000; margin-bottom:4mm; font-size:14.5px; }
  .chalan-meta-table td{ border:1px solid #000; padding:5px 8px; color:#000; }
  .chalan-bike-table{ width:100%; border-collapse:collapse; border:1px solid #000; font-size:14.5px; }
  .chalan-bike-table td{ border:1px solid #000; padding:5px 8px; color:#000; }
  .cb-sn{ width:7%; text-align:center; }
  .cb-label{ width:24%; white-space:nowrap; }
  .cb-colon{ width:3%; text-align:center; }
  .cb-value{ width:46%; }
  .cb-amt{ width:20%; text-align:right; padding-right:10px; }
  .cb-total-lbl{ font-weight:700; font-size:15.5px; }
  .cb-total-val{ font-weight:700; font-size:15.5px; }
</style>
</head>
<body>${content}</body>
</html>`;
}

// Pushes the freshly-built Chalan HTML into the live preview iframe —
// this is the exact same document buildChalanDocumentHtml() would hand
// to the print window, so the iframe is a true, native-scrollable,
// native-zoomable preview rather than an approximation of one.
let lastChalanFields = null;

function renderChalanIntoWrappers(f){
  lastChalanFields = f;
  const fields = {
    model: f.model, chassis: f.chassis, engine: f.engine, regNo: f.regNo,
    mfdDate: f.makeYear,
    price: f.price ? 'Rs. '+f.price.toLocaleString('en-IN') : '',
    insAmount: 'Rs. '+(f.insAmount||0).toLocaleString('en-IN'),
    insType: f.insType,
    chalanNo: f.chalanNo, deliveryDate: f.deliveryDate, custName: f.custName, address: f.address, contact: f.contact,
    qty: '1',
    // Total = Insurance Amount — this is the figure actually paid to the
    // insurance company, not bike price + insurance (which would double
    // count and confuse the paperwork).
    total: 'Rs. '+(f.insAmount||0).toLocaleString('en-IN')
  };
  const tpl = document.getElementById('chalanCopyTemplate');
  const wrap = document.getElementById('chalanPrintWrapper');
  wrap.innerHTML = '';
  const addCopy = ()=>{
    const copy = tpl.content.cloneNode(true);
    copy.querySelectorAll('[data-f]').forEach(el=>{
      el.textContent = fields[el.dataset.f] ?? '';
    });
    wrap.appendChild(copy);
  };
  const addBlankSpacer = ()=>{
    // Same fixed 140.5mm box as a real copy, just empty — pushes the
    // actual content down into the bottom half for "Bottom Only" prints
    // (e.g. onto a sheet that already has a copy sitting in the top half).
    // Its own class, not .chalan-copy — reusing that picked up the dashed
    // divider line (only ever removed via :last-child, which this spacer
    // never is), leaving a stray dashed line floating alone with nothing
    // around it in what's supposed to be a genuinely blank top half.
    const spacer = document.createElement('div');
    spacer.className = 'chalan-blank-spacer';
    wrap.appendChild(spacer);
  };
  // chalanPrintMode: 'top' (one copy, upper half) or 'bottom' (one copy,
  // lower half — an empty spacer of the same fixed height goes first so
  // the real copy lands in the second half).
  if(chalanPrintMode==='bottom'){ addBlankSpacer(); addCopy(); }
  else { addCopy(); } // 'top'
  document.getElementById('chalanPreviewBody').innerHTML = wrap.innerHTML;
  fitChalanPreview();
}


// Full-view preview: the A4 page (210mm ≈ 794px) is scaled to fit the preview
// area, exactly like the Rate Sheet / DP Allocation previews — so there is never
// any left-right sliding, on a phone or on a PC. Printing is unaffected (it uses
// its own document, not this on-screen zoom).
function fitChalanPreview(){
  const vp = document.getElementById('chalanPreviewViewport');
  const body = document.getElementById('chalanPreviewBody');
  if(!vp || !body || !vp.clientWidth) return;
  const natural = 794;                         // 210mm at 96dpi
  const avail = vp.clientWidth - 40;           // viewport has 20px padding each side
  body.style.zoom = Math.min(1, avail / natural);
}
(function(){
  const vp = document.getElementById('chalanPreviewViewport');
  if(vp && window.ResizeObserver) new ResizeObserver(fitChalanPreview).observe(vp);
  window.addEventListener('resize', fitChalanPreview);
})();

// Re-print pulls a previously-saved record straight from Chalan Records —
// no unit lookup needed since everything that was on the paper is already
// sitting in the saved fields.
window.reprintChalan = (id)=>{
  const c = chalanData.find(x=>x.id===id);
  if(!c){ toast('Chalan record not found.','err'); return; }
  pendingChalanRecord = null; // already saved — printing again must not create a duplicate
  renderChalanIntoWrappers({
    model:c.model, chassis:c.chassis, engine:c.engine, regNo:c.regNo,
    makeYear:c.makeYear, price:c.price, insAmount:c.priceAfterCom, insType:c.insType,
    chalanNo:c.chalanNo, deliveryDate:c.deliveryDate, custName:c.custName, address:c.address, contact:c.contact
  });
  const pModal = document.getElementById('chalanPreviewModal');
  pModal.classList.remove('hidden');
  pModal.classList.add('flex');
  window.setChalanPrintMode('top');
};

window.closeChalanPreview = ()=>{
  const pModal = document.getElementById('chalanPreviewModal');
  pModal.classList.add('hidden');
  pModal.classList.remove('flex');
};

// Printing the current page directly (relying on @media print to hide
// everything except the wrapper) turned out unreliable — especially on
// mobile browsers, "print everything except X" can silently come out
// blank if any sibling doesn't cooperate with being hidden. Opening the
// chalan content in its own dedicated window with its own minimal
// stylesheet sidesteps that completely: there's nothing else on the page
// for anything to go wrong with.
let isPrintingChalan = false;

let chalanPrintMode = 'top';

window.setChalanPrintMode = (mode)=>{
  chalanPrintMode = mode;
  document.getElementById('chalanModeTopBtn')?.classList.toggle('active', mode==='top');
  document.getElementById('chalanModeBottomBtn')?.classList.toggle('active', mode==='bottom');
  // Re-render the preview with the new mode — needs the same fields that
  // were last used, so a reprint or a toggle flip both regenerate from
  // the same data without the caller needing to pass it again.
  if(lastChalanFields) renderChalanIntoWrappers(lastChalanFields);
  const viewport = document.getElementById('chalanPreviewViewport');
  if(viewport) viewport.scrollTop = 0;
};

window.printChalanNow = async ()=>{
  if(isPrintingChalan) return; // guards against a fast double-tap saving two Chalan records
  const content = document.getElementById('chalanPrintWrapper').innerHTML;
  if(!content){ toast('Nothing to print — generate a preview first.','err'); return; }
  isPrintingChalan = true;

  // Open the print window FIRST, synchronously, before any `await`. Most
  // mobile browsers only treat window.open() as user-initiated if it runs
  // inside the click handler with nothing async ahead of it — once an
  // `await` (like the Firestore save below) has run, that permission is
  // gone and the browser silently blocks the popup, which is exactly what
  // showed up as a blank tab. Opening it first and filling it in after
  // sidesteps that completely.
  const win = window.open('', '_blank');
  if(!win){ toast('Pop-up blocked — allow pop-ups for this site to print.','err'); isPrintingChalan = false; return; }
  win.document.write('<!DOCTYPE html><html><head><title>Delivery Chalan</title></head><body style="font-family:sans-serif;color:#94a3b8;padding:40px;text-align:center;">Preparing your Chalan…</body></html>');
  win.document.close();

  // The actual commit point — a fresh Chalan only becomes a saved record
  // once Print is pressed, never just from previewing it.
  if(pendingChalanRecord){
    try{
      await addDoc(collection(db,'chalans'), { ...pendingChalanRecord, createdAt: new Date(), createdBy: currentUserName || '', createdByEmail: currentUserEmail || '' });
      logActivity('Chalan Generated', 'inventory', { model: pendingChalanRecord.model, chassis: pendingChalanRecord.chassis, customerName: pendingChalanRecord.custName });
    }catch(e){ console.error('Failed to save chalan record', e); }
    pendingChalanRecord = null;
  }

  if(win.closed){ toast('Print window was closed before it could load — please try again.','err'); isPrintingChalan = false; return; }
  win.document.open();
  win.document.write(buildChalanDocumentHtml(content));
  win.document.close();
  let printed = false;
  const doPrint = () => {
    if(printed) return;
    printed = true;
    win.focus();
    win.print();
    // Auto-return to the app after the print dialog is dismissed (whether
    // actually printed or cancelled) instead of leaving a spare tab open
    // that has to be closed by hand every single time.
    win.onafterprint = () => { try{ win.close(); }catch(e){} };
    // Not every mobile browser fires onafterprint reliably — a fallback
    // check a few seconds later closes the tab anyway if it's still just
    // sitting there idle after the print dialog would have appeared.
    setTimeout(() => { try{ if(!win.closed) win.close(); }catch(e){} }, 4000);
  };
  win.onload = doPrint;
  // Some mobile browsers fire onload before fonts/layout are fully
  // settled — a short fallback timer covers that without relying on
  // onload alone, guarded so it never double-fires the print dialog.
  setTimeout(() => { try { doPrint(); } catch(e){} }, 600);
  // Bring focus back to the main app tab right away so staff land back
  // where they were instead of being stuck looking at the print tab.
  window.focus();
  window.closeChalanPreview();
  isPrintingChalan = false;
};

// Shown right after a unit lands on Sold (or HH Hide, which is functionally
// the same thing) — the paperwork is usually needed at that exact moment,
// so offering it immediately beats making staff hunt for it in the kebab
// menu a few taps later.
async function maybePromptChalan(id, sourceCol){
  const wantsChalan = await showConfirm({
    title: 'Generate Delivery Chalan?',
    message: "This unit is now Sold. Generate the Delivery Chalan for it now?",
    okText: 'Yes, Generate',
    okColorClass: 'text-bajaj-blue hover:bg-blue-50',
    iconClass: 'fa-file-invoice', iconColor: '#0FA4AF', iconBg: '#DFF3F4'
  });
  if(wantsChalan) window.openChalanModal(id, sourceCol);
}
