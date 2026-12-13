/* ==========================================================================
   js/dashboard/dashboard.js
   Dashboard — sales trend chart, readiness flags, renderDashboard
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// The default landing page — a quick pulse-check without needing to visit
// five different sections. Reuses whatever data's already loaded elsewhere
// (Master Price List, Inventory, Chalans, Activity Log) rather than firing
// off its own separate queries.
// Dependency-free bar chart — no charting library is loaded in this app,
// and pulling one in just for six bars isn't worth the extra network
// request. Plain flexbox bars sized by percentage height do the job and
// match the app's own visual style instead of a generic library look.
function renderSalesTrendChart(){
  const el = document.getElementById('dashSalesTrendChart');
  if(!el) return;
  const now = new Date();
  const months = [];
  for(let i=5; i>=0; i--){
    const d = new Date(now.getFullYear(), now.getMonth()-i, 1);
    months.push({ year:d.getFullYear(), month:d.getMonth(), label:d.toLocaleDateString('en-GB',{month:'short'}), count:0 });
  }
  const modelTally = {};
  [...invData, ...hhInvData].forEach(u=>{
    if(u.status!=='Sold' || !u.soldAt) return;
    const at = u.soldAt?.toDate ? u.soldAt.toDate() : new Date(u.soldAt);
    const bucket = months.find(m=>m.year===at.getFullYear() && m.month===at.getMonth());
    if(bucket){
      bucket.count++;
      if(u.model) modelTally[u.model] = (modelTally[u.model]||0)+1;
    }
  });

  const topModelEntry = Object.entries(modelTally).sort((a,b)=>b[1]-a[1])[0];
  const chip = document.getElementById('dashTopModelChip');
  if(chip) chip.innerHTML = topModelEntry ? `<i class="fas fa-crown text-amber-500 mr-1"></i>Top: ${escapeHtml(topModelEntry[0])} (${topModelEntry[1]})` : '';

  const max = Math.max(1, ...months.map(m=>m.count));
  const total = months.reduce((s,m)=>s+m.count,0);
  const totalEl = document.getElementById('dashTrendTotal');
  if(totalEl) totalEl.textContent = `${total} unit${total!==1?'s':''} sold`;
  if(!total){
    el.innerHTML = `<div class="py-8 text-center text-slate-400 text-sm"><i class="fas fa-chart-column text-2xl opacity-25 block mb-2"></i>No sales recorded in the last 6 months yet.</div>`;
    return;
  }
  // Rounded "pill" bars: a fixed-height track with the fill sized as a % of
  // it, so two different values always look proportionally different.
  el.innerHTML = `<div class="dash2-bars">` + months.map(m=>{
    const isNow = m.year===now.getFullYear() && m.month===now.getMonth();
    const pct = m.count ? Math.max(Math.round((m.count/max)*100), 12) : 0;
    return `<div class="dash2-bar${isNow?' is-now':''}">
      <span class="c">${m.count}</span>
      <div class="dash2-bar-track"><div class="dash2-bar-fill" style="height:${pct}%"></div></div>
      <span class="m">${m.label}</span>
    </div>`;
  }).join('') + `</div>`;
}

const DASH_READY = { bikes:false, inv:false, hh:false, chalans:false };

let dashForceReadyTimer = null;

function markDashReady(k){
  DASH_READY[k] = true;
  // Always re-render (not just on the first time this flag flips) — a
  // collection's very first Firestore snapshot can be an empty cache-miss
  // before the real data arrives moments later over the network. With a
  // one-time latch here, that first empty snapshot alone was enough to mark
  // everything "ready" and render real 0s that then never refreshed once
  // the actual data came in, since this function would just return early
  // on every later update. Re-rendering every time costs nothing — this
  // page is cheap to redraw — and it's what actually keeps the numbers
  // honest as data keeps arriving.
  if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
}

function dashAllReady(){ return DASH_READY.bikes && DASH_READY.inv && DASH_READY.hh && DASH_READY.chalans; }

// Safety net: if some collection's listener never fires for any reason
// (a dropped connection, a permissions hiccup, anything), the dashboard
// used to be stuck showing the loading skeleton forever with no way out
// short of a hard refresh. After 8 seconds, force it to render with
// whatever has actually arrived — an honest 0 for a slow collection beats
// an indefinite skeleton.
function startDashForceReadyTimer(){
  if(dashForceReadyTimer) return;
  dashForceReadyTimer = setTimeout(()=>{
    dashForceReadyTimer = null;
    if(dashAllReady()) return;
    Object.keys(DASH_READY).forEach(k=>{ DASH_READY[k] = true; });
    if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
  }, 8000);
}

// ─── Week strip: Mon–Sun, with a dot for days that had a sale / a chalan ───
let dashWeekOffset = 0;
window.dashShiftWeek = (d)=>{ dashWeekOffset = d===0 ? 0 : dashWeekOffset + d; renderDashWeek(); };
function renderDashWeek(){
  const strip = document.getElementById('dashWeekStrip'); if(!strip) return;
  const toDate = v => v?.toDate ? v.toDate() : new Date(v);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - start.getDay() + dashWeekOffset*7);   // weeks start on Sunday
  const sameDay = (a,b)=> a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
  const soldDates = [...invData, ...hhInvData].filter(u=>u.status==='Sold' && u.soldAt).map(u=>toDate(u.soldAt));
  const chalanDates = chalanData.map(c=>toDate(c.createdAt)).filter(d=>!isNaN(d));
  const days = Array.from({length:7}, (_,i)=>{ const d = new Date(start); d.setDate(start.getDate()+i); return d; });
  strip.innerHTML = days.map(d=>{
    const s = soldDates.filter(x=>sameDay(x,d)).length;
    const c = chalanDates.filter(x=>sameDay(x,d)).length;
    const tip = `${s} sold · ${c} chalan`;
    return `<div class="dash2-day${sameDay(d,now)?' is-today':''}" title="${tip}">
      <span class="dn">${d.toLocaleDateString('en-GB',{weekday:'short'})}</span>
      <span class="dd">${d.getDate()}</span>
      <span class="dots"><i class="d d-sale${s?'':' off'}"></i><i class="d d-chalan${c?'':' off'}"></i></span>
    </div>`;
  }).join('');
  const end = days[6];
  const lab = document.getElementById('dashWeekLabel');
  if(lab){
    const sameMonth = start.getMonth()===end.getMonth();
    lab.textContent = sameMonth
      ? `${start.toLocaleDateString('en-GB',{month:'long'})} ${start.getDate()}–${end.getDate()}`
      : `${start.toLocaleDateString('en-GB',{day:'numeric',month:'short'})} – ${end.toLocaleDateString('en-GB',{day:'numeric',month:'short'})}`;
  }
  const mp = document.getElementById('dashWeekMonth');
  if(mp) mp.textContent = dashWeekOffset===0 ? 'This week' : end.toLocaleDateString('en-GB',{month:'short',year:'numeric'});
}
function setDashRing(id, pct, subId, subText){
  const el = document.getElementById(id); if(!el) return;
  el.style.setProperty('--p', pct);
  const n = el.querySelector('span'); if(n) n.textContent = pct + '%';
  const sub = document.getElementById(subId); if(sub) sub.textContent = subText;
}

function renderDashboardSkeleton(){
  ['dashModelsCount','dashAvailableCount','dashSoldMonthCount','dashChalanMonthCount'].forEach(id=>{
    const el=document.getElementById(id); if(el) el.innerHTML='<span class="skel skel-num"></span>';
  });
  const rev=document.getElementById('dashRevenueMonth'); if(rev) rev.innerHTML='<span class="skel" style="width:120px;height:28px"></span>';
  ['dashSoldTrend','dashRevenueTrend'].forEach(id=>{ const el=document.getElementById(id); if(el) el.innerHTML=''; });
  const hd=document.getElementById('dashSoldHeadline'); if(hd) hd.innerHTML='<span class="skel skel-line" style="width:190px;display:inline-block"></span>';
  const cust=document.getElementById('dashRecentCustomers'); if(cust) cust.innerHTML=Array(4).fill('<div class="dash2-cust"><span class="skel" style="width:40px;height:40px;border-radius:14px"></span><div class="dash2-cust-body"><span class="skel skel-line" style="width:55%"></span></div></div>').join('');
  const wk=document.getElementById('dashWeekStrip'); if(wk) wk.innerHTML=Array(7).fill('<span class="skel" style="height:74px;border-radius:16px"></span>').join('');
  const tt=document.getElementById('dashTrendTotal'); if(tt) tt.innerHTML='<span class="skel" style="width:130px;height:30px"></span>';
  const chart=document.getElementById('dashSalesTrendChart');
  if(chart) chart.innerHTML='<div class="flex items-end justify-between gap-3" style="height:108px">'+[40,25,60,35,80,55].map(h=>`<div class="flex-1 flex items-end h-full"><span class="skel" style="width:100%;height:${h}%;border-radius:8px 8px 0 0"></span></div>`).join('')+'</div>';
  const tm=document.getElementById('dashTopModels'); if(tm) tm.innerHTML=Array(3).fill('<div class="flex items-center gap-3 py-2"><span class="skel" style="width:44px;height:44px;border-radius:12px"></span><div class="flex-1"><div class="skel skel-line" style="width:70%;margin-bottom:6px"></div><div class="skel skel-line" style="width:40%"></div></div></div>').join('');
  const ra=document.getElementById('dashRecentActivity'); if(ra) ra.innerHTML='<div class="p-5">'+Array(4).fill('<div class="skel skel-line" style="width:100%;height:14px;margin:12px 0"></div>').join('')+'</div>';
}

function renderDashboard(){
  // Still loading — show the skeleton, don't compute stats from empty arrays.
  if(!dashAllReady()){ renderDashboardSkeleton(); startDashForceReadyTimer(); return; }
  const modelsEl = document.getElementById('dashModelsCount');
  if(modelsEl) modelsEl.textContent = allMasterBikes.length;

  const availableUnits = invData.filter(u=>u.status==='Available' && !u.hhFlag).length
    + hhInvData.filter(u=>u.status==='Available').length;
  const availEl = document.getElementById('dashAvailableCount');
  if(availEl) availEl.textContent = availableUnits;

  const now = new Date();
  const thisMonthChalans = chalanData.filter(c=>{
    const at = c.createdAt?.toDate ? c.createdAt.toDate() : new Date(c.createdAt);
    return at.getMonth()===now.getMonth() && at.getFullYear()===now.getFullYear();
  }).length;
  const chalanEl = document.getElementById('dashChalanMonthCount');
  if(chalanEl) chalanEl.textContent = thisMonthChalans;

  // Sold This Month — a straightforward sales KPI dealership admins expect
  // on a landing page, counted across both Inventory and HH Inventory
  // (mela sales count too) using each unit's soldAt timestamp.
  const soldThisMonth = [...invData, ...hhInvData].filter(u=>{
    if(u.status!=='Sold' || !u.soldAt) return false;
    const at = u.soldAt?.toDate ? u.soldAt.toDate() : new Date(u.soldAt);
    return at.getMonth()===now.getMonth() && at.getFullYear()===now.getFullYear();
  }).length;
  const soldMonthEl = document.getElementById('dashSoldMonthCount');
  if(soldMonthEl) soldMonthEl.textContent = soldThisMonth;

  renderSalesTrendChart();
  renderDashWeek();
  {
    const allUnits = invData.filter(u=>!u.hhFlag).length + hhInvData.length;
    const sellBase = soldThisMonth + availableUnits;
    setDashRing('dashRingSell', sellBase ? Math.round(soldThisMonth/sellBase*100) : 0, 'dashRingSellSub', `${soldThisMonth} sold · ${availableUnits} available`);
    setDashRing('dashRingStock', allUnits ? Math.round(availableUnits/allUnits*100) : 0, 'dashRingStockSub', `${availableUnits} of ${allUnits} units on record`);
  }


  // "Low stock" as a dashboard-level alert card was more noise than
  // signal — with lots of models in the price list and only a handful
  // ever actually stocked, nearly everything reads "0 left" all the time,
  // which isn't useful information at a glance. Low Stock still lives as
  // a working view inside the Inventory page itself; the dashboard now
  // is left out of the dashboard.

  // Model Mismatches ties the Model Aliases tool into the landing page —
  // Master-only, same as the page itself, so it's just hidden rather than
  // shown with a dead-end click for a Normal ID. Only surfaces as an
  // "attention" item when there's actually something to resolve — an
  // alert card sitting at 0 doesn't need anyone's attention.
  const isMaster = currentUserRole === 'owner';
  const mismatchAlertCard = document.getElementById('dashMismatchAlertCard');
  if(mismatchAlertCard) mismatchAlertCard.classList.toggle('hidden', !(isMaster && modelMismatches.length));
  const mismatchCountEl = document.getElementById('dashMismatchCount');
  if(mismatchCountEl) mismatchCountEl.textContent = modelMismatches.length;

  const attentionWrap = document.getElementById('dashAttentionWrap');
  if(attentionWrap){
    attentionWrap.classList.toggle('hidden', !(isMaster && modelMismatches.length>0));
  }

  const recentList = document.getElementById('dashRecentActivity');
  if(recentList){
    const base = isMaster ? activityLogData : activityLogData.filter(a=>a.action!=='Login');
    const recent = (isMaster ? base : base.filter(a=>a.by===(currentUserEmail||currentUserName))).slice(0,6);
    if(!recent.length){
      recentList.innerHTML = `<div class="py-10 text-center text-slate-400"><p class="text-sm">No recent activity yet.</p></div>`;
    } else {
      recentList.innerHTML = recent.map(a=>{
        const at = a.at?.toDate ? a.at.toDate() : new Date(a.at);
        const bits = [];
        if(a.model) bits.push(escapeHtml(a.model));
        if(a.chassis) bits.push(`<span class="font-mono text-slate-500">(${escapeHtml(a.chassis)})</span>`);
        if(a.customerName) bits.push(escapeHtml(a.customerName));
        const what = bits.join(' ');
        const where = TRASH_LABELS[a.collection] || a.collection || '';
        const byName = (a.by||'?').trim();
        const byInitial = byName.charAt(0).toUpperCase();
        const byColor = AVATAR_COLORS[[...byName].reduce((s,c)=>s+c.charCodeAt(0),0) % AVATAR_COLORS.length];
        return `<div class="flex items-start gap-3 px-5 py-3.5 border-b border-slate-50 last:border-0">
          <div class="w-8 h-8 rounded-full flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0" style="background:${byColor}">${escapeHtml(byInitial)}</div>
          <div class="min-w-0">
            <div class="text-xs text-slate-700"><b>${escapeHtml(a.action||'')}</b>${where?' <span class="text-slate-400">in '+escapeHtml(where)+'</span>':''}${what?' — '+what:''}</div>
            <div class="text-[10px] text-slate-400">${at.toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}, ${at.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</div>
          </div>
        </div>`;
      }).join('');
    }
  }

  // ─── Soft Minimal redesign additions (additive — nothing above this
  // point was removed, these just feed the new hero stats / recent
  // customers / top models blocks in the redesigned markup). ───
  const priceOfSM = model => allMasterBikes.find(b=>b.name===resolveModelName(model))?.price || 0;
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth()-1, 1);
  const soldPrevMonthUnits = [...invData, ...hhInvData].filter(u=>{
    if(u.status!=='Sold' || !u.soldAt) return false;
    const at = u.soldAt?.toDate ? u.soldAt.toDate() : new Date(u.soldAt);
    return at.getMonth()===prevMonthDate.getMonth() && at.getFullYear()===prevMonthDate.getFullYear();
  });
  const soldPrevMonthCount = soldPrevMonthUnits.length;
  const soldPrevMonthValue = soldPrevMonthUnits.reduce((s,u)=>s+priceOfSM(u.model),0);
  const soldThisMonthValue = [...invData, ...hhInvData].filter(u=>{
    if(u.status!=='Sold' || !u.soldAt) return false;
    const at = u.soldAt?.toDate ? u.soldAt.toDate() : new Date(u.soldAt);
    return at.getMonth()===now.getMonth() && at.getFullYear()===now.getFullYear();
  }).reduce((s,u)=>s+priceOfSM(u.model),0);

  function trendPillHTML(curr, prev){
    const pct = prev ? Math.round(((curr-prev)/prev)*100) : (curr>0 ? 100 : 0);
    const isUp = pct>=0;
    return `<span class="sm-trend ${isUp?'up':'down'}"><i class="fas fa-arrow-${isUp?'up':'down'}"></i>${Math.abs(pct)}%</span>`;
  }
  const revenueEl = document.getElementById('dashRevenueMonth');
  if(revenueEl) revenueEl.textContent = `Rs. ${soldThisMonthValue.toLocaleString('en-IN')}`;
  const soldTrendEl = document.getElementById('dashSoldTrend');
  if(soldTrendEl) soldTrendEl.innerHTML = trendPillHTML(soldThisMonth, soldPrevMonthCount);
  const revTrendEl = document.getElementById('dashRevenueTrend');
  if(revTrendEl) revTrendEl.innerHTML = trendPillHTML(soldThisMonthValue, soldPrevMonthValue);
  const headlineEl = document.getElementById('dashSoldHeadline');
  if(headlineEl) headlineEl.textContent = `${soldThisMonth} unit${soldThisMonth!==1?'s':''} sold this month!`;

  // Recent customers — newest buyers first, one row per person. Chalan
  // records store the name as `custName`; Sold units store `customerName`,
  // so both sources are read (a name seen twice shows once, newest wins).
  const custEl = document.getElementById('dashRecentCustomers');
  if(custEl){
    const toD = v => v?.toDate ? v.toDate() : new Date(v||0);
    const feed = [
      ...chalanData.map(c=>({ name:String(c.custName||c.customerName||'').trim(), at:toD(c.createdAt), model:c.model||'', tag:'Chalan' })),
      ...[...invData, ...hhInvData].filter(u=>u.status==='Sold' && u.customerName).map(u=>({ name:String(u.customerName).trim(), at:toD(u.soldAt||u.updatedAt), model:u.model||'', tag:'Sold' }))
    ].filter(x=>x.name).sort((a,b)=>b.at-a.at);
    const seen = new Set(); const rows = [];
    feed.forEach(x=>{ const k = x.name.toLowerCase(); if(!seen.has(k)){ seen.add(k); rows.push(x); } });
    custEl.innerHTML = rows.length ? rows.slice(0,4).map(x=>{
      const color = AVATAR_COLORS[[...x.name].reduce((s,c)=>s+c.charCodeAt(0),0) % AVATAR_COLORS.length];
      const when = isNaN(x.at) || x.at.getTime()===0 ? '' : x.at.toLocaleDateString('en-GB',{day:'2-digit',month:'short'});
      const sub = [x.model, when].filter(Boolean).map(escapeHtml).join(' · ');
      return `<div class="dash2-cust" onclick="window.switchSec('customers')">
        <div class="dash2-cust-av" style="background:${color}">${escapeHtml(x.name.charAt(0).toUpperCase())}</div>
        <div class="dash2-cust-body">
          <div class="dash2-cust-name">${escapeHtml(x.name)}</div>
          <div class="dash2-cust-sub">${sub || '&nbsp;'}</div>
        </div>
        <span class="dash2-cust-tag ${x.tag==='Sold'?'is-sold':'is-chalan'}">${x.tag}</span>
      </div>`;
    }).join('') + `<button type="button" class="dash2-btn-line" onclick="window.switchSec('customers')">View all customers</button>`
    : `<div class="py-6 text-center text-sm" style="color:var(--d-mute)">No customers yet.</div>`;
  }

  // Top Models — best sellers over the same 6-month window as the chart above
  const topModelsEl = document.getElementById('dashTopModels');
  if(topModelsEl){
    const win = [];
    for(let i=5; i>=0; i--){ const d = new Date(now.getFullYear(), now.getMonth()-i, 1); win.push({y:d.getFullYear(), m:d.getMonth()}); }
    const tally = {};
    [...invData, ...hhInvData].forEach(u=>{
      if(u.status!=='Sold' || !u.soldAt || !u.model) return;
      const at = u.soldAt?.toDate ? u.soldAt.toDate() : new Date(u.soldAt);
      if(win.some(w=>w.y===at.getFullYear() && w.m===at.getMonth())) tally[u.model] = (tally[u.model]||0)+1;
    });
    const top = Object.entries(tally).sort((a,b)=>b[1]-a[1]).slice(0,3);
    if(!top.length){
      topModelsEl.innerHTML = `<div class="py-8 text-center text-slate-400 text-sm">No sales yet.</div>`;
    } else {
      topModelsEl.innerHTML = top.map(([model,count])=>{
        const avail = [...invData.filter(u=>!u.hhFlag), ...hhInvData].filter(u=>u.model===model && u.status==='Available').length;
        const price = priceOfSM(model);
        const color = AVATAR_COLORS[[...model].reduce((s,c)=>s+c.charCodeAt(0),0) % AVATAR_COLORS.length];
        return `<div class="sm-product-row">
          <div class="sm-product-icon" style="background:${color}"><i class="fas fa-motorcycle"></i></div>
          <div class="flex-1 min-w-0">
            <div class="text-sm font-bold text-slate-800 truncate">${escapeHtml(model)}</div>
            <div class="text-[11px] text-slate-400">${count} sold · last 6 months</div>
          </div>
          <div class="text-right flex-shrink-0">
            <div class="text-sm font-black text-slate-800">Rs. ${price.toLocaleString('en-IN')}</div>
            <span class="sm-badge ${avail>0?'in':'out'}">${avail>0? avail+' in stock':'Out of stock'}</span>
          </div>
        </div>`;
      }).join('');
    }
  }
}
