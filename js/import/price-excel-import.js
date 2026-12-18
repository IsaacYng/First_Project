/* ==========================================================================
   js/import/price-excel-import.js
   Price list — Excel import
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Excel Bulk Import (Master Price List — Model, Price, Insurance) ─── */
let priceExcelParsedRows = [];

document.getElementById('priceExcelFileInput').addEventListener('change', function(e){
  const file = e.target.files[0];
  const importBtn = document.getElementById('priceImportExcelBtn');
  const label = document.getElementById('priceExcelFileLabel');
  const summary = document.getElementById('priceImportSummary');
  summary.classList.add('hidden');
  priceExcelParsedRows = [];
  importBtn.disabled = true;

  if(!file){ label.textContent='Click to choose Excel / CSV file…'; return; }
  label.textContent = file.name;

  const reader = new FileReader();
  reader.onload = function(evt){
    try{
      const data = new Uint8Array(evt.target.result);
      const wb = XLSX.read(data, {type:'array'});
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const aoa = XLSX.utils.sheet_to_json(sheet, {header:1, defval:'', blankrows:false});
      if(!aoa.length){ toast('File appears empty.','err'); return; }

      const rawHeaders = aoa[0].map(h=>h.toString().trim().toLowerCase().replace(/[^a-z]/g,''));
      function findCol(keywords){
        for(let i=0;i<rawHeaders.length;i++){
          if(keywords.some(kw=>rawHeaders[i].includes(kw))) return i;
        }
        return -1;
      }
      const colIdx = {
        model:    findCol(['modelname','model']),
        category: findCol(['category']),
        price:    findCol(['price']),
        ins:      findCol(['insurancenormal','normalinsurance','insurance']),
        finIns:   findCol(['financeinsurance','financeins']),
        fpIns:    findCol(['firstpartyinsurance','firstparty','1stparty']),
        tpIns:    findCol(['thirdpartyinsurance','thirdparty','3rdparty']),
        img:      findCol(['imageurl','image'])
      };

      if(colIdx.model===-1 || colIdx.price===-1){
        toast('Could not find Model / Price columns in the header row.','err');
        return;
      }

      priceExcelParsedRows = aoa.slice(1).map(r=>({
        model:    colIdx.model!==-1    ? (r[colIdx.model]||'').toString().trim()    : '',
        category: colIdx.category!==-1 ? (r[colIdx.category]||'').toString().trim() : '',
        price:    colIdx.price!==-1    ? (r[colIdx.price]||'').toString().trim()    : '',
        ins:      colIdx.ins!==-1      ? (r[colIdx.ins]||'').toString().trim()      : '0',
        finIns:   colIdx.finIns!==-1   ? (r[colIdx.finIns]||'').toString().trim()   : '0',
        fpIns:    colIdx.fpIns!==-1    ? (r[colIdx.fpIns]||'').toString().trim()    : '0',
        tpIns:    colIdx.tpIns!==-1    ? (r[colIdx.tpIns]||'').toString().trim()    : '0',
        img:      colIdx.img!==-1      ? (r[colIdx.img]||'').toString().trim()      : ''
      })).filter(r=>r.model || r.price);

      if(!priceExcelParsedRows.length){ toast('No data rows found in file.','err'); return; }
      importBtn.disabled = false;
      toast(priceExcelParsedRows.length+' row(s) detected. Review & click Import.');
    }catch(err){
      toast('Could not read file: '+err.message,'err');
    }
  };
  reader.readAsArrayBuffer(file);
});

document.getElementById('priceDownloadTemplateBtn').addEventListener('click', ()=>{
  const wsData = [
    ['Model','Category','Price','Insurance','FinanceInsurance','FirstPartyInsurance','ThirdPartyInsurance','ImageURL'],
    ['Pulsar N150','Bike','280000','8500','3200','0','0','https://...image.jpg'],
    ['Chetak 3501','Scooter','215000','6000','2500','0','0','']
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Price List');
  XLSX.writeFile(wb, 'price_list_import_template.xlsx');
});

document.getElementById('priceImportExcelBtn').addEventListener('click', async ()=>{
  if(!priceExcelParsedRows.length) return;
  const btn = document.getElementById('priceImportExcelBtn');
  const btnText = document.getElementById('priceImportExcelBtnText');
  btn.disabled = true;
  btnText.textContent = 'Importing…';

  let nextSn = allMasterBikes.length ? Math.max(...allMasterBikes.map(x=>Number(x.sn)||0)) + 1 : 1;
  let runningModelCount = allMasterBikes.length;
  const results = { success:[], failed:[] };
  const seenInBatch = []; // track model names already added within this same import run

  const __impTotal_priceExcelParsedRows = priceExcelParsedRows.length; let __impDone_priceExcelParsedRows = 0;
  for(const row of priceExcelParsedRows){
    __impDone_priceExcelParsedRows++; if(typeof btnText!=='undefined' && btnText) btnText.textContent = 'Importing '+__impDone_priceExcelParsedRows+'/'+__impTotal_priceExcelParsedRows+'…';
    if(runningModelCount >= MAX_BIKES){
      results.failed.push({row, reason:`Model limit reached — capped at ${MAX_BIKES} models`});
      continue;
    }
    if(!row.model || !row.price){
      results.failed.push({row, reason:'Missing required field (Model/Price)'});
      continue;
    }
    const modelCheck = Validate.text(row.model, { label:'Model', max:80 });
    const priceCheck = Validate.positiveNumber(row.price, { label:'Price' });
    const insCheck = Validate.positiveNumber(row.ins||0, { label:'Insurance', allowZero:true });
    const finInsCheck = Validate.positiveNumber(row.finIns||0, { label:'Finance Insurance', allowZero:true });
    const fpInsCheck = Validate.positiveNumber(row.fpIns||0, { label:'1st Party Insurance', allowZero:true });
    const tpInsCheck = Validate.positiveNumber(row.tpIns||0, { label:'3rd Party Insurance', allowZero:true });
    const badField = [modelCheck, priceCheck, insCheck, finInsCheck, fpInsCheck, tpInsCheck].find(c=>!c.ok);
    if(badField){ results.failed.push({row, reason: badField.error}); continue; }
    if(row.img && !/^https?:\/\/.+/i.test(row.img)){ results.failed.push({row, reason:'Image URL must start with http:// or https://'}); continue; }

    // Category — matched case-insensitively against the categories already
    // set up on this page; falls back to the first available category
    // rather than rejecting the row outright, since a near-miss spelling
    // shouldn't block an otherwise-good price list row.
    const catMatch = financeCategories.find(c=>String(c.name||'').toLowerCase()===row.category.toLowerCase());
    const category = catMatch ? catMatch.name : (financeCategories[0]?.name || 'Bike');

    const modelNorm = normModelName(row.model);
    const dupExisting = allMasterBikes.find(b=>normModelName(b.name)===modelNorm);
    const dupBatch = seenInBatch.find(r=>normModelName(r.model)===modelNorm);
    if(dupExisting || dupBatch){
      results.failed.push({row, reason:'Duplicate — model already exists'+(dupExisting?` (S.N ${dupExisting.sn||'—'})`:' (within this file)')});
      continue;
    }

    try{
      await addDoc(collection(db,"bikes"),{
        sn: nextSn,
        name: modelCheck.value,
        category,
        price: priceCheck.value,
        Insurance: insCheck.value,
        financeInsurance: finInsCheck.value,
        firstPartyInsurance: fpInsCheck.value,
        thirdPartyInsurance: tpInsCheck.value,
        img: row.img || ''
      });
      seenInBatch.push(row);
      results.success.push(row);
      nextSn++;
      runningModelCount++;
    }catch(e){
      results.failed.push({row, reason:friendlyError(e)});
    }
  }

  const summary = document.getElementById('priceImportSummary');
  const head = document.getElementById('priceImportSummaryHead');
  const body = document.getElementById('priceImportSummaryBody');
  head.innerHTML = `<span class="text-emerald-600"><i class="fas fa-circle-check"></i> ${results.success.length} imported</span>` +
    (results.failed.length ? ` &nbsp;·&nbsp; <span class="text-red-500"><i class="fas fa-circle-xmark"></i> ${results.failed.length} failed</span>` : '');
  body.innerHTML = results.failed.map(f=>`
    <div class="px-4 py-2 flex items-center justify-between gap-3">
      <span class="text-slate-600 truncate">${escapeHtml(f.row.model || '(no model)')} — Price ${f.row.price || '(none)'}</span>
      <span class="text-red-500 font-medium whitespace-nowrap">${escapeHtml(f.reason)}</span>
    </div>`).join('') || `<div class="px-4 py-3 text-slate-400">All rows imported successfully.</div>`;
  summary.classList.remove('hidden');

  toast(`Import done: ${results.success.length} added, ${results.failed.length} failed`, results.failed.length ? 'err' : 'ok');

  btn.disabled = true;
  btnText.textContent = 'Import Rows';
  priceExcelParsedRows = [];
  document.getElementById('priceExcelFileInput').value = '';
  document.getElementById('priceExcelFileLabel').textContent = 'Click to choose Excel / CSV file…';
});
