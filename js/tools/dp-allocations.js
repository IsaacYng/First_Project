/* ==========================================================================
   js/tools/dp-allocations.js
   DP Allocations tool (self-contained IIFE)
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   DP ALLOCATIONS — the former standalone finance page, now a native
   section. IIFE inside this module so its declarations stay private and
   it reuses the panel's open Firestore connection.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
  const onFinReady = fn => (document.readyState === 'loading')
    ? document.addEventListener('DOMContentLoaded', fn)
    : fn();

/* Intro overlay is hidden unconditionally on this page (see #financeLoader
   CSS) — no need to wait out the old 2.3s animation timer before marking
   the page ready. */
onFinReady(() => {
  document.body.classList.add('site-loaded');
});

/* Hamburger */
/* Old top-nav hamburger removed — the sidebar shell owns navigation now. */

const makeYearEl=document.getElementById('makeYearInput');
if(makeYearEl && !makeYearEl.value) makeYearEl.value=new Date().getFullYear();
// A year typed by hand is never overwritten by the live inventory sync below.
if(makeYearEl){
  makeYearEl.addEventListener('input',()=>{ makeYearEl.dataset.touched='1'; });
  // A future year is never accepted: fall back to this year and say why.
  makeYearEl.addEventListener('change',()=>{
    const v=(makeYearEl.value||'').trim();
    if(typeof normalizeMakeYear==='function' && !normalizeMakeYear(v)){
      makeYearEl.value=new Date().getFullYear();
      if(typeof toast==='function') toast(makeYearHint(),'warn');
    }
  });
}

const CUSTOM_SELECT_IDS=['modelSelect','fin_dpPercent','fin_tenure'];
function buildCustomSelect(selectId){
  const real=document.getElementById(selectId);
  const panel=document.getElementById(selectId+'Panel');
  if(!real||!panel) return;
  panel.innerHTML='';
  Array.from(real.options).forEach((opt,i)=>{
    const item=document.createElement('div');
    item.className='cst-option'+(opt.selected?' selected':'');
    item.setAttribute('role','option');
    item.dataset.index=i;
    item.innerHTML=`<span class="cst-dot"></span><span>${escapeHtml(opt.text)}</span>`;
    item.addEventListener('click',()=>{
      real.selectedIndex=i;
      real.dispatchEvent(new Event('input',{bubbles:true}));
      syncCustomSelectUI(selectId);
      closeCustomSelect(selectId);
    });
    panel.appendChild(item);
  });
  syncCustomSelectUI(selectId);
}
function syncCustomSelectUI(selectId){
  const real=document.getElementById(selectId);
  const triggerText=document.getElementById(selectId+'TriggerText');
  const panel=document.getElementById(selectId+'Panel');
  if(!real||!triggerText) return;
  const opt=real.options[real.selectedIndex];
  triggerText.textContent=opt?opt.text:'Select';
  if(panel){
    panel.querySelectorAll('.cst-option').forEach(el=>{
      el.classList.toggle('selected',Number(el.dataset.index)===real.selectedIndex);
    });
  }
}
function openCustomSelect(selectId){
  document.getElementById(selectId+'Panel')?.classList.add('open');
  document.getElementById(selectId+'Trigger')?.classList.add('open');
  document.getElementById(selectId+'Trigger')?.setAttribute('aria-expanded','true');
  document.getElementById(selectId+'Wrap')?.closest('.calc-card')?.classList.add('dropdown-open');
}
function closeCustomSelect(selectId){
  document.getElementById(selectId+'Panel')?.classList.remove('open');
  document.getElementById(selectId+'Trigger')?.classList.remove('open');
  document.getElementById(selectId+'Trigger')?.setAttribute('aria-expanded','false');
  document.getElementById(selectId+'Wrap')?.closest('.calc-card')?.classList.remove('dropdown-open');
}
function closeAllCustomSelects(exceptId){
  CUSTOM_SELECT_IDS.forEach(id=>{ if(id!==exceptId) closeCustomSelect(id); });
}
CUSTOM_SELECT_IDS.forEach(selectId=>{
  document.getElementById(selectId+'Trigger')?.addEventListener('click',(e)=>{
    e.stopPropagation();
    const panel=document.getElementById(selectId+'Panel');
    const wasOpen=panel?.classList.contains('open');
    closeAllCustomSelects();
    if(!wasOpen) openCustomSelect(selectId);
  });
});
document.addEventListener('click',(e)=>{
  CUSTOM_SELECT_IDS.forEach(selectId=>{
    const wrap=document.getElementById(selectId+'Wrap');
    if(wrap && !wrap.contains(e.target)) closeCustomSelect(selectId);
  });
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') closeAllCustomSelects();
});

buildCustomSelect('fin_dpPercent');
buildCustomSelect('fin_tenure');

document.querySelectorAll('.rate-chip').forEach(chip=>{
  chip.addEventListener('click',()=>{
    const sel=document.getElementById('fin_dpPercent');
    if(sel){sel.value=chip.dataset.dp;sel.dispatchEvent(new Event('input',{bubbles:true}));syncCustomSelectUI('fin_dpPercent');}
  });
});

let insuranceType = 'indoor';
let accessoriesCatalog = []; // [{name, price}] excluding Namsari — from Firestore "accessories" collection, admin-managed
let lastAccCategory = null;
// Shared with the module-type script block further down, which is where
// the Firestore listener populates it. A module has its own isolated scope,
// so this MUST live on window — a plain `let` in either block is invisible
// to the other and throws "financeCategories is not defined".
window.financeCategories = window.financeCategories || [];

function normalizeAccName(s){ return (s||'').toLowerCase().replace(/[^a-z]/g,''); }
function categoryAllowsAccessory(bike, accessoryName){
  const cat = (window.financeCategories||[]).find(c => c.name === (bike?.category || 'Bike'));
  if(!cat) return true; // category doesn't exist at all — harmless fallback
  if(!Array.isArray(cat.accessoryNames) || !cat.accessoryNames.length) return true; // nothing configured for this category = show all accessories
  const target = normalizeAccName(accessoryName);
  // Normalized match — the Accessories Inventory item may be saved as
  // "Legguard" (one word) while this code refers to it as "Leg Guard".
  return cat.accessoryNames.some(n => normalizeAccName(n) === target);
}
function slugifyAccName(s){ return (s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'') || 'item'; }
function escAttr(s){ return (s||'').toString().replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/'/g,'&#39;'); }
function getCurrentBikeForAcc(){
  const id = document.getElementById('modelSelect')?.value;
  return (typeof allBikes!=='undefined' && allBikes.find(b=>b.id===id)) || (typeof allBikes!=='undefined' ? allBikes[0] : undefined);
}
// Rebuilds the Accessories card from whatever's currently in the admin's
// Accessories Inventory, filtered to what this bike's category allows.
// Only re-renders when the category actually changes (or force=true, e.g.
// the catalog itself changed) — otherwise it would wipe out any value the
// person is mid-way through editing on every keystroke.
function renderAccessoryFields(force){
  const grid = document.getElementById('fin_accDynamicGrid');
  if(!grid) return;
  const bike = getCurrentBikeForAcc();
  const category = bike?.category || 'Bike';
  // Self-healing: if the grid ended up empty (e.g. rendered once before
  // Firestore data had fully arrived) but we now actually have catalog
  // data, force a fresh render even if the category "hasn't changed" —
  // otherwise a bad first render can get stuck permanently.
  const stuckEmpty = accessoriesCatalog.length>0 && grid.querySelectorAll('input[data-acc-name]').length===0;
  if(!force && !stuckEmpty && category === lastAccCategory) return;
  lastAccCategory = category;
  const applicable = accessoriesCatalog.filter(item => categoryAllowsAccessory(bike, item.name));
  grid.innerHTML = applicable.map(item=>{
    const id = 'acc_' + slugifyAccName(item.name);
    const val = insuranceType==='outdoor' ? 0 : item.price;
    return `<div class="acc-field"><label><i class="fa-solid fa-circle-dot"></i> ${escAttr(item.name)}</label><input type="number" id="${id}" data-acc-name="${escAttr(item.name)}" value="${val}"></div>`;
  }).join('') || (accessoriesCatalog.length
    ? `<div style="font-size:12px;color:var(--ink4);grid-column:1/-1">No accessories configured for this category yet.</div>`
    : `<div style="font-size:12px;color:var(--ink4);grid-column:1/-1">Loading accessories…</div>`);
}
function applyAccessoryDefaults(type){
  document.querySelectorAll('#fin_accDynamicGrid input[data-acc-name]').forEach(el=>{
    const item = accessoriesCatalog.find(a=>a.name===el.dataset.accName);
    el.value = type==='outdoor' ? 0 : (item ? item.price : 0);
  });
  const othersEl = document.getElementById('othersInput');
  if(othersEl && type==='outdoor') othersEl.value = 0;
}
// Admin-controlled accessory prices (Helmet / Leg Guard / Seat Cover / any
// new item added in the Accessories Inventory) come from the Firestore
// "accessories" collection managed in admin.html. See the
// onSnapshot(collection(db,"accessories")...) listener further below.
window.updateAccessoryDefaults = function(catalog){
  accessoriesCatalog = catalog;
  renderAccessoryFields(true);
  if(insuranceType==='indoor') applyAccessoryDefaults('indoor');
  else applyAccessoryDefaults('outdoor');
};
// Namsari/Registration is a flat govt fee, unrelated to the indoor/outdoor accessory
// toggle, so it gets its own direct hook instead of going through the catalog.
window.updateNamsariDefault = function(price){
  const el = document.getElementById('fin_namsariInput');
  if(el && Number.isFinite(price)) el.value = price;
};
document.querySelectorAll('#insuranceTypeToggle .itoggle-btn').forEach(btnEl=>{
  btnEl.addEventListener('click',()=>{
    insuranceType = btnEl.dataset.itype;
    document.querySelectorAll('#insuranceTypeToggle .itoggle-btn').forEach(b=>b.classList.toggle('active', b===btnEl));
    applyAccessoryDefaults(insuranceType);
    if(typeof calculateFinance==='function') calculateFinance();
  });
});

function showFieldError(inputId,errorId,show){
  const input=document.getElementById(inputId);
  const err=document.getElementById(errorId);
  if(input) input.classList.toggle('field-error',show);
  if(err) err.classList.toggle('show',show);
}
function showValidationToast(msg){
  const toast=document.getElementById('validationToast');
  const msgEl=document.getElementById('validationToastMsg');
  if(!toast) return;
  if(msgEl) msgEl.textContent=msg;
  toast.classList.add('show');
  clearTimeout(window._toastTimer);
  window._toastTimer=setTimeout(()=>toast.classList.remove('show'),3200);
}
function validateRequiredFields(){
  const name=document.getElementById('custNameInput')?.value.trim()||'';
  const phone=document.getElementById('custPhoneInput')?.value.trim()||'';
  const chassis=document.getElementById('manualChassis')?.value.trim()||'';
  const engine=document.getElementById('manualEngine')?.value.trim()||'';
  const reg=document.getElementById('manualReg')?.value.trim()||'';
  const color=document.getElementById('manualColor')?.value.trim()||'';
  const phoneValid=/^[0-9]{10}$/.test(phone);
  const dobDate=(typeof getDobAdDate==='function')?getDobAdDate():null;
  const dobAge=(typeof ageFromAdDate==='function')?ageFromAdDate(dobDate):null;
  const dobValid=!!dobDate && dobAge!==null && dobAge>=0 && dobAge<=120;
  const dobAgeEligible=dobValid && dobAge<=60;

  showFieldError('custNameInput','custNameError',name.length===0);
  showFieldError('custPhoneInput','custPhoneError',!phoneValid);
  showFieldError('','dobError',!dobValid);
  showFieldError('manualChassis','manualChassisError',chassis.length===0);
  showFieldError('manualEngine','manualEngineError',engine.length===0);
  showFieldError('manualReg','manualRegError',reg.length===0);
  showFieldError('manualColor','manualColorError',color.length===0);

  if(name.length===0) return {ok:false,msg:'Please enter the customer name.',focus:'custNameInput'};
  if(!phoneValid) return {ok:false,msg:'Please enter a valid 10-digit phone number.',focus:'custPhoneInput'};
  if(!dobValid) return {ok:false,msg:'Please enter the customer date of birth.',focus:'dobTrigger'};
  if(!dobAgeEligible) return {ok:false,msg:`Applicant is ${dobAge} — over the 60-year age limit for finance.`,focus:'dobTrigger'};
  if(chassis.length===0) return {ok:false,msg:'Please enter the chassis number.',focus:'manualChassis'};
  if(engine.length===0) return {ok:false,msg:'Please enter the engine number.',focus:'manualEngine'};
  if(reg.length===0) return {ok:false,msg:'Please enter the registration number.',focus:'manualReg'};
  if(color.length===0) return {ok:false,msg:'Please enter the vehicle color.',focus:'manualColor'};
  return {ok:true};
}


/* ═══ DATE OF BIRTH (A.D. / B.S.) ═══
   Bikram Sambat month-day table, BS 2000–2090, with 1 Baisakh 2000 BS
   anchored to 14 April 1943 AD. Verified against known BS↔AD anchors
   (2070/2080/2082 new year, 2081-09-15). Each year encodes 12 two-digit
   month lengths. */
const BS_START_YEAR=2000;
const BS_EPOCH_UTC=Date.UTC(1943,3,14);
const BS_MONTH_DAYS="303231323130303029302931,313132313131302930293030,313132323130302930293030,313231323130303029293031,303231323130303029302931,313132313131302930293030,313132323130302930293030,313231323130303029293031,313131323131293030292931,313132313131302930293030,313132323130302930293030,313231323130303029293031,313131323131293030293030,313132313131302930293030,313132323130302930293030,313231323130303029293031,313131323131293030293030,313132313131302930293030,313231323130302930293030,313231323130303029302931,313131323131302930293030,313132313131302930293030,313231323130303029293030,313231323130303029302931,313131323131302930293030,313132313131302930293030,313231323130303029293031,303231323130303029302931,313132313131302930293030,313132313230302930293030,313231323130303029293031,303231323130303029302931,313132313131302930293030,313132323130302930293030,313231323130303029293031,303231323131293030292931,313132313131302930293030,313132323130302930293030,313231323130303029293031,313131323131293030293030,313132313131302930293030,313132323130302930293030,313231323130303029293031,313131323131293030293030,313132313131302930293030,313231323130302930293030,313231323130303029293031,313131323131302930293030,313132313131302930293030,313231323130303029293030,313231323130303029302931,313131323131302930293030,313132313131302930293030,313231323130303029293030,313231323130303029302931,313132313131302930293030,313132313230302930293030,313231323130303029293031,303231323130303029302931,313132313131302930293030,313132323130302930293030,313231323130303029293031,303231323131293029302931,313132313131302930293030,313132323130302930293030,313231323130303029293031,313131323131293030292931,313132313131302930293030,313132323130302930293030,313231323130303029293031,313131323131293030293030,313132313131302930293030,313231323130302930293030,313231323130303029293031,313131323131302930293030,313132313131302930293030,313231323130303029293030,313231323130303029302931,313131323131302930293030,313132313131302930293030,313231323130303029293030,313231323130303029302931,313132313131302930293030,313132313131302930293030,313231323130303029293031,303231323130303029302931,313132313131302930293030,313132313131303029303030,303132323031303029303030,303231323130303029303030,303231323130303029303030".split(",").map(function(r){
  var out=[]; for(var i=0;i<12;i++) out.push(Number(r.substr(i*2,2))); return out;
});
const BS_MONTH_NAMES=["Baisakh","Jestha","Asar","Shrawan","Bhadra","Aswin","Kartik","Mangsir","Poush","Magh","Falgun","Chaitra"];

function bsToAdDate(by,bm,bd){
  const yi=by-BS_START_YEAR;
  if(yi<0||yi>=BS_MONTH_DAYS.length||bm<1||bm>12) return null;
  if(bd<1||bd>BS_MONTH_DAYS[yi][bm-1]) return null;
  let days=0;
  for(let y=0;y<yi;y++) days+=BS_MONTH_DAYS[y].reduce((a,b)=>a+b,0);
  for(let m=0;m<bm-1;m++) days+=BS_MONTH_DAYS[yi][m];
  days+=bd-1;
  return new Date(BS_EPOCH_UTC+days*86400000);
}
function ageFromAdDate(d){
  if(!d) return null;
  const now=new Date();
  let age=now.getFullYear()-d.getUTCFullYear();
  const mDiff=now.getMonth()-d.getUTCMonth();
  if(mDiff<0||(mDiff===0&&now.getDate()<d.getUTCDate())) age--;
  return age;
}
// Whichever calendar the user picked, this resolves to a single A.D. date.
// ── Selected DOB state; the wheel picker is the only thing that writes it ──
window._dob={cal:"AD",y:null,m:null,d:null};

function adMonthDays(y,m){ return new Date(Date.UTC(y,m,0)).getUTCDate(); }
// Reverse of bsToAdDate — needed so the picker can cap at "today" in B.S. too.
function adToBsDate(dateObj){
  let days=Math.floor((Date.UTC(dateObj.getUTCFullYear(),dateObj.getUTCMonth(),dateObj.getUTCDate())-BS_EPOCH_UTC)/86400000);
  if(days<0) return null;
  let yi=0;
  while(yi<BS_MONTH_DAYS.length){
    const total=BS_MONTH_DAYS[yi].reduce((a,b)=>a+b,0);
    if(days<total) break;
    days-=total; yi++;
  }
  if(yi>=BS_MONTH_DAYS.length) return null;
  let mi=0;
  while(mi<12 && days>=BS_MONTH_DAYS[yi][mi]){ days-=BS_MONTH_DAYS[yi][mi]; mi++; }
  return {y:BS_START_YEAR+yi,m:mi+1,d:days+1};
}
// "Today" in whichever calendar the picker is currently showing.
function todayIn(cal){
  const now=new Date();
  const utcToday=new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()));
  if(cal==="AD") return {y:utcToday.getUTCFullYear(),m:utcToday.getUTCMonth()+1,d:utcToday.getUTCDate()};
  return adToBsDate(utcToday)||{y:BS_START_YEAR+BS_MONTH_DAYS.length-1,m:12,d:30};
}
function bsMonthDays(y,m){
  const yi=y-BS_START_YEAR;
  return (yi>=0&&yi<BS_MONTH_DAYS.length)?BS_MONTH_DAYS[yi][m-1]:30;
}
const AD_MONTH_NAMES=["January","February","March","April","May","June","July","August","September","October","November","December"];

// Resolves the picked date to a single A.D. date regardless of which calendar
// it was entered in, so age and validation only ever deal with A.D.
function getDobAdDate(){
  const s=window._dob;
  if(!s||!s.y||!s.m||!s.d) return null;
  if(s.cal==="AD"){
    if(s.d>adMonthDays(s.y,s.m)) return null;
    return new Date(Date.UTC(s.y,s.m-1,s.d));
  }
  return bsToAdDate(s.y,s.m,s.d);
}
function formatDobLabel(){
  const s=window._dob;
  if(!s||!s.y||!s.m||!s.d) return "Select date of birth";
  const names=s.cal==="AD"?AD_MONTH_NAMES:BS_MONTH_NAMES;
  return `${s.d} ${names[s.m-1]} ${s.y} ${s.cal==="AD"?"A.D.":"B.S."}`;
}
function updateDobAgeNote(){
  const note=document.getElementById("dobAgeNote");
  const trig=document.getElementById("dobTriggerText");
  if(trig) trig.textContent=formatDobLabel();
  if(!note) return;
  const age=ageFromAdDate(getDobAdDate());
  if(age===null||age<0||age>120){ note.style.display="none"; return; }
  if(age>60){
    note.style.color="#B91C1C";
    note.innerHTML='<i class="fa-solid fa-circle-xmark"></i> Age '+age+' — over the 60-year limit, so this applicant is not eligible for finance.';
  } else if(age<25){
    note.style.color="#92400E";
    note.innerHTML='<i class="fa-solid fa-triangle-exclamation"></i> Age '+age+' — under 25, so a guarantor is required (father/mother with relation proof, or another family member aged 25+).';
  } else {
    note.style.color="#15803D";
    note.innerHTML='<i class="fa-solid fa-circle-check"></i> Age '+age+' — eligible, no guarantor needed on age grounds.';
  }
  note.style.display="block";
}

/* ── Slot-machine style wheel picker (year / month / day at once) ── */
(function initDobPicker(){
  const overlay=document.getElementById("dobPicker");
  const trigger=document.getElementById("dobTrigger");
  if(!overlay||!trigger) return;
  const ROW=44;
  const cols={year:document.getElementById("dobpYear"),month:document.getElementById("dobpMonth"),day:document.getElementById("dobpDay")};
  // Draft state while the sheet is open; only copied to window._dob on Done.
  let draft={cal:"AD",y:null,m:null,d:null};
  let scrollTimers={};

  const yearRange=()=>{
    // 100 years back from today, and never into the future.
    const t=todayIn(draft.cal);
    const floor=draft.cal==="AD"?t.y-100:Math.max(BS_START_YEAR,t.y-100);
    const ceil=draft.cal==="AD"?t.y:Math.min(BS_START_YEAR+BS_MONTH_DAYS.length-1,t.y);
    return {min:floor,max:ceil};
  };
  const monthNames=()=>draft.cal==="AD"?AD_MONTH_NAMES:BS_MONTH_NAMES;
  const daysInDraftMonth=()=>draft.cal==="AD"?adMonthDays(draft.y,draft.m):bsMonthDays(draft.y,draft.m);

  function renderCol(unit,values,labels,selected){
    const el=cols[unit];
    el.innerHTML=values.map((v,i)=>`<div class="dobp-item" data-val="${v}">${labels[i]}</div>`).join("");
    const idx=Math.max(0,values.indexOf(selected));
    el.scrollTop=idx*ROW;
    markSelected(unit);
  }
  function markSelected(unit){
    const el=cols[unit];
    const idx=Math.round(el.scrollTop/ROW);
    el.querySelectorAll(".dobp-item").forEach((it,i)=>it.classList.toggle("sel",i===idx));
  }
  function valueAt(unit){
    const el=cols[unit];
    const idx=Math.round(el.scrollTop/ROW);
    const item=el.querySelectorAll(".dobp-item")[idx];
    return item?Number(item.dataset.val):null;
  }
  function renderAll(){
    const t=todayIn(draft.cal);
    const {min,max}=yearRange();
    const years=[]; for(let y=max;y>=min;y--) years.push(y);
    if(!years.includes(draft.y)) draft.y=draft.cal==="AD"?(new Date().getFullYear()-25):(t.y-25);
    renderCol("year",years,years.map(String),draft.y);

    // Nothing later than today is a valid birth date, so trim the month and
    // day wheels when the current year/month is selected.
    const names=monthNames();
    let months=names.map((_,i)=>i+1);
    if(draft.y===t.y) months=months.filter(m=>m<=t.m);
    if(!draft.m||!months.includes(draft.m)) draft.m=months[months.length-1];
    renderCol("month",months,months.map(m=>names[m-1]),draft.m);

    let max_d=daysInDraftMonth();
    if(draft.y===t.y&&draft.m===t.m) max_d=Math.min(max_d,t.d);
    const days=Array.from({length:max_d},(_,i)=>i+1);
    if(!draft.d||draft.d>max_d) draft.d=Math.min(draft.d||1,max_d);
    renderCol("day",days,days.map(String),draft.d);
  }
  function refreshDaysOnly(){
    const t=todayIn(draft.cal);
    const names=monthNames();
    let months=names.map((_,i)=>i+1);
    if(draft.y===t.y) months=months.filter(m=>m<=t.m);
    if(!months.includes(draft.m)){
      draft.m=months[months.length-1];
      renderCol("month",months,months.map(m=>names[m-1]),draft.m);
    }
    let max_d=daysInDraftMonth();
    if(draft.y===t.y&&draft.m===t.m) max_d=Math.min(max_d,t.d);
    const days=Array.from({length:max_d},(_,i)=>i+1);
    const keep=Math.min(draft.d||1,max_d);
    draft.d=keep;
    renderCol("day",days,days.map(String),keep);
  }

  Object.keys(cols).forEach(unit=>{
    const el=cols[unit];
    el.addEventListener("scroll",()=>{
      markSelected(unit);
      clearTimeout(scrollTimers[unit]);
      // Wait for the snap to settle before committing the value.
      scrollTimers[unit]=setTimeout(()=>{
        const v=valueAt(unit);
        if(v===null) return;
        if(unit==="year"){ draft.y=v; refreshDaysOnly(); }
        else if(unit==="month"){ draft.m=v; refreshDaysOnly(); }
        else draft.d=v;
      },120);
    },{passive:true});
    // Tapping a row scrolls it to the centre rather than needing a drag.
    el.addEventListener("click",e=>{
      const item=e.target.closest(".dobp-item");
      if(!item) return;
      const idx=[...el.querySelectorAll(".dobp-item")].indexOf(item);
      el.scrollTo({top:idx*ROW,behavior:"smooth"});
    });
  });

  document.querySelectorAll("#dobpCalToggle .itoggle-btn").forEach(btn=>{
    btn.addEventListener("click",()=>{
      document.querySelectorAll("#dobpCalToggle .itoggle-btn").forEach(b=>b.classList.remove("active"));
      btn.classList.add("active");
      draft.cal=btn.dataset.dobcal;
      draft.y=null; // year ranges differ between calendars
      renderAll();
    });
  });

  function openPicker(){
    draft={...(window._dob.y?window._dob:{cal:window._dob.cal||"AD",y:null,m:1,d:1})};
    document.querySelectorAll("#dobpCalToggle .itoggle-btn").forEach(b=>{
      b.classList.toggle("active",b.dataset.dobcal===draft.cal);
    });
    overlay.classList.add("open");
    renderAll();
  }
  function closePicker(){ overlay.classList.remove("open"); }

  trigger.addEventListener("click",openPicker);
  document.getElementById("dobpCancel")?.addEventListener("click",closePicker);
  document.getElementById("dobpDone")?.addEventListener("click",()=>{
    // Read straight off the wheels so a half-settled scroll still commits.
    draft.y=valueAt("year")??draft.y;
    draft.m=valueAt("month")??draft.m;
    draft.d=valueAt("day")??draft.d;
    window._dob={...draft};
    window._dobCalendar=draft.cal;
    closePicker();
    updateDobAgeNote();
    if(getDobAdDate()) showFieldError("","dobError",false);
  });
  overlay.addEventListener("click",e=>{ if(e.target===overlay) closePicker(); });
  document.addEventListener("keydown",e=>{ if(e.key==="Escape") closePicker(); });
})();

/* ── Live validation: clear a field's red warning as soon as it's satisfied,
      instead of leaving it on screen until the next Preview attempt. ── */
(function wireLiveValidation(){
  const rules=[
    ['custNameInput','custNameError', v=>v.trim().length>0],
    ['custPhoneInput','custPhoneError', v=>/^[0-9]{10}$/.test(v.trim())],
    ['manualChassis','manualChassisError', v=>v.trim().length>0],
    ['manualEngine','manualEngineError', v=>v.trim().length>0],
    ['manualReg','manualRegError', v=>v.trim().length>0],
    ['manualColor','manualColorError', v=>v.trim().length>0],
  ];
  rules.forEach(([inputId,errorId,isValid])=>{
    const el=document.getElementById(inputId);
    if(!el) return;
    el.addEventListener('input',()=>{
      if(isValid(el.value)) showFieldError(inputId,errorId,false);
    });
  });

  /* Customer name: capitalise the first letter of each word as it's typed,
     preserving the caret so the field doesn't jump while typing. */
  const nameEl=document.getElementById('custNameInput');
  if(nameEl){
    nameEl.addEventListener('input',()=>{
      const pos=nameEl.selectionStart;
      const fixed=nameEl.value.replace(/(^|\s)(\S)/g,(m,sp,ch)=>sp+ch.toUpperCase());
      if(fixed!==nameEl.value){
        nameEl.value=fixed;
        nameEl.setSelectionRange(pos,pos);
      }
    });
  }
})();
['custNameInput','custPhoneInput','manualChassis','manualEngine','manualReg','manualColor'].forEach(id=>{
  document.getElementById(id)?.addEventListener('input',()=>{
    showFieldError(id,id+'Error',false);
  });
});

function openPreview(){
  const result=validateRequiredFields();
  if(!result.ok){
    showValidationToast(result.msg);
    document.getElementById(result.focus)?.scrollIntoView({behavior:'smooth',block:'center'});
    document.getElementById(result.focus)?.focus();
    return;
  }
  syncAllToA4();
  const sel=document.getElementById('modelSelect');
  const currentModelText=sel?.options[sel.selectedIndex]?.text||'';
  showModelMismatchWarning(currentModelText,window._lastChassisModel||'','previewModelWarning');
  showChassisStatusWarning(window._lastChassisStatus||'',window._lastChassisHH||'','previewChassisStatusWarning');
  document.getElementById('fin_previewOverlay').classList.add('open');
  document.body.style.overflow='hidden';
}
function closePreview(){
  document.getElementById('fin_previewOverlay').classList.remove('open');
  document.body.style.overflow='';
}
// Sheet Tool defines its own openPreview/closePreview in the same module
// and is the one that ends up on window (whichever IIFE runs last wins) —
// so Finance Tool's own versions need their own distinct global names for
// its inline onclick="" handlers to actually reach this page's functions
// instead of silently operating on Sheet Tool's (hidden) overlay.
window.finOpenPreview = openPreview;
window.finClosePreview = closePreview;
function switchTab(which){
  document.getElementById('pageAlloc').classList.toggle('active',which==='alloc');
  document.getElementById('pageQuote').classList.toggle('active',which==='quote');
  document.getElementById('tabAlloc').classList.toggle('active',which==='alloc');
  document.getElementById('tabQuote').classList.toggle('active',which==='quote');
}
// Same story as openPreview/closePreview above — this needs to be reachable
// from the inline onclick="" on the Allocation Form / Quotation tabs inside
// the preview modal, which run in global scope.
window.switchTab = switchTab;
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') closePreview();
});


let allBikes = [];


let invList = [];
let hhInvList = [];
// Units taken out to outdoor melas/events live in their own `hh_inventory`
// collection (separate from the shop's main `inventory`) — merged into the
// same chassis search here so a customer's bike bought at a mela can still be
// found when writing up their finance record.
function allInventoryRecords(){
  return [...invList, ...hhInvList];
}
let _finChassisSubbed = false;
onAuthStateChanged(auth, u=>{
  // Chassis search reads inventory/hh_inventory, which need a login — only
  // subscribe once signed in (subscribing at load failed the rules).
  if(!u || _finChassisSubbed) return;
  _finChassisSubbed = true;
  onSnapshot(collection(db,"hh_inventory"), snap=>{
    hhInvList = snap.docs.map(d=>({id:d.id,...d.data(),_source:'hh'}));
    syncDpMakeYearFromInventory();
    const activeInput=document.getElementById('chassisSearch');
    if(activeInput && document.activeElement===activeInput && activeInput.value.trim()){
      renderChassisDropdown(searchChassisSuggestions(activeInput.value.trim()));
    }
  });
  onSnapshot(collection(db,"inventory"), snap=>{
    invList = snap.docs.map(d=>({id:d.id,...d.data(),_source:'main'}));
    syncDpMakeYearFromInventory();
    const activeInput=document.getElementById('chassisSearch');
    if(activeInput && document.activeElement===activeInput && activeInput.value.trim()){
      renderChassisDropdown(searchChassisSuggestions(activeInput.value));
    }
  });
});

/* ═══ FINANCE SCHEMES (admin-controlled: Down Payment % / Interest Rate / Tenure) ═══ */
let financeSchemes = [];
// financeCategories is declared on window in the classic script block above
// (module scope is isolated, so both blocks must share it via window).

function getSelectedFinanceCategory(){
  const selId=document.getElementById('modelSelect')?.value;
  const bike=allBikes.find(b=>b.id===selId);
  return bike?.category||'Bike';
}

function buildFinanceSchemeMap(){
  // Schemes are per-category (Bike 60mo max, Scooter 36mo max, ...). Without this
  // filter, a Scooter scheme saved at the same Down Payment % as a Bike scheme
  // would silently overwrite it in the map below — e.g. Bike showing only 36
  // months even though its own category allows 60 — so filter to the currently
  // selected model's category first. Schemes saved before category existed have
  // no `category` field; treat those as universal so old data still shows.
  const category=getSelectedFinanceCategory();
  const relevant=financeSchemes.filter(f=>!f.category||f.category===category);
  // Later docs (by createdAt) win on duplicate downPay values; tenures are unioned.
  const sorted=[...relevant].sort((a,b)=>{
    const ta=a.createdAt?.toMillis?a.createdAt.toMillis():0;
    const tb=b.createdAt?.toMillis?b.createdAt.toMillis():0;
    return ta-tb;
  });
  const map=new Map();
  sorted.forEach(f=>{
    const dp=Number(f.downPay);
    if(!Number.isFinite(dp)) return;
    const tenures=Array.isArray(f.tenures)?f.tenures.map(Number).filter(t=>t>0):[];
    map.set(dp,{ rate:Number(f.rate)||0, tenures:[...new Set(tenures)].sort((a,b)=>a-b) });
  });
  return map;
}

function bindRateChipClicks(){
  document.querySelectorAll('.rate-chip').forEach(chip=>{
    chip.addEventListener('click',()=>{
      const sel=document.getElementById('fin_dpPercent');
      if(sel){sel.value=chip.dataset.dp;sel.dispatchEvent(new Event('input',{bubbles:true}));syncCustomSelectUI('fin_dpPercent');}
    });
  });
}

function renderTenureOptionsForDp(dp,mapOverride){
  const map=mapOverride||buildFinanceSchemeMap();
  const tenureSelect=document.getElementById('fin_tenure');
  if(!tenureSelect) return;
  const scheme=map.get(Number(dp));
  const tenures=(scheme&&scheme.tenures.length)?scheme.tenures:[12];
  const prevTenure=Number(tenureSelect.value)||null;
  tenureSelect.innerHTML=tenures.map(t=>`<option value="${t}">${t} Months</option>`).join('');
  // Keep whatever the user already picked; otherwise default to 60 months,
  // and if this scheme doesn't offer 60, fall back to its longest tenure.
  const defaultTenure=tenures.includes(60)?60:Math.max(...tenures);
  const targetTenure=tenures.includes(prevTenure)?prevTenure:defaultTenure;
  tenureSelect.value=String(targetTenure);
  if(typeof buildCustomSelect==='function') buildCustomSelect('fin_tenure');
}

function renderFinanceSchemeUI(){
  const map=buildFinanceSchemeMap();
  const dpValues=[...map.keys()].sort((a,b)=>a-b);
  const dpSelect=document.getElementById('fin_dpPercent');
  if(!dpSelect||!dpValues.length) return; // no schemes yet — keep the built-in fallback options

  const prevSelectedDp=Number(dpSelect.value)||null;
  dpSelect.innerHTML=dpValues.map(dp=>`<option value="${dp}">${dp}%</option>`).join('');
  const targetDp=dpValues.includes(prevSelectedDp)?prevSelectedDp:(dpValues.includes(50)?50:dpValues[0]);
  dpSelect.value=String(targetDp);
  if(typeof buildCustomSelect==='function') buildCustomSelect('fin_dpPercent');

  const chipsWrap=document.getElementById('rateChipsWrap');
  if(chipsWrap){
    chipsWrap.innerHTML=dpValues.map(dp=>`<div class="rate-chip" data-dp="${dp}"><span class="pct">${map.get(dp).rate}%</span>${dp}% DP</div>`).join('');
    bindRateChipClicks();
  }

  renderTenureOptionsForDp(targetDp,map);
  updateHeroStats(map);
}

// Hero chips show the best headline terms the admin has actually configured
// for this category: the lowest interest rate on offer and the longest tenure.
function updateHeroStats(map){
  const schemes=[...map.values()];
  if(!schemes.length) return;
  const rates=schemes.map(s=>Number(s.rate)).filter(Number.isFinite);
  const tenures=schemes.flatMap(s=>(s.tenures||[])).map(Number).filter(Number.isFinite);
  const rateEl=document.getElementById('heroLowestRate');
  const tenEl=document.getElementById('heroMaxTenure');
  if(rateEl && rates.length) rateEl.textContent=Number(Math.min(...rates).toFixed(2))+'%';
  if(tenEl && tenures.length) tenEl.textContent=String(Math.max(...tenures));
}

// When DP% changes (dropdown click or rate-chip click), refresh the tenure
// list for that scheme BEFORE the global input-listener recalculates —
// listeners bound directly on the element run before the document's
// bubbled listener, so this ordering is safe.
// When the selected model changes, its category may differ (Bike vs Scooter),
// so the DP%/tenure options need to be rebuilt for that category BEFORE the
// global input-listener recalculates — same ordering reason as dpPercent below.
document.getElementById('modelSelect')?.addEventListener('input',()=>{
  renderFinanceSchemeUI();
});
document.getElementById('fin_dpPercent')?.addEventListener('input',()=>{
  const dp=document.getElementById('fin_dpPercent')?.value;
  renderTenureOptionsForDp(dp);
});

onSnapshot(collection(db,"finance_schemes"), snap=>{
  financeSchemes=snap.docs.map(d=>({id:d.id,...d.data()}));
  renderFinanceSchemeUI();
  if(typeof calculateFinance==='function') calculateFinance();
});

/* Categories: drives which accessories actually apply per bike category
   (admin's Model Categories → Accessories checklist). If a category hasn't
   been configured yet (no accessoryNames saved), everything still applies —
   only an explicitly-saved, non-empty list restricts what's included. */
onSnapshot(collection(db,"finance_categories"), snap=>{
  window.financeCategories=snap.docs.map(d=>({id:d.id,...d.data()}));
  // Category rules just (re)loaded or changed — the accessory field list
  // for the currently-selected bike may now be stale, so force a rebuild
  // instead of the usual "only when category changes" shortcut.
  if(typeof renderAccessoryFields==='function') renderAccessoryFields(true);
  if(typeof calculateFinance==='function') calculateFinance();
});

/* ═══ ACCESSORIES (admin-controlled default prices: Helmet / Leg Guard / Seat Cover / Namsari) ═══ */
onSnapshot(collection(db,"accessories"), snap=>{
  const list = snap.docs.map(d=>({id:d.id,...d.data()}));
  const catalog = [];
  let namsariPrice = null;
  list.forEach(a=>{
    const n=(a.name||'').toLowerCase().replace(/[^a-z]/g,'');
    if(!Number.isFinite(Number(a.price))) return;
    if(n.includes('namsari')||n.includes('registration')) namsariPrice = Number(a.price);
    else catalog.push({ name: a.name, price: Number(a.price) });
  });
  if(typeof window.updateAccessoryDefaults==='function') window.updateAccessoryDefaults(catalog);
  if(namsariPrice!==null && typeof window.updateNamsariDefault==='function') window.updateNamsariDefault(namsariPrice);
  if(typeof calculateFinance==='function') calculateFinance();
});

function sortBySn(bikes){
  return [...bikes].sort((a,b)=>{
    const snA=(a.sn!==undefined&&a.sn!==null&&a.sn!=='')?Number(a.sn):9999;
    const snB=(b.sn!==undefined&&b.sn!==null&&b.sn!=='')?Number(b.sn):9999;
    return snA-snB;
  });
}

function numberToWords(num){
  if(num===0) return "Zero";
  const a=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];
  const b=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];
  function inWords(n){
    if(n<20) return a[n];
    if(n<100) return b[Math.floor(n/10)]+" "+a[n%10];
    if(n<1000) return a[Math.floor(n/100)]+" Hundred "+inWords(n%100);
    if(n<100000) return inWords(Math.floor(n/1000))+" Thousand "+inWords(n%1000);
    if(n<10000000) return inWords(Math.floor(n/100000))+" Lakh "+inWords(n%100000);
    return inWords(Math.floor(n/10000000))+" Crore "+inWords(n%10000000);
  }
  return inWords(num).replace(/\s+/g,' ').trim();
}

function findDefaultBikeIndex(list){
  const idx=list.findIndex(b=>modelsLikelyMatch(b.name,'Pulsar 150 SD'));
  return idx>=0?idx:0;
}

function initBikesListener(){
  const warnEl = document.getElementById('bikeLoadWarning');
  const warnWatchdog = setTimeout(() => {
    if(warnEl) warnEl.style.display = 'flex';
  }, 6000);
  // Live listener (matches sheet.html/index.html) instead of a one-time
  // fetch — auto-reconnects and stays in sync if the connection drops
  // and comes back, rather than needing a full page reload to recover.
  onSnapshot(collection(db,"bikes"), snapshot=>{
    clearTimeout(warnWatchdog);
    if(warnEl) warnEl.style.display = 'none';
    allBikes=snapshot.docs.map(doc=>({id:doc.id,...doc.data()}));
    const sorted=sortBySn(allBikes);
    const select=document.getElementById('modelSelect');
    if(select){
      const previousValue=select.value;
      const stillExists=sorted.some(b=>b.id===previousValue);
      const defaultIdx=stillExists ? sorted.findIndex(b=>b.id===previousValue) : findDefaultBikeIndex(sorted);
      select.innerHTML=sorted.map((bike,idx)=>`<option value="${bike.id}" ${idx===defaultIdx?"selected":""}>${escAttr(bike.name)}</option>`).join('');
      buildCustomSelect('modelSelect');
      if(typeof calculateFinance==='function') calculateFinance();
      // Real pricing data has arrived — swap every skeleton placeholder
      // back to its real (now-populated) number in one pass.
      document.querySelectorAll('#secFinanceTool .skel').forEach(el=>el.classList.remove('skel'));
    }
  }, err=>{
    clearTimeout(warnWatchdog);
    console.error("Error fetching bikes:",err);
    if(warnEl){
      const textEl = document.getElementById('bikeLoadWarningText');
      if(textEl) textEl.textContent = "Couldn't load live prices from the server — showing indicative prices only. (" + (err?.message || 'connection error') + ")";
      warnEl.style.display = 'flex';
    }
    if(allBikes.length===0){
      allBikes=[
        {id:"d1",name:"Pulsar N150",price:339900,Insurance:8500,financeInsurance:7890,category:"Bike"},
        {id:"d2",name:"Pulsar N160",price:379900,Insurance:9200,financeInsurance:8400,category:"Bike"},
        {id:"d3",name:"Pulsar NS200",price:449900,Insurance:10500,financeInsurance:9800,category:"Bike"},
        {id:"d4",name:"Dominar 250",price:489900,Insurance:11500,financeInsurance:10500,category:"Bike"},
        {id:"d5",name:"Avenger Street 160",price:349900,Insurance:8800,financeInsurance:8100,category:"Bike"},
        {id:"d6",name:"Platina 100",price:219900,Insurance:6200,financeInsurance:5800,category:"Bike"},
        {id:"d7",name:"Chetak Electric",price:389900,Insurance:7500,financeInsurance:6900,category:"Scooter"},
      ];
      const select=document.getElementById('modelSelect');
      if(select){
        const defaultIdx=findDefaultBikeIndex(allBikes);
        select.innerHTML=allBikes.map((b,idx)=>`<option value="${b.id}" ${idx===defaultIdx?"selected":""}>${escAttr(b.name)}</option>`).join('');
        buildCustomSelect('modelSelect');
        if(typeof calculateFinance==='function') calculateFinance();
        document.querySelectorAll('#secFinanceTool .skel').forEach(el=>el.classList.remove('skel'));
      }
    }
  });
}

window.findChassis=async function(){
  const searchVal=document.getElementById('chassisSearch').value.trim();
  const statusEl=document.getElementById('searchStatus');
  if(!statusEl||!searchVal) return;
  statusEl.innerText="Searching Inventory…"; statusEl.style.color="#0FA4AF";
  try{
    const q=query(collection(db,"inventory"),where("chassis","==",searchVal));
    const qs=await getDocs(q);
    if(!qs.empty){
      const data=qs.docs[0].data();
      applyChassisData(data,searchVal);
      statusEl.innerText="Vehicle data loaded."; statusEl.style.color="#16A34A";
    }else{
      // Not in the shop's main stock — check the HH mela/event inventory too
      // before giving up.
      const hq=query(collection(db,"hh_inventory"),where("chassis","==",searchVal));
      const hqs=await getDocs(hq);
      if(!hqs.empty){
        const data=hqs.docs[0].data();
        applyChassisData(data,searchVal);
        statusEl.innerText="Vehicle data loaded (HH Mela stock)."; statusEl.style.color="#16A34A";
      }else{
        document.getElementById('manualChassis').value=searchVal;
        window._lastChassisStatus=''; window._lastChassisHH='';
        showChassisStatusWarning('','');
        statusEl.innerText="Not found in inventory — enter manually."; statusEl.style.color="#964734";
      }
    }
  }catch(err){
    statusEl.innerText="Connection error."; statusEl.style.color="#DC2626";
  }
};

// ═══ Model name/CC/series parsing for chassis↔model mismatch warnings ═══
function parseModelInfo(str){
  const s=(str||'').toString().toUpperCase().replace(/^BAJAJ\s+/,'');
  const brandMatch=s.match(/[A-Z]+/);
  const brand=brandMatch?brandMatch[0]:'';
  const ccMatch=s.match(/\d{2,4}/);
  const cc=ccMatch?ccMatch[0]:'';
  // series token that sits directly against the cc number, e.g. "N160", "NS200", "160 DD"
  // NS must be checked before N, and longer tokens before their prefixes.
  const SERIES_TOKENS=['NS','RS','AS','DD','SD','N'];
  let series='';
  const tokenAlt=SERIES_TOKENS.join('|');
  const preSeries=s.match(new RegExp('(?:'+tokenAlt+')\\s*\\d{2,4}'));
  if(preSeries){
    const m=preSeries[0].match(new RegExp('^(?:'+tokenAlt+')'));
    if(m) series=m[0];
  }
  if(!series){
    const postSeries=s.match(new RegExp('\\d{2,4}\\s*(?:'+tokenAlt+'|ES|FI|ABS|DTSI)'));
    if(postSeries){
      const m=postSeries[0].match(new RegExp('(?:'+tokenAlt+'|ES|FI|ABS|DTSI)$'));
      if(m) series=m[0];
    }
  }
  // "Single Disc" / "Double Disc" spelled out instead of SD/DD abbreviations
  if(!series){
    if(/SINGLE\s*DISC/.test(s)) series='SD';
    else if(/DOUBLE\s*DISC|DUAL\s*DISC/.test(s)) series='DD';
  }
  if(!series) series='SD'; // unspecified series is treated as the base/SD variant
  return {brand,cc,series,raw:s};
}
function brandsLikelyMatch(brandA,brandB){
  if(!brandA||!brandB) return true;
  if(brandA===brandB) return true;
  // tolerate a "Bajaj" prefix or similar extra wording on one side only
  return brandA.includes(brandB)||brandB.includes(brandA);
}
function modelsLikelyMatch(modelA,modelB){
  const A=parseModelInfo(modelA), B=parseModelInfo(modelB);
  if(!A.cc||!B.cc) return true; // not enough info to compare safely — don't warn
  if(!brandsLikelyMatch(A.brand,B.brand)) return false;
  if(A.cc!==B.cc) return false;
  if(A.series!==B.series) return false;
  return true;
}
window.showModelMismatchWarning=function(selectedModelText,chassisModelText,targetId='modelMismatchWarning'){
  const el=document.getElementById(targetId);
  if(!el) return;
  if(!chassisModelText || modelsLikelyMatch(selectedModelText,chassisModelText)){
    el.style.display='none';
    el.textContent='';
    return;
  }
  // The message must sit inside ONE span: bare text nodes and <strong> tags
  // placed directly in a flex container each become separate flex items, which
  // is what stacked the words into narrow columns.
  el.innerHTML=`<i class="fa-solid fa-triangle-exclamation"></i><span>Chassis mismatch: this chassis is a <strong>${escapeHtml(chassisModelText)}</strong>, but <strong>${escapeHtml(selectedModelText||'the selected model')}</strong> was selected. The model has been switched — please confirm before continuing.</span>`;
  el.style.display='flex';
}

// ═══ Sold / HH-Hide chassis warning ═══
// Flags a chassis pulled from inventory that's already marked Sold or held
// back as HH Hide, so it doesn't get quietly re-used on a new finance record.
window.showChassisStatusWarning=function(status,hhFlag,targetId='chassisStatusWarning'){
  const el=document.getElementById(targetId);
  if(!el) return;
  let msg='';
  if(hhFlag==='Hide'){
    msg='This chassis is marked <strong>HH Hide</strong> in inventory — held back from HH\'s report. Please double-check before using it here.';
  }else if(status==='Sold'){
    msg='This chassis is already marked <strong>SOLD</strong> in inventory. Please confirm before creating a new finance record for it.';
  }
  if(!msg){ el.style.display='none'; el.innerHTML=''; return; }
  el.innerHTML=`<i class="fa-solid fa-ban"></i><span>${msg}</span>`;
  el.style.display='flex';
}

// The unit loaded into the form (matched by chassis) can have its Make Year edited
// in Inventory / HH Inventory afterwards — keep the form in step unless the year was typed by hand.
function syncDpMakeYearFromInventory(){
  const my=document.getElementById('makeYearInput'), ch=document.getElementById('manualChassis');
  if(!my || !ch || my.dataset.touched==='1' || typeof normalizeMakeYear!=='function') return;
  const c=(ch.value||'').trim().toUpperCase(); if(!c) return;
  const u=allInventoryRecords().find(x=>String(x.chassis||'').trim().toUpperCase()===c);
  const y=u?normalizeMakeYear(u.makeYear):null;
  if(y && String(my.value)!==String(y)) my.value=y;
}

function applyChassisData(data,fallbackChassis){
  document.getElementById('manualChassis').value=data.chassis||fallbackChassis||"";
  document.getElementById('manualEngine').value=data.engine||"";
  document.getElementById('manualReg').value=data.regNo||"";
  document.getElementById('manualColor').value=data.color||"";
  { const my=document.getElementById('makeYearInput'); const y=(typeof normalizeMakeYear==='function')?normalizeMakeYear(data.makeYear):null; if(my){ my.value=y||new Date().getFullYear(); my.dataset.touched=''; } }
  window._lastChassisModel=data.model||'';
  window._lastChassisStatus=data.status||'';
  window._lastChassisHH=data.hhFlag||'';
  showChassisStatusWarning(window._lastChassisStatus,window._lastChassisHH);
  if(data.model){
    const sel=document.getElementById('modelSelect');
    const previouslySelectedText=sel.options[sel.selectedIndex]?.text||'';
    showModelMismatchWarning(previouslySelectedText,data.model);
    // Inventory units get their model name typed by hand at intake, so it
    // doesn't always match the Master Price List string exactly ("150 SD"
    // vs "150 SD BS VI", etc). Resolve through the same Model Aliases table
    // the admin already maintains before falling back to a raw match, so a
    // known alias still auto-selects the right price instead of silently
    // leaving the dropdown on whatever it was.
    const resolvedModel = (typeof resolveModelName==='function') ? resolveModelName(data.model) : data.model;
    let matched=false;
    for(let i=0;i<sel.options.length;i++){
      if(sel.options[i].text===resolvedModel){sel.selectedIndex=i;syncCustomSelectUI('modelSelect');renderFinanceSchemeUI();calculateFinance();matched=true;break;}
    }
    if(!matched && resolvedModel!==data.model){
      // Alias resolved to something, but nothing in the dropdown matches it
      // either (e.g. the canonical name itself changed) — try the raw name
      // too before giving up silently.
      for(let i=0;i<sel.options.length;i++){
        if(sel.options[i].text===data.model){sel.selectedIndex=i;syncCustomSelectUI('modelSelect');renderFinanceSchemeUI();calculateFinance();break;}
      }
    }
  }else{
    showModelMismatchWarning('','');
  }
  showFieldError('manualChassis','manualChassisError',false);
  showFieldError('manualEngine','manualEngineError',false);
  showFieldError('manualReg','manualRegError',false);
  showFieldError('manualColor','manualColorError',false);
}
// If the chassis number is hand-edited after a lookup, the stored model no
// longer reliably applies to it, so stop comparing against it.
document.getElementById('manualChassis')?.addEventListener('input',()=>{
  window._lastChassisModel='';
  window._lastChassisStatus='';
  window._lastChassisHH='';
  showModelMismatchWarning('','');
  showChassisStatusWarning('','');
});

function normChassis(v){ return (v||'').toString().trim().toUpperCase().replace(/\s+/g,''); }
function chassisMatchScore(chassis,q){
  chassis=normChassis(chassis); q=normChassis(q);
  if(!chassis||!q) return -1;
  if(chassis===q) return 100;
  if(chassis.endsWith(q)) return 80;
  if(chassis.startsWith(q)) return 60;
  if(chassis.includes(q)) return 40;
  return -1;
}
function searchChassisSuggestions(q){
  if(!q||!q.trim()) return [];
  const isAvail=s=>!(s.status==='Sold'||s.hhFlag==='Hide');
  return allInventoryRecords()
    .map(s=>({s,score:chassisMatchScore(s.chassis,q)}))
    .filter(x=>x.score>=0)
    .sort((a,b)=>{
      // For allocation, available (not Sold / not HH-hidden) units float to
      // the top; within the same availability the stronger chassis match wins.
      const av=isAvail(a.s), bv=isAvail(b.s);
      if(av!==bv) return av?-1:1;
      return b.score-a.score;
    })
    .slice(0,2)
    .map(x=>x.s);
}
function colourDotHex(col=''){
  const map={red:'#ef4444',blue:'#3b82f6',black:'#374151',white:'#e2e8f0',orange:'#f97316',green:'#22c55e',yellow:'#eab308',silver:'#94a3b8',grey:'#64748b',gray:'#64748b',maroon:'#be123c',brown:'#92400e',purple:'#7c3aed',pink:'#ec4899'};
  const k=(col||'').toLowerCase().split(/\s+/).find(w=>map[w]);
  return k?map[k]:'#0FA4AF';
}
function renderChassisDropdown(list){
  const dd=document.getElementById('chassisSearchDropdown');
  if(!dd) return;
  const card=document.getElementById('chassisSearchWrap')?.closest('.calc-card');
  // Fallback for browsers without CSS :has() — grow the page only while the
  // dropdown is open so it has somewhere to expand into.
  const pad=(on)=>{
    const wrap=document.querySelector('main > div');
    if(!wrap) return;
    if(on) wrap.style.setProperty('padding-bottom','200px','important');
    else wrap.style.removeProperty('padding-bottom');
  };
  const openDropdown=()=>{ dd.style.display='block'; card?.classList.add('dropdown-open'); pad(true); };
  const closeDropdown=()=>{ dd.style.display='none'; card?.classList.remove('dropdown-open'); pad(false); };
  window._closeChassisDropdown=closeDropdown;
  if(!list.length){
    dd.innerHTML='<div class="csd-empty">No matching chassis found.</div>';
    openDropdown();
    return;
  }
  dd.innerHTML=list.map(s=>{
    const flagged=s.hhFlag==='Hide'||s.status==='Sold';
    const pill=s.hhFlag==='Hide'?'<span class="csd-status-pill">HH Hide</span>':(s.status==='Sold'?'<span class="csd-status-pill">Sold</span>':'');
    const sourceTag=s._source==='hh'?'<span class="csd-status-pill" style="background:rgba(0,49,53,.1);color:#0FA4AF;border-color:rgba(0,49,53,.3)">HH Mela</span>':'';
    return `
    <button type="button" class="csd-item${flagged?' csd-flagged':''}" data-id="${s.id}">
      <span class="csd-main">
        <span class="csd-chassis">${escAttr((s.chassis||'—').toUpperCase())}</span>
        <span class="csd-sub">${escAttr(s.model||'—')} · Engine ${escAttr(s.engine||'—')}${s.regNo?(' · '+escAttr(s.regNo)):''}</span>
      </span>
      ${sourceTag}${pill}
      <span class="csd-color-dot" style="background:${colourDotHex(s.color||'')}"></span>
    </button>`;}).join('');
  openDropdown();
  dd.querySelectorAll('.csd-item').forEach(item=>{
    item.addEventListener('click',()=>{
      const rec=allInventoryRecords().find(x=>x.id===item.dataset.id);
      if(rec){
        document.getElementById('chassisSearch').value=rec.chassis||'';
        applyChassisData(rec,rec.chassis);
        const statusEl=document.getElementById('searchStatus');
        if(statusEl){statusEl.innerText="Vehicle data loaded."; statusEl.style.color="#16A34A";}
      }
      closeDropdown();
    });
  });
}
const chassisSearchInput=document.getElementById('chassisSearch');
chassisSearchInput?.addEventListener('input',(e)=>{
  const val=e.target.value;
  if(!val.trim()){ window._closeChassisDropdown ? window._closeChassisDropdown() : document.getElementById('chassisSearchDropdown').style.display='none'; return; }
  renderChassisDropdown(searchChassisSuggestions(val));
});
chassisSearchInput?.addEventListener('focus',(e)=>{
  if(e.target.value.trim()) renderChassisDropdown(searchChassisSuggestions(e.target.value));
});
document.addEventListener('click',(e)=>{
  const wrap=document.getElementById('chassisSearchWrap');
  if(wrap && !wrap.contains(e.target)){
    if(window._closeChassisDropdown) window._closeChassisDropdown();
    else{ const dd=document.getElementById('chassisSearchDropdown'); if(dd) dd.style.display='none'; }
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(window._closeChassisDropdown) window._closeChassisDropdown();
    else{ const dd=document.getElementById('chassisSearchDropdown'); if(dd) dd.style.display='none'; }
  }
});

// Manual downpayment toggle — swaps the DP% dropdown (custom-select engine,
// left completely alone here) for a plain rupee-amount input when the
// customer's actual downpayment doesn't land on a standard 30/40/50/60%
// tier. calculateFinance() derives an effective DP% from the typed amount
// so the existing scheme-rate lookup still works unchanged.
// Manual tenure toggle — same pattern as manual DP%: swaps the tenure
// dropdown (12/18/24/36/48/60 months) for a plain months input when the
// deal needs a tenure that isn't one of the standard options.
window.toggleFinTenureManual = function(isManual){
  const dropdownWrap = document.getElementById('fin_tenureWrap');
  const manualInput = document.getElementById('fin_tenureManualAmount');
  if(dropdownWrap) dropdownWrap.style.display = isManual ? 'none' : '';
  if(manualInput){
    manualInput.style.display = isManual ? 'block' : 'none';
    if(isManual) manualInput.focus();
  }
  calculateFinance();
};

// 3-way Downpayment mode: Preset (30/40/50/60% dropdown), % (custom
// percentage), or Rs (exact rupee amount — for when a customer just says
// "I'll pay this much" rather than thinking in percentages). calculateFinance()
// derives whichever of amount/percentage it doesn't have directly from the
// other, so the rate-tier lookup (which matches on DP%) keeps working the
// same regardless of which mode is active.
window.setFinDpMode = function(mode){
  document.querySelectorAll('#fin_dpModeSegment .dp-mode-btn').forEach(b=>b.classList.toggle('active', b.dataset.mode===mode));
  const dropdownWrap = document.getElementById('fin_dpPercentWrap');
  const pctInput = document.getElementById('fin_dpManualAmount');
  const rupeeInput = document.getElementById('fin_dpManualRupee');
  const equivEl = document.getElementById('fin_dpEquivPct');
  if(dropdownWrap) dropdownWrap.style.display = mode==='preset' ? '' : 'none';
  if(pctInput) pctInput.style.display = mode==='percent' ? 'block' : 'none';
  if(rupeeInput) rupeeInput.style.display = mode==='amount' ? 'block' : 'none';
  if(equivEl) equivEl.style.display = mode==='amount' ? 'block' : 'none';
  window._finDpMode = mode;
  if(mode==='amount' && rupeeInput) rupeeInput.focus();
  else if(mode==='percent' && pctInput) pctInput.focus();
  calculateFinance();
};

window.calculateFinance=function(){
 try{
  let selectedId=document.getElementById('modelSelect')?.value;
  let bike=allBikes.find(b=>b.id===selectedId);
  if(!bike && allBikes.length>0){
    console.warn('Selected bike not found, using first bike');
    bike=allBikes[0];
    const select=document.getElementById('modelSelect');
    if(select) select.value=bike.id;
  }
  if(!bike) return;

  // Re-check model vs the chassis on record every time the model changes,
  // not just at the moment the chassis was first looked up.
  if(window._lastChassisModel) showModelMismatchWarning(bike.name,window._lastChassisModel);

  const getVal=(id,fb=0)=>parseFloat(document.getElementById(id)?.value)||fb;

  const mrp=parseFloat(bike.price)||0;
  const cashInsurance=parseFloat(bike.Insurance)||0;
  const financeInsurance=parseFloat(bike.financeInsurance)||cashInsurance;
  const activeInsurance=(typeof insuranceType!=='undefined' && insuranceType==='outdoor') ? financeInsurance : cashInsurance;
  const discount=getVal('discountInput');
  const customerExtraAdv=getVal('advEmiInput');
  const namsari=getVal('fin_namsariInput',3000);
  // Category filtering already decides which accessory rows even exist in
  // the DOM (renderAccessoryFields) — every accessory configured for this
  // bike's category applies to every bike in that category.
  renderAccessoryFields(false);
  const accCost=Array.from(document.querySelectorAll('#fin_accDynamicGrid input[data-acc-name]')).reduce((sum,el)=>{
    return sum+(parseFloat(el.value)||0);
  },0)+getVal('othersInput');
  const dpMode = window._finDpMode || 'preset';
  const tenureManualMode = document.getElementById('fin_tenureManualToggle')?.checked;
  const tenure = tenureManualMode ? getVal('fin_tenureManualAmount', 60) : getVal('fin_tenure',60);

  const afterDiscount=mrp-discount;
  let dpPercentVal, dpAmountOnly;
  if(dpMode==='amount'){
    dpAmountOnly = getVal('fin_dpManualRupee', 0);
    dpPercentVal = afterDiscount>0 ? (dpAmountOnly/afterDiscount)*100 : 0;
    const equivEl = document.getElementById('fin_dpEquivPct');
    if(equivEl) equivEl.innerHTML = `= <b>${dpPercentVal.toFixed(2)}%</b> of after-discount price`;
  } else if(dpMode==='percent'){
    dpPercentVal = getVal('fin_dpManualAmount', 0);
    dpAmountOnly = afterDiscount*(dpPercentVal/100);
  } else {
    dpPercentVal = getVal('fin_dpPercent', 50);
    dpAmountOnly = afterDiscount*(dpPercentVal/100);
  }
  const loanAmount=afterDiscount-dpAmountOnly;
  // Service charge — same rule as the EMI rate sheet (percent of loan; 1% by
  // default, master-configurable in HFL Finance). 0 when off, so totals are
  // unchanged and the printed line is hidden.
  const serviceCharge=(typeof computeServiceCharge==='function')?computeServiceCharge(loanAmount):0;

  // Interest rate comes from the admin-managed finance_schemes collection.
  // Exact downPay% match wins; otherwise fall back to the closest scheme at
  // or below the selected DP%, and only use the old hardcoded ladder if no
  // schemes have been configured in Firestore yet.
  const schemeMap=buildFinanceSchemeMap();
  let rate;
  if(schemeMap.has(dpPercentVal)){
    rate=schemeMap.get(dpPercentVal).rate;
  }else if(schemeMap.size){
    const dps=[...schemeMap.keys()].sort((a,b)=>a-b);
    let nearest=dps.filter(d=>d<=dpPercentVal).pop();
    if(nearest===undefined) nearest=dps[0];
    rate=schemeMap.get(nearest).rate;
  }else{
    rate=13.99;
    if(dpPercentVal>=60) rate=8.99;
    else if(dpPercentVal>=50) rate=11.99;
    else if(dpPercentVal>=40) rate=12.99;
  }

  const monthlyRate=(rate/12)/100;
  const emi=loanAmount>0
    ? (loanAmount*monthlyRate*Math.pow(1+monthlyRate,tenure))/(Math.pow(1+monthlyRate,tenure)-1)
    : 0;

  // Auto-rounding is computed on the auto-calculated amount only — NOT
  // including the manual extra advance. If a manually-typed amount (say
  // 1500, added to an already-clean 207,000 total) were included before
  // rounding, the rounding step would push the result up to the next clean
  // 1000 (209,000) instead of landing exactly on what was actually typed
  // (208,500). The manual amount is added straight onto the already-rounded
  // total afterward, so typing any number always lands exactly on
  // (clean auto total + that number), precisely as entered.
  const rawTotalDownpaymentAuto=dpAmountOnly+namsari+activeInsurance+emi+accCost+serviceCharge;
  const lastThreeDigits=rawTotalDownpaymentAuto%1000;
  const autoRounding=lastThreeDigits>0?(1000-lastThreeDigits):0;
  const finalTotalDP=rawTotalDownpaymentAuto+autoRounding+customerExtraAdv;

  const totalAdvEmi=emi+autoRounding+customerExtraAdv;
  const dueEmi=(emi*tenure)-totalAdvEmi;
  const totalInterest=(emi*tenure)-loanAmount;
  const finalTotalDP_A4=dpAmountOnly+namsari+financeInsurance+totalAdvEmi+serviceCharge;

  const animateValue=(id,targetNum,format='default')=>{
    const el=document.getElementById(id);
    if(!el){
      console.warn('Element not found:', id);
      return;
    }
    
    if(!Number.isFinite(targetNum)) targetNum=0;
    
    const getText=(val)=>{
      const num=Number.isFinite(val)?val:0;
      if(format==='default') return `RS. ${Math.round(num).toLocaleString()}`;
      if(format==='pct') return `${Number(num.toFixed(2))}%`;
      if(format==='dec') return `RS. ${num.toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}`;
      return String(Math.round(num));
    };

    // Set the value directly — no count-up stepping and no pop animation,
    // which made every recalculation jump around distractingly.
    el.classList.remove('updating');
    el.textContent=getText(targetNum);
    el.dataset.value=targetNum;
  };

  animateValue('displayTotalDPSummary',Math.round(finalTotalDP),'default');
  animateValue('mrp',mrp,'default');
  animateValue('afterDiscount',afterDiscount,'default');
  animateValue('displayIns',activeInsurance,'default');
  // On-screen service charge display — visible whenever the charge is on
  // (default 1%), like Insurance/Namsari; the amount updates with the loan.
  { const scRow=document.getElementById('scDisplayRow');
    const scShow = (typeof serviceChargeOn==='function') ? serviceChargeOn() : ((parseFloat(serviceCharge)||0)>0);
    if(scRow) scRow.style.display = scShow ? '' : 'none';
    if(scShow){ animateValue('displayServiceCharge', serviceCharge||0, 'dec');
      const pct = (typeof serviceChargeCfg!=='undefined') ? (Math.round((parseFloat(serviceChargeCfg.percent)||0)*100)/100) : 1;
      const lbl=document.querySelector('#scDisplayRow label em'); if(lbl) lbl.textContent='('+pct+'% of loan)'; } }
  animateValue('displayRate',rate,'pct');
  animateValue('displayDpAmt',dpAmountOnly,'default');
  animateValue('displayLoanAmt',loanAmount,'default');
  animateValue('displayEMI',emi,'dec');
  animateValue('displayAutoAdEmi',autoRounding,'dec');
  animateValue('displayTotalAdvEmi',totalAdvEmi,'dec');
  animateValue('displayDueEmi',dueEmi,'dec');
  animateValue('displayTotalInterest',totalInterest,'dec');
  
  const tenureLbl=document.getElementById('emiTenureLabel');
  if(tenureLbl) tenureLbl.textContent=`for ${tenure} months`;

  document.querySelectorAll('.rate-chip').forEach(chip=>chip.classList.toggle('active',parseFloat(chip.dataset.dp)===dpPercentVal));
  
  const dpBar=document.getElementById('splitDpBar'), loanBar=document.getElementById('splitLoanBar');
  if(dpBar&&loanBar){
    const targetDpWidth=dpPercentVal;
    const targetLoanWidth=100-dpPercentVal;
    const currentDpWidth=parseFloat(dpBar.style.width)||50;
    const currentLoanWidth=parseFloat(loanBar.style.width)||50;
    
    const animateBar=(bar,from,to)=>{
      let step=0;
      const steps=20;
      const tick=()=>{
        step++;
        const progress=step/steps;
        const easeProgress=progress<.5?2*progress*progress:1-Math.pow(-2*progress+2,2)/2;
        const current=from+((to-from)*easeProgress);
        bar.style.width=current+'%';
        if(step<steps) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    animateBar(dpBar,currentDpWidth,targetDpWidth);
    animateBar(loanBar,currentLoanWidth,targetLoanWidth);
  }

  const preciseAdvEmi = emi+customerExtraAdv;
  const preciseTotalDP = dpAmountOnly+namsari+financeInsurance+preciseAdvEmi+serviceCharge;
  window._lastCalc={bike,mrp,discount,afterDiscount,cashInsurance,financeInsurance,activeInsurance,insuranceType,rate,dpAmountOnly,loanAmount,emi,autoRounding,totalAdvEmi,tenure,namsari,serviceCharge,finalTotalDP,finalTotalDP_A4,preciseAdvEmi,preciseTotalDP};
 }catch(err){
  console.error('calculateFinance() crashed:', err);
  const warnEl = document.getElementById('bikeLoadWarning');
  const textEl = document.getElementById('bikeLoadWarningText');
  if(warnEl && textEl){
    textEl.textContent = 'Calculation error: ' + (err && err.message ? err.message : String(err));
    warnEl.style.display = 'flex';
  }
 }
};

window.syncAllToA4=function(){
  const c=window._lastCalc;
  if(!c) return;
  const fmt=n=>Math.round(n).toLocaleString('en-IN');
  const fmtDec=n=>Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const set=(id,val)=>{const el=document.getElementById(id); if(el) el.innerText=val;};
  const today=new Date();
  const dateStr=today.toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'});

  const custName=document.getElementById('custNameInput')?.value||"--";
  const custPhone=document.getElementById('custPhoneInput')?.value||"--";

  set('a4Date',dateStr); set('a4CustName',custName); set('a4CustPhone',custPhone);
  const dealerName = document.getElementById('fin_dealerNameInput')?.value.trim() || 'Samriddhi And Brothers Auto Pvt. Ltd.';
  set('a4Dealer',dealerName); set('a4Model',c.bike.name);
  set('a4MRP',fmtDec(c.afterDiscount)); set('a4DP',fmtDec(c.dpAmountOnly)); set('a4Loan',fmtDec(c.loanAmount));
  set('a4Rate',c.rate.toFixed(2)); set('a4Tenure',c.tenure); set('a4Ins',fmtDec(c.financeInsurance));
  set('a4AdvEmiAmt',fmtDec(c.totalAdvEmi)); set('a4TotalDP',fmtDec(c.finalTotalDP_A4)); set('a4Namsari',fmtDec(c.namsari));
  // Service charge line — shown only when a charge applies (off/0 => hidden)
  const scShow = (parseFloat(c.serviceCharge)||0) > 0;
  const scPct = Math.round((parseFloat(serviceChargeCfg.percent)||0)*100)/100;
  set('a4ServiceCharge', fmtDec(c.serviceCharge||0));
  const a4scRow=document.getElementById('a4ServiceChargeRow'); if(a4scRow) a4scRow.style.display = scShow ? 'block' : 'none';
  set('p1ServiceCharge', fmtDec(c.serviceCharge||0));
  const p1scRow=document.getElementById('p1ServiceChargeRow'); if(p1scRow) p1scRow.style.display = scShow ? 'block' : 'none';
  // Declaration sentence about the service charge — only when it applies
  ['a4','p1'].forEach(pfx=>{
    const decl=document.getElementById(pfx+'ScDeclare'); if(decl) decl.style.display = scShow ? 'inline' : 'none';
    const pct=document.getElementById(pfx+'ScDeclarePct'); if(pct) pct.textContent = scPct;
  });

  set('a4Date2',dateStr); set('a4CustName2',custName); set('a4Model2',c.bike.name);
  set('a4MRP2',fmt(c.mrp)); set('a4PriceWords',numberToWords(Math.round(c.mrp))+" rupees only.");
  set('a4NetPriceWords',numberToWords(Math.round(c.afterDiscount))+" rupees only.");
  set('a4DiscountWords',numberToWords(Math.round(c.discount))+" rupees only.");

  ['manualChassis','manualEngine','manualReg','manualColor'].forEach((id,i)=>{
    const map=['a4Chassis2','a4Engine2','a4Reg2','a4Color2'];
    const el=document.getElementById(map[i]);
    if(el) el.innerText=document.getElementById(id)?.value||"---";
  });
  const myEl=document.getElementById('a4MakeYear');
  if(myEl) myEl.innerText=document.getElementById('makeYearInput')?.value||String(new Date().getFullYear());

  const a4Row=document.getElementById('a4DiscountRow');
  if(c.discount>0){
    if(a4Row) a4Row.style.display='block';
    set('a4DiscountAmt',fmt(c.discount)); set('a4NetPrice',fmt(c.afterDiscount));
  }else if(a4Row) a4Row.style.display='none';
};

function syncField(srcId,dstId){
  const src=document.getElementById(srcId), dst=document.getElementById(dstId);
  if(src&&dst) dst.innerHTML=src.innerHTML;
}
// Printing the allocation is the dealership's real "this bike is sold"
// moment — so the matching inventory unit (found by chassis) gets marked
// Sold automatically here, tagged as financed through HFL with the
// customer's name, instead of needing a separate manual trip to Inventory
// afterward. Skips quietly if there's no chassis, no matching unit, or the
// unit is already marked Sold (so re-printing never re-stamps the date).
async function markChassisSoldOnPrint(){
  const chassis = document.getElementById('manualChassis')?.value.trim();
  if(!chassis) return;
  const rec = allInventoryRecords().find(r => String(r.chassis||'').trim().toUpperCase() === chassis.toUpperCase());
  if(!rec || rec.status === 'Sold') return;
  const custName = document.getElementById('custNameInput')?.value.trim() || '';
  const collectionName = rec._source === 'hh' ? 'hh_inventory' : 'inventory';
  try{
    await updateDoc(doc(db, collectionName, rec.id), {
      status: 'Sold', customerName: custName || rec.customerName || '',
      soldAt: new Date(), soldFrom: 'HFL',
    });
    logActivity('Sold via DP Allocation print', collectionName, { chassis, customer: custName });
    toast(`Unit marked Sold — HFL${custName ? ', '+custName : ''}.`);
  }catch(e){
    console.error('markChassisSoldOnPrint failed', e);
    toast('Printed, but could not update the inventory status: '+friendlyError(e), 'warn');
  }
}

window.printBothPages=function(){
  const result=validateRequiredFields();
  if(!result.ok){
    showValidationToast(result.msg);
    document.getElementById(result.focus)?.scrollIntoView({behavior:'smooth',block:'center'});
    document.getElementById(result.focus)?.focus();
    return;
  }
  syncAllToA4();
  ['Date','Dealer','CustName','CustPhone','Model','MRP','DP','Loan','Rate','Tenure','Namsari','Ins'].forEach(k=>syncField('a4'+k,'p1'+k));
  syncField('a4AdvEmiAmt','p1AdvEmi'); syncField('a4TotalDP','p1TotalDP');
  syncField('a4ServiceCharge','p1ServiceCharge');
  { const src=document.getElementById('a4ServiceChargeRow'), dst=document.getElementById('p1ServiceChargeRow'); if(src&&dst) dst.style.display=src.style.display; }
  ['Date2','CustName2','Model2','MRP2','PriceWords','Color2','Reg2','Engine2','Chassis2','MakeYear','DiscountAmt','DiscountWords','NetPrice','NetPriceWords'].forEach(k=>{
    const dst='p2'+k.replace('2','');
    syncField('a4'+k,dst);
  });
  const discSrc=document.getElementById('a4DiscountRow'), discDst=document.getElementById('p2DiscountRow');
  if(discSrc&&discDst) discDst.style.display=discSrc.style.display;
  markChassisSoldOnPrint();
  setPrintPageOrientation('portrait');
  window.print();
};

document.addEventListener('input',(e)=>{
  if(e.target.tagName==='INPUT'||e.target.tagName==='SELECT'){
    calculateFinance();
  }
});

initBikesListener();



})();
