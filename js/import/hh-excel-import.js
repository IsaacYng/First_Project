/* ==========================================================================
   js/import/hh-excel-import.js
   HH Inventory — Excel import
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── HH Inventory Bulk Import (same pattern as main Inventory + Event column) ─── */
let hhExcelParsedRows = [];

document.getElementById('hhExcelFileInput').addEventListener('change', function(e){
  const file = e.target.files[0];
  const importBtn = document.getElementById('hhImportExcelBtn');
  const label = document.getElementById('hhExcelFileLabel');
  const summary = document.getElementById('hhImportSummary');
  summary.classList.add('hidden');
  hhExcelParsedRows = [];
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
        model:   findCol(['modelname','model']),
        chassis: findCol(['chassis','vin']),
        engine:  findCol(['enginenumber','engine']),
        regNo:   findCol(['registrationnumber','regno','regd','registration']),
        makeYear: findCol(['makeyear','mfgyear','mfdyear','manufacturingyear','modelyear','mfd','year']),
        color:   findCol(['color','colour']),
        event:   findCol(['eventname','event','mela']),
        owner:   findCol(['owner','ownername'])
      };

      if(colIdx.model===-1 || colIdx.chassis===-1){
        toast('Could not find Model / Chassis columns in the header row.','err');
        return;
      }

      hhExcelParsedRows = aoa.slice(1).map(r=>{
        const ownerRaw = colIdx.owner!==-1 ? (r[colIdx.owner]||'').toString().trim() : '';
        let owner = 'hh', ownerName = ''; // Importing into HH Inventory specifically, so a blank Owner column should default to HH, not Dealer
        if(ownerRaw){
          if(/^hh$/i.test(ownerRaw)) owner = 'hh';
          else if(/^dealer$/i.test(ownerRaw)) owner = 'dealer';
          else { owner = 'other'; ownerName = ownerRaw; }
        }
        return {
          model:   colIdx.model!==-1   ? (r[colIdx.model]||'').toString().trim()   : '',
          chassis: colIdx.chassis!==-1 ? (r[colIdx.chassis]||'').toString().trim() : '',
          engine:  colIdx.engine!==-1  ? (r[colIdx.engine]||'').toString().trim()  : '',
          regNo:   colIdx.regNo!==-1   ? (r[colIdx.regNo]||'').toString().trim()   : '',
        makeYear: colIdx.makeYear!==-1 ? (r[colIdx.makeYear]||'').toString().trim() : '',
          color:   colIdx.color!==-1   ? (r[colIdx.color]||'').toString().trim()   : '',
          eventName: colIdx.event!==-1 ? (r[colIdx.event]||'').toString().trim()   : '',
          owner, ownerName
        };
      }).filter(r=>r.model || r.chassis || r.engine);

      if(!hhExcelParsedRows.length){ toast('No data rows found in file.','err'); return; }
      importBtn.disabled = false;
      toast(hhExcelParsedRows.length+' row(s) detected. Review & click Import.');
    }catch(err){
      toast('Could not read file: '+err.message,'err');
    }
  };
  reader.readAsArrayBuffer(file);
});

document.getElementById('hhDownloadTemplateBtn').addEventListener('click', ()=>{
  const wsData = [
    ['Model','Chassis','Engine','RegNo','Color','Event','Owner'],
    ['Pulsar N150','MD2A12EY000001','BSVI2024000001','BA2PA1234','Fiery Orange','Phidim Mela 2026','Dealer'],
    ['Pulsar NS200','MD2A12EY000002','BSVI2024000002','','Racing Red','Phidim Mela 2026','HH'],
    ['Discover 125','MD2A12EY000003','BSVI2024000003','','Ebony Black','Phidim Mela 2026','Ramesh Traders']
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!cols'] = [{wch:22},{wch:20},{wch:18},{wch:16},{wch:16},{wch:20},{wch:18}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'HH Inventory');
  XLSX.writeFile(wb, 'hh_inventory_import_template.xlsx');
});

document.getElementById('hhImportExcelBtn').addEventListener('click', async ()=>{
  if(!hhExcelParsedRows.length) return;
  const btn = document.getElementById('hhImportExcelBtn');
  const btnText = document.getElementById('hhImportExcelBtnText');
  btn.disabled = true;
  btnText.textContent = 'Importing…';

  let nextSn = await getAccurateNextSn('hh_inventory');
  const results = { success:[], failed:[] };
  const seenInBatch = [];
  let runningTotal = await getAccurateTotalInventoryCount(true);

  const __impTotal_hhExcelParsedRows = hhExcelParsedRows.length; let __impDone_hhExcelParsedRows = 0;
  for(const row of hhExcelParsedRows){
    __impDone_hhExcelParsedRows++; if(typeof btnText!=='undefined' && btnText) btnText.textContent = 'Importing '+__impDone_hhExcelParsedRows+'/'+__impTotal_hhExcelParsedRows+'…';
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
    const masterBike = findMasterBikeByName(modelCheck.value);
    row.model = masterBike ? masterBike.name : modelCheck.value;
    row.chassis = chassisCheck.value; row.engine = engineCheck.value; row.color = colorCheck.value;
    const myRaw = String(row.makeYear||'').trim();
    if(myRaw && !normalizeMakeYear(myRaw)){ results.failed.push({row, reason: escapeHtml('Make Year "'+myRaw+'" is not valid — use 2000 to '+currentMakeYear()+' (no future years)')}); continue; }
    const dupExisting = hhInvData.find(x=>normId(x.chassis)===normId(row.chassis) || normId(x.engine)===normId(row.engine));
    const dupInv = findInvCrossDuplicate(row.chassis, row.engine);
    const dupBatch = seenInBatch.find(r=>normId(r.chassis)===normId(row.chassis) || normId(r.engine)===normId(row.engine));
    if(dupExisting || dupInv || dupBatch){
      const reason = dupExisting ? `Duplicate — chassis/engine already exists (S.N ${dupExisting.sn||'—'})`
        : dupInv ? `Duplicate — chassis/engine already exists in main Inventory (S.N ${dupInv.sn||'—'})`
        : 'Duplicate — chassis/engine already exists (within this file)';
      results.failed.push({row, reason});
      continue;
    }
    try{
      await addDoc(collection(db,"hh_inventory"),{
        sn: nextSn,
        model: row.model,
        chassis: row.chassis,
        engine: row.engine,
        regNo: row.regNo || '',
        makeYear: normalizeMakeYear(row.makeYear) || currentMakeYear(),
        color: row.color,
        eventName: row.eventName || '',
        owner: row.owner || 'hh',
        ownerName: row.ownerName || '',
        status: 'Available',
        customerName: '',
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

  const summary = document.getElementById('hhImportSummary');
  const head = document.getElementById('hhImportSummaryHead');
  const body = document.getElementById('hhImportSummaryBody');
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
  hhExcelParsedRows = [];
  document.getElementById('hhExcelFileInput').value = '';
  document.getElementById('hhExcelFileLabel').textContent = 'Click to choose Excel / CSV file…';
});
