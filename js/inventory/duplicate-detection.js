/* ==========================================================================
   js/inventory/duplicate-detection.js
   Chassis / engine duplicate detection helpers
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

function findDuplicateUnit(chassis, engine, excludeId=null){
  const c = normId(chassis), e = normId(engine);
  return invData.find(s => s.id!==excludeId && (
    (c && normId(s.chassis)===c) || (e && normId(s.engine)===e)
  ));
}

// Same chassis/engine shouldn't exist in BOTH Inventory and HH Inventory at
// once — it's the same physical bike and can't be in two stock lists
// simultaneously. Used at save-time (warn, don't hard-block) and to flag
// rows in either table.
function findHHCrossDuplicate(chassis, engine, excludeId=null){
  const c = normId(chassis), e = normId(engine);
  return hhInvData.find(s => s.id!==excludeId && (
    (c && normId(s.chassis)===c) || (e && normId(s.engine)===e)
  ));
}

function findInvCrossDuplicate(chassis, engine, excludeId=null){
  const c = normId(chassis), e = normId(engine);
  return invData.find(s => s.id!==excludeId && (
    (c && normId(s.chassis)===c) || (e && normId(s.engine)===e)
  ));
}

// Returns a Set of invData ids that share a chassis or engine no. with at least one other entry
function computeDuplicateIdSet(){
  const byChassis = {}, byEngine = {};
  invData.forEach(s=>{
    const c = normId(s.chassis), e = normId(s.engine);
    if(c){ (byChassis[c] = byChassis[c]||[]).push(s.id); }
    if(e){ (byEngine[e] = byEngine[e]||[]).push(s.id); }
  });
  const dupIds = new Set();
  Object.values(byChassis).forEach(ids=>{ if(ids.length>1) ids.forEach(id=>dupIds.add(id)); });
  Object.values(byEngine).forEach(ids=>{ if(ids.length>1) ids.forEach(id=>dupIds.add(id)); });
  // Cross-check against HH Inventory too — flags a unit sitting in both
  // stock lists at once, not just duplicates within Inventory itself.
  const hhChassisSet = new Set(hhInvData.map(s=>normId(s.chassis)).filter(Boolean));
  const hhEngineSet = new Set(hhInvData.map(s=>normId(s.engine)).filter(Boolean));
  invData.forEach(s=>{
    const c = normId(s.chassis), e = normId(s.engine);
    if((c && hhChassisSet.has(c)) || (e && hhEngineSet.has(e))) dupIds.add(s.id);
  });
  return dupIds;
}

// Mirror of computeDuplicateIdSet, but for the HH Inventory table — flags
// HH units that share a chassis/engine with another HH unit, or with a unit
// already sitting in the main Inventory.
function computeHHDuplicateIdSet(){
  const byChassis = {}, byEngine = {};
  hhInvData.forEach(s=>{
    const c = normId(s.chassis), e = normId(s.engine);
    if(c){ (byChassis[c] = byChassis[c]||[]).push(s.id); }
    if(e){ (byEngine[e] = byEngine[e]||[]).push(s.id); }
  });
  const dupIds = new Set();
  Object.values(byChassis).forEach(ids=>{ if(ids.length>1) ids.forEach(id=>dupIds.add(id)); });
  Object.values(byEngine).forEach(ids=>{ if(ids.length>1) ids.forEach(id=>dupIds.add(id)); });
  const invChassisSet = new Set(invData.map(s=>normId(s.chassis)).filter(Boolean));
  const invEngineSet = new Set(invData.map(s=>normId(s.engine)).filter(Boolean));
  hhInvData.forEach(s=>{
    const c = normId(s.chassis), e = normId(s.engine);
    if((c && invChassisSet.has(c)) || (e && invEngineSet.has(e))) dupIds.add(s.id);
  });
  return dupIds;
}
