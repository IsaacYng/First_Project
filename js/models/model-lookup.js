/* ==========================================================================
   js/models/model-lookup.js
   Model-name normalisation and master-bike lookup
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

function normId(v){ return (v||'').toString().trim().toUpperCase().replace(/\s+/g,''); }

function normModelName(v){
  return (v||'').toString().trim().toLowerCase()
    .replace(/[^a-z0-9]+/g,' ')       // punctuation/symbols -> space
    // Inventory names and Master Price List names often differ only in
    // spacing/formatting — "Pulsar150" vs "Pulsar 150", "150CC" vs "150 CC".
    // Without splitting these boundaries, two entries for the exact same
    // model+CC fail to match just because one was typed without a space.
    .replace(/([a-z])(\d)/g,'$1 $2')  // letter→digit boundary: pulsar150 -> pulsar 150
    .replace(/(\d)([a-z])/g,'$1 $2')  // digit→letter boundary: 150cc -> 150 cc
    .replace(/\s+/g,' ').trim();
}

function findMasterBikeByName(name){
  const target = normModelName(name);
  if(!target) return null;
  // 0) Alias check first — an explicitly-confirmed alias (Model Aliases
  // page) represents a deliberate human correction, so it should always
  // win over guessing by fuzzy text similarity. Without this, a unit
  // whose alias was just confirmed would still fail to save/re-save with
  // "Model not found", since the raw typed text still doesn't textually
  // resemble the master name it's mapped to.
  const aliasHit = modelAliasesData.find(a => normModelName(a.alias) === target);
  if(aliasHit){
    const viaAlias = allMasterBikes.find(b => normModelName(b.name) === normModelName(aliasHit.canonical));
    if(viaAlias) return viaAlias;
  }
  // 1) Exact match (case/space/punctuation-insensitive) — preferred.
  const exact = allMasterBikes.find(b => normModelName(b.name) === target);
  if(exact) return exact;
  // 2) Lenient fallback: score how well the SHORTER side is covered by the
  // longer one (not the max of the two), so short names like "Chetak 3501"
  // vs a longer master entry "Chetak 3501 Electric" still match confidently
  // instead of being unfairly penalized for the length difference.
  const targetWords = target.split(' ');
  let bestMatch = null, bestScore = 0;
  allMasterBikes.forEach(b=>{
    const bWords = normModelName(b.name).split(' ');
    // Anchor check relaxed to "appears somewhere", not strictly position 0 —
    // handles a brand prefix on one side ("Bajaj Pulsar 150" vs "Pulsar 150")
    // or the base name/number simply written in a different order.
    if(!bWords.includes(targetWords[0]) && !targetWords.includes(bWords[0])) return;
    const bSet = new Set(bWords);
    const overlap = targetWords.filter(w=>bSet.has(w)).length;
    const coverageOfTarget = overlap / targetWords.length; // how much of what was typed is recognized
    const coverageOfMaster = overlap / bWords.length;       // how much of the master entry is covered
    const score = Math.max(coverageOfTarget, coverageOfMaster);
    if(score >= 0.6 && score > bestScore){
      bestScore = score; bestMatch = b;
    }
  });
  return bestMatch;
}
