/* ==========================================================================
   js/inventory/duplicate-resolver.js
   Duplicate Resolver — chassis/engine collision groups and cleanup
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   DUPLICATE RESOLVER — groups every chassis/engine collision (within a
   collection, or across Inventory <-> HH Inventory) and lets the person
   explicitly choose which copy(ies) to delete. Nothing is pre-selected,
   especially across-collection groups — deleting the wrong side there
   could wipe the one you actually meant to keep.
   ═══════════════════════════════════════════════════════════════════════ */
function computeAllDuplicateGroups(){
  const all = [
    ...invData.map(s=>({...s, __source:'inventory', __uid:'inventory:'+s.id})),
    ...hhInvData.map(s=>({...s, __source:'hh_inventory', __uid:'hh_inventory:'+s.id}))
  ];
  // Union-find so a chain of matches (A shares chassis with B, B shares
  // engine with C) merges into ONE group of {A,B,C} — the previous version
  // built separate overlapping groups per matching key, which could list
  // the same unit's checkbox more than once and made it easy to tick more
  // (or fewer) units than intended without realizing it.
  const parent = {};
  const find = (x)=>{ while(parent[x] && parent[x]!==x) x = parent[x]; return x; };
  const union = (a,b)=>{ const ra=find(a), rb=find(b); if(ra!==rb) parent[ra]=rb; };
  all.forEach(s=>{ parent[s.__uid] = s.__uid; });

  const byChassis = {}, byEngine = {};
  all.forEach(s=>{
    const c = normId(s.chassis), e = normId(s.engine);
    if(c) (byChassis[c] = byChassis[c]||[]).push(s.__uid);
    if(e) (byEngine[e] = byEngine[e]||[]).push(s.__uid);
  });
  [byChassis, byEngine].forEach(byKey=>{
    Object.values(byKey).forEach(uids=>{
      for(let i=1;i<uids.length;i++) union(uids[0], uids[i]);
    });
  });

  const groupsByRoot = {};
  all.forEach(s=>{
    const root = find(s.__uid);
    (groupsByRoot[root] = groupsByRoot[root]||[]).push(s);
  });
  return Object.values(groupsByRoot).filter(g=>g.length>1);
}

window.openDuplicateResolver = ()=>{
  const groups = computeAllDuplicateGroups();
  if(!groups.length){ toast('No duplicates found.'); return; }
  renderDuplicateResolver(groups);
  document.getElementById('duplicateResolveModal').classList.remove('hidden');
  document.getElementById('duplicateResolveModal').classList.add('flex');
};

window.closeDuplicateResolver = ()=>{
  document.getElementById('duplicateResolveModal').classList.add('hidden');
  document.getElementById('duplicateResolveModal').classList.remove('flex');
};

function renderDuplicateResolver(groups){
  const body = document.getElementById('duplicateResolveBody');
  body.innerHTML = groups.map((members)=>{
    const crossCollection = new Set(members.map(m=>m.__source)).size > 1;
    return `<div class="border ${crossCollection?'border-amber-200 bg-amber-50/40':'border-red-200 bg-red-50/40'} rounded-xl p-3 mb-3">
      <div class="text-xs font-bold ${crossCollection?'text-amber-600':'text-red-600'} mb-2 flex items-center gap-1.5">
        <i class="fas fa-triangle-exclamation"></i> ${crossCollection?'Cross-collection duplicate':'Duplicate'} — Chassis ${escapeHtml(members[0].chassis||'—')}${members[0].engine?` / Engine ${escapeHtml(members[0].engine)}`:''}
      </div>
      ${members.map(m=>{
        const badge = m.__source==='hh_inventory' ? `<span class="badge badge-amber"><i class="fas fa-tents"></i> HH Inventory</span>` : `<span class="badge badge-blue"><i class="fas fa-warehouse"></i> Inventory</span>`;
        return `<label class="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-white cursor-pointer">
          <input type="checkbox" class="dup-del-checkbox w-4 h-4 rounded border-slate-300 accent-red-500 flex-shrink-0" data-source="${m.__source}" data-id="${m.id}">
          ${badge}
          <span class="text-sm font-semibold text-slate-700 truncate">${escapeHtml(m.model||'—')}</span>
          <span class="text-xs text-slate-400 font-mono ml-auto flex-shrink-0">S.N ${m.sn||'—'}${escapeHtml(m.customerName?' · '+m.customerName:'')}</span>
        </label>`;
      }).join('')}
    </div>`;
  }).join('');
}

window.confirmDeleteDuplicates = async ()=>{
  const checked = [...document.querySelectorAll('.dup-del-checkbox:checked')];
  if(!checked.length){ toast('Tick at least one unit to delete.','warn'); return; }
  const invIds = checked.filter(c=>c.dataset.source==='inventory').map(c=>c.dataset.id);
  const hhIds = checked.filter(c=>c.dataset.source==='hh_inventory').map(c=>c.dataset.id);
  // Spell out exactly which units — not just a count — so it's obvious
  // before confirming if more (or fewer) got ticked than intended.
  const listLines = checked.map(c=>{
    const src = c.dataset.source;
    const unit = (src==='inventory' ? invData : hhInvData).find(x=>x.id===c.dataset.id);
    const label = src==='inventory' ? 'Inventory' : 'HH Inventory';
    return unit ? `S.N ${unit.sn||'—'} — ${escapeHtml(unit.model||'—')} (${label})` : `Unknown unit (${label})`;
  });
  const proceed = await showDangerousConfirm({
    title: `Delete ${checked.length} duplicate unit(s)?`,
    message: `<div style="max-height:180px;overflow-y:auto;margin:6px 0;padding:8px 10px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;font-size:12.5px;line-height:1.6;">${listLines.join('<br>')}</div>${invIds.length} from Inventory and ${hhIds.length} from HH Inventory will be moved to Trash (recoverable for 7 days). Whatever you didn't tick stays untouched.`,
    okText: 'Delete Selected', countdownSec: 4
  });
  if(!proceed) return;
  try{
    if(invIds.length){
      for(const id of invIds){ const t = invData.find(x=>x.id===id); if(t) await moveToTrash('inventory', id, t); }
      const chunks = []; for(let i=0;i<invIds.length;i+=400) chunks.push(invIds.slice(i,i+400));
      for(const chunk of chunks){ const batch = writeBatch(db); chunk.forEach(id=>batch.delete(doc(db,'inventory',id))); await batch.commit(); }
      logActivity('Duplicate Resolved', 'inventory', { model: `${invIds.length} unit(s)`, sn:'' });
    }
    if(hhIds.length){
      for(const id of hhIds){ const t = hhInvData.find(x=>x.id===id); if(t) await moveToTrash('hh_inventory', id, t); }
      const chunks = []; for(let i=0;i<hhIds.length;i+=400) chunks.push(hhIds.slice(i,i+400));
      for(const chunk of chunks){ const batch = writeBatch(db); chunk.forEach(id=>batch.delete(doc(db,'hh_inventory',id))); await batch.commit(); }
      logActivity('Duplicate Resolved', 'hh_inventory', { model: `${hhIds.length} unit(s)`, sn:'' });
    }
    toast(`${checked.length} duplicate unit(s) moved to Trash.${invIds.length?' Use "Fix Numbering" on Inventory to re-sequence S.N if needed.':''}`);
    closeDuplicateResolver();
  }catch(e){ toast('Delete failed: '+friendlyError(e),'err'); }
};
