/* ==========================================================================
   js/payments/payment-ledger-excel.js
   Payment Ledger — Excel import
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Payment Ledger Bulk Import (same pattern as Exchange Stock) ─── */
let plExcelParsedRows = [];

document.getElementById('plExcelFileInput').addEventListener('change', function(e){
  const file = e.target.files[0];
  const importBtn = document.getElementById('plImportExcelBtn');
  const label = document.getElementById('plExcelFileLabel');
  const summary = document.getElementById('plImportSummary');
  summary.classList.add('hidden');
  plExcelParsedRows = [];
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
        date:    findCol(['date']),
        mela:    findCol(['mela']),
        cash:    findCol(['cash']),
        fonePay: findCol(['fonepay','phonepay','fone']),
        cheque:  findCol(['cheque','check']),
        other:   findCol(['other']),
        remarks: findCol(['remarks','notes','note'])
      };

      if(colIdx.date===-1){
        toast('Could not find a Date column in the header row.','err');
        return;
      }

      function toIsoDate(v){
        if(v instanceof Date) return v.toISOString().slice(0,10);
        const s = (v||'').toString().trim();
        if(!s) return '';
        // Excel serial date number (rare when reading as string, but guard anyway)
        if(/^\d+(\.\d+)?$/.test(s) && Number(s) > 20000){
          const d = XLSX.SSF.parse_date_code(Number(s));
          if(d) return `${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`;
        }
        // DD/MM/YYYY or DD-MM-YYYY
        const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
        if(m) return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
        // Already YYYY-MM-DD
        if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
        return s;
      }

      plExcelParsedRows = aoa.slice(1).map(r=>({
        date:    colIdx.date!==-1    ? toIsoDate(r[colIdx.date])                    : '',
        mela:    colIdx.mela!==-1    ? (r[colIdx.mela]||'').toString().trim()       : '',
        cash:    colIdx.cash!==-1    ? Number(r[colIdx.cash])||0                    : 0,
        fonePay: colIdx.fonePay!==-1 ? Number(r[colIdx.fonePay])||0                 : 0,
        cheque:  colIdx.cheque!==-1  ? Number(r[colIdx.cheque])||0                  : 0,
        other:   colIdx.other!==-1   ? Number(r[colIdx.other])||0                   : 0,
        remarks: colIdx.remarks!==-1 ? (r[colIdx.remarks]||'').toString().trim()    : ''
      })).filter(r=>r.date);

      if(!plExcelParsedRows.length){ toast('No data rows found in file.','err'); return; }
      importBtn.disabled = false;
      toast(plExcelParsedRows.length+' row(s) detected. Review & click Import.');
    }catch(err){
      toast('Could not read file: '+err.message,'err');
    }
  };
  reader.readAsArrayBuffer(file);
});

document.getElementById('plDownloadTemplateBtn').addEventListener('click', ()=>{
  const wsData = [
    ['Date','Mela','Cash','FonePay','Cheque','Other','Remarks'],
    ['2083-05-14','Aathrai Mela 2083 Shrawan','50000','20000','0','0','Advance for 3 bikes'],
    ['2083-05-15','Showroom','15000','0','5000','0','']
  ];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  ws['!cols'] = [{wch:14},{wch:26},{wch:12},{wch:12},{wch:12},{wch:12},{wch:30}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Payment Ledger');
  XLSX.writeFile(wb, 'payment_ledger_import_template.xlsx');
});

document.getElementById('plImportExcelBtn').addEventListener('click', async ()=>{
  if(!plExcelParsedRows.length) return;
  const btn = document.getElementById('plImportExcelBtn');
  const btnText = document.getElementById('plImportExcelBtnText');
  btn.disabled = true;
  btnText.textContent = 'Importing…';

  const results = { success:[], failed:[] };

  const __impTotal_plExcelParsedRows = plExcelParsedRows.length; let __impDone_plExcelParsedRows = 0;
  for(const row of plExcelParsedRows){
    __impDone_plExcelParsedRows++; if(typeof btnText!=='undefined' && btnText) btnText.textContent = 'Importing '+__impDone_plExcelParsedRows+'/'+__impTotal_plExcelParsedRows+'…';
    if(!/^\d{4}-\d{2}-\d{2}$/.test(row.date)){
      results.failed.push({row, reason:'Invalid or unrecognized Date'});
      continue;
    }
    const melaCheck = Validate.text(row.mela, { min:0, label:'Mela', max:80 });
    if(!melaCheck.ok){ results.failed.push({row, reason: melaCheck.error}); continue; }
    if([row.cash,row.fonePay,row.cheque,row.other].some(v=>v<0)){
      results.failed.push({row, reason:'Amounts cannot be negative'});
      continue;
    }
    const total = row.cash+row.fonePay+row.cheque+row.other;
    if(total<=0){ results.failed.push({row, reason:'No payment amount (Cash/FonePay/Cheque/Other all zero)'}); continue; }
    const remarksCheck = Validate.text(row.remarks, { min:0, label:'Remarks', max:500 });
    if(!remarksCheck.ok){ results.failed.push({row, reason: remarksCheck.error}); continue; }
    try{
      await addDoc(collection(db,'payment_ledger'), {
        date: row.date, mela: melaCheck.value, cash: row.cash, fonePay: row.fonePay,
        cheque: row.cheque, other: row.other, total, remarks: remarksCheck.value, addedAt: new Date()
      });
      results.success.push(row);
    }catch(e){
      results.failed.push({row, reason:friendlyError(e)});
    }
  }

  const summary = document.getElementById('plImportSummary');
  const head = document.getElementById('plImportSummaryHead');
  const body = document.getElementById('plImportSummaryBody');
  head.innerHTML = `<span class="text-emerald-600"><i class="fas fa-circle-check"></i> ${results.success.length} imported</span>` +
    (results.failed.length ? ` &nbsp;·&nbsp; <span class="text-red-500"><i class="fas fa-circle-xmark"></i> ${results.failed.length} failed</span>` : '');
  body.innerHTML = results.failed.map(f=>`
    <div class="px-4 py-2 flex items-center justify-between gap-3">
      <span class="text-slate-600 truncate">${escapeHtml(f.row.date || '(no date)')} — ${escapeHtml(f.row.mela || '(no mela)')}</span>
      <span class="text-red-500 font-medium whitespace-nowrap">${f.reason}</span>
    </div>`).join('') || `<div class="px-4 py-3 text-slate-400">All rows imported successfully.</div>`;
  summary.classList.remove('hidden');

  toast(`Import done: ${results.success.length} added, ${results.failed.length} failed`, results.failed.length ? 'err' : 'ok');

  btn.disabled = true;
  btnText.textContent = 'Import Rows';
  plExcelParsedRows = [];
  document.getElementById('plExcelFileInput').value = '';
  document.getElementById('plExcelFileLabel').textContent = 'Click to choose Excel / CSV file…';
});
