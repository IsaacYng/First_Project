/* ==========================================================================
   js/import/inventory-excel-import.js
   Inventory — Excel import
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Excel Bulk Import ─── */
let excelParsedRows = [];

document.getElementById('excelFileInput').addEventListener('change', function(e){
  const file = e.target.files[0];
  const importBtn = document.getElementById('importExcelBtn');
  const label = document.getElementById('excelFileLabel');
  const summary = document.getElementById('importSummary');
  summary.classList.add('hidden');
  excelParsedRows = [];
  importBtn.disabled = true;

  if(!file){ label.textContent='Click to choose Excel / CSV file…'; return; }
  label.textContent = file.name;

  const reader = new FileReader();
  reader.onload = function(evt){
    try{
      const data = new Uint8Array(evt.target.result);
      const wb = XLSX.read(data, {type:'array'});
      const sheet = wb.Sheets[wb.SheetNames[0]];
      // Read as raw array-of-arrays so we can fuzzy-match header names ourselves
      // (real-world files use headers like "model_name", "vin_chassis", "engine_number", "registration_number")
      const aoa = XLSX.utils.sheet_to_json(sheet, {header:1, defval:'', blankrows:false});
      if(!aoa.length){ toast('File appears empty.','err'); return; }

      const rawHeaders = aoa[0].map(h=>h.toString().trim().toLowerCase().replace(/[^a-z]/g,''));
      // Find the FIRST column index whose cleaned header contains one of the given keywords
      function findCol(keywords){
        for(let i=0;i<rawHeaders.length;i++){
          if(keywords.some(kw=>rawHeaders[i].includes(kw))) return i;
        }
        return -1;
      }
      const colIdx = {
        model:   findCol(['modelname','model']),
        chassis: findCol(['chassis','vin']),
        engine:  findCol(['enginenumber','engine']),
        regNo:   findCol(['registrationnumber','regno','regd','registration']),
        makeYear: findCol(['makeyear','mfgyear','mfdyear','manufacturingyear','modelyear','mfd','year']),
        color:   findCol(['color','colour'])
      };

      if(colIdx.model===-1 || colIdx.chassis===-1){
        toast('Could not find Model / Chassis columns in the header row.','err');
        return;
      }

      excelParsedRows = aoa.slice(1).map(r=>({
        model:   colIdx.model!==-1   ? (r[colIdx.model]||'').toString().trim()   : '',
        chassis: colIdx.chassis!==-1 ? (r[colIdx.chassis]||'').toString().trim() : '',
        engine:  colIdx.engine!==-1  ? (r[colIdx.engine]||'').toString().trim()  : '',
        regNo:   colIdx.regNo!==-1   ? (r[colIdx.regNo]||'').toString().trim()   : '',
        makeYear: colIdx.makeYear!==-1 ? (r[colIdx.makeYear]||'').toString().trim() : '',
        color:   colIdx.color!==-1   ? (r[colIdx.color]||'').toString().trim()   : ''
      })).filter(r=>r.model || r.chassis || r.engine); // drop fully blank rows

      if(!excelParsedRows.length){ toast('No data rows found in file.','err'); return; }
      importBtn.disabled = false;
      toast(excelParsedRows.length+' row(s) detected. Review & click Import.');
    }catch(err){
      toast('Could not read file: '+err.message,'err');
    }
  };
  reader.readAsArrayBuffer(file);
});

document.getElementById('downloadTemplateBtn').addEventListener('click', ()=>{
  const wsData = [
    ['Model','Chassis','Engine','RegNo','Color'],
    ['Pulsar N150','MD2A12EY000001','BSVI2024000001','BA2PA1234','Fiery Orange'],
    ['Pulsar NS200','MD2A12EY000002','BSVI2024000002','','Racing Red']
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Inventory');
  XLSX.writeFile(wb, 'inventory_import_template.xlsx');
});

document.getElementById('importExcelBtn').addEventListener('click', async ()=>{
  if(!excelParsedRows.length) return;
  const btn = document.getElementById('importExcelBtn');
  const btnText = document.getElementById('importExcelBtnText');
  btn.disabled = true;
  btnText.textContent = 'Importing…';

  // Start SN after current max SN in inventory — queried fresh from
  // Firestore so an import never collides with units beyond the loaded page.
  let nextSn = await getAccurateNextSn('inventory');

  const results = { success:[], failed:[] };
  const seenInBatch = []; // track chassis/engine already added within this same import run
  let runningTotal = await getAccurateTotalInventoryCount(true); // real Firestore count, not just what's paginated locally

  const __impTotal_excelParsedRows = excelParsedRows.length; let __impDone_excelParsedRows = 0;
  for(const row of excelParsedRows){
    __impDone_excelParsedRows++; if(typeof btnText!=='undefined' && btnText) btnText.textContent = 'Importing '+__impDone_excelParsedRows+'/'+__impTotal_excelParsedRows+'…';
    if(runningTotal >= MAX_TOTAL_INVENTORY_UNITS){
      results.failed.push({row, reason:`Storage full — ${MAX_TOTAL_INVENTORY_UNITS} unit combined limit reached`});
      continue;
    }
    if(!row.model || !row.chassis || !row.engine || !row.color){
      results.failed.push({row, reason:'Missing required field (Model/Chassis/Engine/Color)'});
      continue;
    }
    const chassisCheck = Validate.identifierCode(row.chassis, { label:'Chassis' });
    const engineCheck = Validate.identifierCode(row.engine, { label:'Engine' });
    const modelCheck = Validate.text(row.model, { label:'Model', max:80 });
    const colorCheck = Validate.text(row.color, { label:'Color', max:40 });
    const badField = [chassisCheck, engineCheck, modelCheck, colorCheck].find(c=>!c.ok);
    if(badField){ results.failed.push({row, reason: badField.error}); continue; }
    // Model is trusted as typed — no master-price-list cross-check. If a close
    // match does exist we still use its canonical spelling for consistency;
    // otherwise the Excel value is imported exactly as given.
    const masterBike = findMasterBikeByName(modelCheck.value);
    row.model = masterBike ? masterBike.name : modelCheck.value;
    row.chassis = chassisCheck.value; row.engine = engineCheck.value; row.color = colorCheck.value;
    const myRaw = String(row.makeYear||'').trim();
    if(myRaw && !normalizeMakeYear(myRaw)){ results.failed.push({row, reason: escapeHtml('Make Year "'+myRaw+'" is not valid — use 2000 to '+currentMakeYear()+' (no future years)')}); continue; }
    const dupExisting = findDuplicateUnit(row.chassis, row.engine);
    const dupHH = findHHCrossDuplicate(row.chassis, row.engine);
    const dupBatch = seenInBatch.find(r=>normId(r.chassis)===normId(row.chassis) || normId(r.engine)===normId(row.engine));
    if(dupExisting || dupHH || dupBatch){
      const reason = dupExisting ? `Duplicate — chassis/engine already exists (S.N ${dupExisting.sn||'—'})`
        : dupHH ? `Duplicate — chassis/engine already exists in HH Inventory (S.N ${dupHH.sn||'—'})`
        : 'Duplicate — chassis/engine already exists (within this file)';
      results.failed.push({row, reason});
      continue;
    }
    try{
      await addDoc(collection(db,"inventory"),{
        sn: nextSn,
        model: row.model,
        chassis: row.chassis,
        engine: row.engine,
        regNo: row.regNo || '',
        makeYear: normalizeMakeYear(row.makeYear) || currentMakeYear(),
        color: row.color,
        status: 'Available',
        customerName: '',
        area: 'Workshop',
        addedAt: new Date()
      });
      seenInBatch.push(row);
      results.success.push(row);
      nextSn++;
      runningTotal++;
    }catch(e){
      results.failed.push({row, reason:friendlyError(e)});
    }
  }

  // Render summary
  const summary = document.getElementById('importSummary');
  const head = document.getElementById('importSummaryHead');
  const body = document.getElementById('importSummaryBody');
  head.innerHTML = `<span class="text-emerald-600"><i class="fas fa-circle-check"></i> ${results.success.length} imported</span>` +
    (results.failed.length ? ` &nbsp;·&nbsp; <span class="text-red-500"><i class="fas fa-circle-xmark"></i> ${results.failed.length} failed</span>` : '');
  body.innerHTML = results.failed.map(f=>`
    <div class="px-4 py-2 flex items-center justify-between gap-3">
      <span class="text-slate-600 truncate">${escapeHtml(f.row.model || '(no model)')} — ${escapeHtml(f.row.chassis || '(no chassis)')}</span>
      <span class="text-red-500 font-medium whitespace-nowrap">${f.reason}</span>
    </div>`).join('') || `<div class="px-4 py-3 text-slate-400">All rows imported successfully.</div>`;
  summary.classList.remove('hidden');

  toast(`Import done: ${results.success.length} added, ${results.failed.length} failed`, results.failed.length ? 'err' : 'ok');

  btn.disabled = true;
  btnText.textContent = 'Import Rows';
  excelParsedRows = [];
  document.getElementById('excelFileInput').value = '';
  document.getElementById('excelFileLabel').textContent = 'Click to choose Excel / CSV file…';
});
