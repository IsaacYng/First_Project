/* ==========================================================================
   js/models/model-aliases.js
   Model aliases and mismatch detection page
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   MODEL ALIASES — the same bike often gets typed differently across
   records ("150 SD" vs "150 DTS-i"), which silently breaks any lookup by
   exact name (price/insurance on a Chalan, etc.). This lets a Master ID
   declare "these are the same bike" once, and every lookup through
   resolveModelName() honours it from then on. Unmatched names get
   auto-flagged for review instead of failing quietly.
   ═══════════════════════════════════════════════════════════════════════ */
let modelAliasesData = [];

let modelAliasesUnsub = null;

let modelMismatches = [];

function loadModelAliases(){
  if(modelAliasesUnsub) modelAliasesUnsub();
  modelAliasesUnsub = onSnapshot(collection(db,"model_aliases"), snap=>{
    modelAliasesData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markPageReady('pg_aliases', ()=>{ if(document.getElementById('secModelAliases')?.classList.contains('active')) renderModelAliasesPage(); });
    computeModelMismatches();
    if(document.getElementById('secStorage')?.classList.contains('active')) updateStorageOverview();
  }, err=>console.error('model_aliases listener failed', err));
}

function normalizeModelForCompare(name){
  return String(name||'').toLowerCase().replace(/[^a-z0-9]/g,'');
}

// The one function anything doing a by-name bike lookup should call
// instead of comparing raw strings directly — folds in whatever aliases
// are on file so "150 SD" and "150 DTS-i" (or however it got typed) both
// resolve to the same Master Price List entry.
function resolveModelName(rawName){
  if(!rawName) return rawName;
  const norm = rawName.trim().toLowerCase();
  const hit = modelAliasesData.find(a => (a.alias||'').trim().toLowerCase() === norm);
  return hit ? hit.canonical : rawName;
}

// Scans whatever Inventory/HH Inventory pages are currently loaded (same
// practical limit as the existing duplicate-detection check elsewhere) for
// model names that don't exactly match the Master Price List and don't
// already have an alias — each gets a same-page "does this look like X?"
// suggestion via loose normalized comparison, or a manual pick if nothing
// looks close.
function computeModelMismatches(){
  const masterNames = allMasterBikes.map(b=>b.name);
  const masterSet = new Set(masterNames);
  const aliasSet = new Set(modelAliasesData.map(a=>(a.alias||'').trim().toLowerCase()));
  const allUnits = [...invData, ...hhInvData];
  const seen = new Set();
  const mismatches = [];
  for(const u of allUnits){
    const raw = (u.model||'').trim();
    if(!raw || seen.has(raw)) continue;
    seen.add(raw);
    if(masterSet.has(raw)) continue;
    if(aliasSet.has(raw.toLowerCase())) continue;
    const normRaw = normalizeModelForCompare(raw);
    let suggestion = null;
    if(normRaw){
      for(const mn of masterNames){
        const normM = normalizeModelForCompare(mn);
        if(normM && (normM===normRaw || normM.includes(normRaw) || normRaw.includes(normM))){
          suggestion = mn; break;
        }
      }
    }
    mismatches.push({ rawModel: raw, suggestion });
  }
  modelMismatches = mismatches;
  const navCount = document.getElementById('modelMismatchNavCount');
  if(navCount){
    if(mismatches.length){ navCount.textContent = mismatches.length; navCount.classList.remove('hidden'); }
    else navCount.classList.add('hidden');
  }
  if(document.getElementById('secModelAliases')?.classList.contains('active')) renderModelAliasesPage();
  if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
}

let modelMismatchFilter = 'all';

window.setModelMismatchFilter = (f)=>{
  modelMismatchFilter = f;
  document.querySelectorAll('.model-mismatch-tab').forEach(t=>t.classList.toggle('active', t.dataset.filter===f));
  renderModelAliasesPage();
};

let aliasSearchTerm = '';

window.setAliasSearch = (v)=>{
  aliasSearchTerm = v.trim().toLowerCase();
  renderModelAliasesPage();
};

function renderModelAliasesPage(){
  if(!isPageReady('pg_aliases')){ renderCardSkeleton('aliasesListWrap', 4); ensurePageReadyTimeout('pg_aliases', renderModelAliasesPage); return; }
  const suggestedCount = modelMismatches.filter(m=>m.suggestion).length;
  const reviewCount = modelMismatches.length - suggestedCount;

  // Summary strip — leads with the numbers that answer "is anything wrong
  // right now", instead of making them count rows to find out.
  const aliasNames = new Set(modelAliasesData.map(a=>normModelName(a.alias)));
  const correctedUnits = [...invData, ...hhInvData].filter(u=>aliasNames.has(normModelName(u.model))).length;
  const setStat = (id, val)=>{ const el = document.getElementById(id); if(el) el.textContent = val; };
  setStat('aliasStatUnmatched', modelMismatches.length);
  setStat('aliasStatSaved', modelAliasesData.length);
  setStat('aliasStatUnits', correctedUnits);
  const setBadge = (id, n)=>{
    const el = document.getElementById(id);
    if(!el) return;
    el.textContent = n ? String(n) : '';
    el.classList.toggle('hidden', !n);
  };
  setBadge('mmCountAll', modelMismatches.length);
  setBadge('mmCountSuggested', suggestedCount);
  setBadge('mmCountReview', reviewCount);

  const banner = document.getElementById('modelMismatchList');
  if(banner){
    const visible = modelMismatchFilter==='all' ? modelMismatches
      : modelMismatchFilter==='suggested' ? modelMismatches.filter(m=>m.suggestion)
      : modelMismatches.filter(m=>!m.suggestion);
    if(!visible.length){
      banner.innerHTML = `<div class="text-center py-8 text-slate-400"><i class="fas fa-circle-check text-2xl opacity-40 block mb-2"></i><p class="text-sm">${modelMismatches.length ? 'Nothing in this filter.' : 'No unmatched model names right now — nice and clean.'}</p></div>`;
    } else {
      banner.innerHTML = visible.map(m=>`
        <div class="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-50 last:border-0 flex-wrap">
          <div class="min-w-0 flex items-center gap-2.5">
            <i class="fas ${m.suggestion?'fa-wand-magic-sparkles text-bajaj-blue':'fa-magnifying-glass text-amber-500'} text-xs flex-shrink-0"></i>
            <div>
              <div class="text-sm font-bold text-slate-800">${escapeHtml(m.rawModel)}</div>
              ${m.suggestion ? `<div class="text-xs text-slate-500">Looks like it might be <b class="text-slate-700">${escapeHtml(m.suggestion)}</b>?</div>` : `<div class="text-xs text-amber-600">No close match found — pick the right model below.</div>`}
            </div>
          </div>
          <div class="flex items-center gap-2 flex-shrink-0">
            ${m.suggestion ? `<button onclick="window.confirmModelAlias('${escapeJsAttr(m.rawModel)}','${escapeJsAttr(m.suggestion)}')" class="px-3 py-1.5 bg-bajaj-blue text-white text-xs font-bold rounded-lg hover:bg-bajaj-blueDark transition-all">Yes, same bike</button>` : ''}
            <button onclick="window.openAliasFormFor('${escapeJsAttr(m.rawModel)}')" class="px-3 py-1.5 border-2 border-slate-200 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-100 transition-all">Pick model</button>
          </div>
        </div>
      `).join('');
    }
  }

  const canonicalSelect = document.getElementById('aliasCanonicalSelect');
  if(canonicalSelect){
    const cur = canonicalSelect.value;
    canonicalSelect.innerHTML = '<option value="">Select a model…</option>' +
      allMasterBikes.map(b=>`<option value="${escapeHtml(b.name)}">${escapeHtml(b.name)}</option>`).join('');
    if(cur) canonicalSelect.value = cur;
  }

  const countEl = document.getElementById('aliasCount');
  if(countEl) countEl.textContent = String(modelAliasesData.length);
  const wrap = document.getElementById('aliasesListWrap');
  if(wrap){
    const q = aliasSearchTerm;
    const visibleAliases = !q ? modelAliasesData : modelAliasesData.filter(a=>
      String(a.alias||'').toLowerCase().includes(q) || String(a.canonical||'').toLowerCase().includes(q));
    if(!visibleAliases.length){
      wrap.innerHTML = `<div class="col-span-full py-12 text-center text-slate-400"><i class="fas fa-code-compare text-3xl opacity-25 block mb-2"></i><p class="text-sm">${modelAliasesData.length ? 'No matching aliases.' : 'No aliases set up yet.'}</p></div>`;
      return;
    }
    wrap.innerHTML = visibleAliases.map(a=>`
      <div class="yng-card-shell p-4">
        <div class="flex items-start justify-between gap-2 mb-3">
          <div class="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0" style="background:#EFF6FF">
            <i class="fas fa-code-compare text-lg" style="color:#0FA4AF"></i>
          </div>
          <button type="button" class="kebab-btn flex-shrink-0" onclick="window._toggleKebab(this,'model_aliases','${a.id}')" aria-label="Alias actions"><i class="fas fa-ellipsis-vertical"></i></button>
        </div>
        <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-0.5">Typed As</div>
        <div class="font-bold text-slate-800 text-sm leading-snug mb-2 truncate" title="${escapeHtml(a.alias)}">${escapeHtml(a.alias)}</div>
        <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-0.5">Actually Means</div>
        <div class="text-sm text-slate-600 leading-snug truncate" title="${escapeHtml(a.canonical)}">${escapeHtml(a.canonical)}</div>
      </div>
    `).join('');
  }
}

let currentEditAliasId = null;

// Builds the "Typed As" dropdown fresh from whatever model names actually
// exist on Inventory/HH Inventory units right now — so picking one is
// guaranteed to be a real, currently-in-use spelling instead of whatever
// someone free-typed (and possibly mistyped a second time).
function populateAliasRawOptions(preserveValue){
  const select = document.getElementById('aliasRawInput');
  if(!select) return;
  const names = new Set();
  [...invData, ...hhInvData].forEach(u=>{ const m = (u.model||'').trim(); if(m) names.add(m); });
  if(preserveValue) names.add(preserveValue);
  const sorted = [...names].sort((a,b)=>a.localeCompare(b));
  select.innerHTML = '<option value="">Select a model name from Inventory…</option>' +
    sorted.map(n=>`<option value="${escapeJsAttr(n)}">${escapeHtml(n)}</option>`).join('');
}

window.openAliasFormModal = (id)=>{
  currentEditAliasId = id || null;
  if(id){
    const a = modelAliasesData.find(x=>x.id===id);
    if(!a) return;
    document.getElementById('aliasFormTitle').textContent = 'Edit Alias';
    populateAliasRawOptions(a.alias || '');
    document.getElementById('aliasRawInput').value = a.alias || '';
    document.getElementById('aliasRawInput')?._csSync?.();
    document.getElementById('aliasCanonicalSelect').value = a.canonical || '';
    document.getElementById('aliasCanonicalSelect')?._csSync?.();
    document.getElementById('cancelAliasBtn').classList.remove('hidden');
    document.getElementById('cancelAliasBtn').classList.add('flex');
  } else {
    document.getElementById('aliasFormTitle').textContent = 'Add Alias';
    populateAliasRawOptions();
    document.getElementById('aliasRawInput').value = '';
    document.getElementById('aliasRawInput')?._csSync?.();
    document.getElementById('aliasCanonicalSelect').value = '';
    document.getElementById('aliasCanonicalSelect')?._csSync?.();
    document.getElementById('cancelAliasBtn').classList.add('hidden');
  }
  document.getElementById('aliasFormModal').classList.add('open');
};

window.closeAliasFormModal = ()=>{
  currentEditAliasId = null;
  document.getElementById('aliasFormModal').classList.remove('open');
};

// Pre-fills and opens the modal for a flagged unmatched name, rather than
// just dropping a value into a field the person then has to go find.
window.openAliasFormFor = (rawModel)=>{
  window.openAliasFormModal();
  populateAliasRawOptions(rawModel);
  document.getElementById('aliasRawInput').value = rawModel;
  document.getElementById('aliasRawInput')?._csSync?.();
};

// The one-tap "Yes, same bike" on an auto-suggested match — skips the
// modal entirely since there's nothing left to fill in.
// Confirming/adding an alias only recorded the alias/translation itself —
// it never touched the Inventory/HH Inventory documents that actually
// carry the mismatched spelling. That's the gap: the alias existed, but
// existing units kept showing the raw typed-in name instead of the
// canonical one. This retroactively renames every matching unit's `model`
// field so the fix is immediately visible, not just recorded for future
// matching.
async function applyAliasToExistingUnits(alias, canonical){
  if(!alias || !canonical || alias===canonical) return 0;
  const invMatches = invData.filter(u=>(u.model||'').trim()===alias).map(u=>({id:u.id, col:'inventory'}));
  const hhMatches = hhInvData.filter(u=>(u.model||'').trim()===alias).map(u=>({id:u.id, col:'hh_inventory'}));
  const all = [...invMatches, ...hhMatches];
  if(!all.length) return 0;
  try{
    const chunks = [];
    for(let i=0;i<all.length;i+=400) chunks.push(all.slice(i,i+400));
    for(const chunk of chunks){
      const batch = writeBatch(db);
      chunk.forEach(u=>batch.update(doc(db,u.col,u.id),{model:canonical}));
      await batch.commit();
    }
    return all.length;
  }catch(e){
    console.error('applyAliasToExistingUnits failed', e);
    return 0;
  }
}

window.confirmModelAlias = async (alias, canonical)=>{
  if(modelAliasesData.length >= MAX_MODEL_ALIASES){
    showLimitExceededModal('Model Alias Limit Reached', `Model Aliases are capped at ${MAX_MODEL_ALIASES}. Remove one first, or reach out below to have the limit raised.`);
    return;
  }
  try{
    await addDoc(collection(db,'model_aliases'), { alias, canonical, createdAt: new Date() });
    logActivity('Added', 'model_aliases', { model: `${alias} → ${canonical}` });
    const renamed = await applyAliasToExistingUnits(alias, canonical);
    toast(renamed ? `"${alias}" → "${canonical}" confirmed — ${renamed} existing unit(s) updated.` : `"${alias}" will now match "${canonical}".`);
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.addModelAlias = async ()=>{
  const alias = document.getElementById('aliasRawInput').value.trim();
  const canonical = document.getElementById('aliasCanonicalSelect').value;
  if(!alias || !canonical){ toast('Fill in both fields.','err'); return; }
  try{
    if(currentEditAliasId){
      await updateDoc(doc(db,'model_aliases',currentEditAliasId), { alias, canonical });
      logActivity('Updated', 'model_aliases', { model: `${alias} → ${canonical}` });
      const renamed = await applyAliasToExistingUnits(alias, canonical);
      toast(renamed ? `Alias updated — ${renamed} existing unit(s) updated.` : 'Alias updated.');
    } else {
      if(modelAliasesData.length >= MAX_MODEL_ALIASES){
        showLimitExceededModal('Model Alias Limit Reached', `Model Aliases are capped at ${MAX_MODEL_ALIASES}. Remove one first, or reach out below to have the limit raised.`);
        return;
      }
      await addDoc(collection(db,'model_aliases'), { alias, canonical, createdAt: new Date() });
      logActivity('Added', 'model_aliases', { model: `${alias} → ${canonical}` });
      const renamed = await applyAliasToExistingUnits(alias, canonical);
      toast(renamed ? `"${alias}" → "${canonical}" confirmed — ${renamed} existing unit(s) updated.` : `"${alias}" will now match "${canonical}".`);
    }
    window.closeAliasFormModal();
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window._deleteModelAlias = async (id)=>{
  const ok = await showDangerousConfirm({
    title: 'Remove this alias?',
    message: "That model spelling will stop auto-matching until a new alias is added for it.",
    okText: 'Remove', countdownSec: 3
  });
  if(!ok) return;
  try{
    await deleteDoc(doc(db,'model_aliases',id));
    toast('Alias removed.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};
