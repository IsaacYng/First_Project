/* ==========================================================================
   js/exchange/exchange-excel.js
   Exchange Stock — Excel import
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Exchange Stock Bulk Import (same pattern as Inventory/HH Inventory) ─── */
let exExcelParsedRows = [];

document.getElementById('exExcelFileInput').addEventListener('change', function(e){
  const file = e.target.files[0];
  const importBtn = document.getElementById('exImportExcelBtn');
  const label = document.getElementById('exExcelFileLabel');
  const summary = document.getElementById('exImportSummary');
  summary.classList.add('hidden');
  exExcelParsedRows = [];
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
        model:      findCol(['modelname','model']),
        makeYear:   findCol(['makeyear','year']),
        regNo:      findCol(['registrationnumber','regno','regd','registration']),
        valuation:  findCol(['valuation','value','price']),
        additionalValuation: findCol(['additionalvaluation','lessadditionalvaluation','additional']),
        blueBook:   findCol(['bluebook']),
        key:        findCol(['key']),
        file:       findCol(['file']),
        customer:   findCol(['customername','customer']),
        contact:    findCol(['contact','contactno','phone','mobile']),
        passArea:   findCol(['passarea']),
        mela:       findCol(['mela']),
        sendTo:     findCol(['sendto','destination']),
        remarks:    findCol(['remarks','notes','note'])
      };

      if(colIdx.model===-1 || colIdx.regNo===-1){
        toast('Could not find Model / RegNo columns in the header row.','err');
        return;
      }

      function parseYesNo(v){
        const s = (v||'').toString().trim().toLowerCase();
        return (s==='no' || s==='n' || s==='0' || s==='false') ? 'no' : 'yes';
      }

      exExcelParsedRows = aoa.slice(1).map(r=>({
        model:      colIdx.model!==-1     ? (r[colIdx.model]||'').toString().trim()     : '',
        makeYear:   colIdx.makeYear!==-1  ? (r[colIdx.makeYear]||'').toString().trim()  : '',
        regNo:      colIdx.regNo!==-1     ? (r[colIdx.regNo]||'').toString().trim()     : '',
        valuation:  colIdx.valuation!==-1 ? Number(r[colIdx.valuation])||0              : 0,
        additionalValuation: colIdx.additionalValuation!==-1 ? Number(r[colIdx.additionalValuation])||0 : 0,
        blueBook:   colIdx.blueBook!==-1  ? parseYesNo(r[colIdx.blueBook])              : 'yes',
        key:        colIdx.key!==-1       ? parseYesNo(r[colIdx.key])                   : 'yes',
        file:       colIdx.file!==-1      ? parseYesNo(r[colIdx.file])                  : 'yes',
        customerName: colIdx.customer!==-1 ? (r[colIdx.customer]||'').toString().trim() : '',
        contact:    colIdx.contact!==-1   ? (r[colIdx.contact]||'').toString().trim()   : '',
        passArea:   colIdx.passArea!==-1  ? (r[colIdx.passArea]||'').toString().trim()  : '',
        mela:       colIdx.mela!==-1      ? (r[colIdx.mela]||'').toString().trim()      : '',
        sendTo:     colIdx.sendTo!==-1    ? (r[colIdx.sendTo]||'').toString().trim() || 'Bikers Phidim' : 'Bikers Phidim',
        remarks:    colIdx.remarks!==-1   ? (r[colIdx.remarks]||'').toString().trim()   : ''
      })).filter(r=>r.model || r.regNo);

      if(!exExcelParsedRows.length){ toast('No data rows found in file.','err'); return; }
      importBtn.disabled = false;
      toast(exExcelParsedRows.length+' row(s) detected. Review & click Import.');
    }catch(err){
      toast('Could not read file: '+err.message,'err');
    }
  };
  reader.readAsArrayBuffer(file);
});

document.getElementById('exDownloadTemplateBtn').addEventListener('click', ()=>{
  const wsData = [
    ['Model','MakeYear','RegNo','Valuation','AdditionalValuation','BlueBook','Key','File','Customer','Contact','PassArea','Mela','SendTo','Remarks'],
    ['Honda Shine 125','2019','Koshi Pra-02-061Pa0675','85000','5000','Yes','Yes','No','Santosh Gahatraj Kami','98XXXXXXXX','KTM','Aathrai Mela 2083 Shrawan','Showroom','Minor scratch on tank'],
    ['TVS Apache 160','2018','Koshi Pra-02-061Pa0680','72000','0','No','Yes','Yes','','','','','Workshop','']
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!cols'] = [{wch:22},{wch:10},{wch:18},{wch:12},{wch:16},{wch:10},{wch:8},{wch:8},{wch:22},{wch:14},{wch:10},{wch:24},{wch:16},{wch:30}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Exchange Stock');
  XLSX.writeFile(wb, 'exchange_stock_import_template.xlsx');
});

document.getElementById('exImportExcelBtn').addEventListener('click', async ()=>{
  if(!exExcelParsedRows.length) return;
  const btn = document.getElementById('exImportExcelBtn');
  const btnText = document.getElementById('exImportExcelBtnText');
  btn.disabled = true;
  btnText.textContent = 'Importing…';

  let nextSn = await getAccurateNextSn('exchange_stock');
  const results = { success:[], failed:[] };
  let runningTotal = await getAccurateCombinedExchangeCount(true); // real Firestore count (Mela + Showroom combined), not just what's paginated locally

  const __impTotal_exExcelParsedRows = exExcelParsedRows.length; let __impDone_exExcelParsedRows = 0;
  for(const row of exExcelParsedRows){
    __impDone_exExcelParsedRows++; if(typeof btnText!=='undefined' && btnText) btnText.textContent = 'Importing '+__impDone_exExcelParsedRows+'/'+__impTotal_exExcelParsedRows+'…';
    if(runningTotal >= MAX_EXCHANGE_STOCK){
      results.failed.push({row, reason:`Storage full — ${MAX_EXCHANGE_STOCK} unit limit reached (Mela + Showroom combined)`});
      continue;
    }
    if(!row.model || !row.makeYear || !row.regNo || !row.valuation){
      results.failed.push({row, reason:'Missing required field (Model/MakeYear/RegNo/Valuation)'});
      continue;
    }
    const modelCheck = Validate.text(row.model, { label:'Model', max:80 });
    const yearCheck = Validate.text(row.makeYear, { label:'Make Year', max:10 });
    const regNoCheck = Validate.text(row.regNo, { label:'Reg No', max:40 });
    const badField = [modelCheck, yearCheck, regNoCheck].find(c=>!c.ok);
    if(badField){ results.failed.push({row, reason: badField.error}); continue; }
    if(isNaN(row.valuation) || row.valuation<0){ results.failed.push({row, reason:'Invalid Valuation amount'}); continue; }
    if(row.additionalValuation > row.valuation){ results.failed.push({row, reason:'Additional Valuation exceeds Valuation'}); continue; }
    try{
      await addDoc(collection(db,'exchange_stock'), {
        sn: nextSn,
        model: modelCheck.value, makeYear: yearCheck.value, regNo: regNoCheck.value,
        valuation: row.valuation, additionalValuation: row.additionalValuation||0, payableAmount: row.valuation-(row.additionalValuation||0),
        blueBook: row.blueBook, key: row.key, file: row.file,
        customerName: row.customerName || '', contact: row.contact || '', passArea: row.passArea || '', mela: row.mela || '', sendTo: row.sendTo || 'Bikers Phidim', remarks: row.remarks || '',
        status: 'In Stock', addedAt: new Date()
      });
      results.success.push(row);
      nextSn++;
      runningTotal++;
    }catch(e){
      results.failed.push({row, reason:friendlyError(e)});
    }
  }

  const summary = document.getElementById('exImportSummary');
  const head = document.getElementById('exImportSummaryHead');
  const body = document.getElementById('exImportSummaryBody');
  head.innerHTML = `<span class="text-emerald-600"><i class="fas fa-circle-check"></i> ${results.success.length} imported</span>` +
    (results.failed.length ? ` &nbsp;·&nbsp; <span class="text-red-500"><i class="fas fa-circle-xmark"></i> ${results.failed.length} failed</span>` : '');
  body.innerHTML = results.failed.map(f=>`
    <div class="px-4 py-2 flex items-center justify-between gap-3">
      <span class="text-slate-600 truncate">${escapeHtml(f.row.model || '(no model)')} — ${escapeHtml(f.row.regNo || '(no reg no)')}</span>
      <span class="text-red-500 font-medium whitespace-nowrap">${f.reason}</span>
    </div>`).join('') || `<div class="px-4 py-3 text-slate-400">All rows imported successfully.</div>`;
  summary.classList.remove('hidden');

  toast(`Import done: ${results.success.length} added, ${results.failed.length} failed`, results.failed.length ? 'err' : 'ok');

  btn.disabled = true;
  btnText.textContent = 'Import Rows';
  exExcelParsedRows = [];
  document.getElementById('exExcelFileInput').value = '';
  document.getElementById('exExcelFileLabel').textContent = 'Click to choose Excel / CSV file…';
});
