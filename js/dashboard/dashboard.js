/* ==========================================================================
   js/dashboard/dashboard.js
   Dashboard — sales trend chart, readiness flags, renderDashboard
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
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
  el.innerHTML = `<div class="flex items-end justify-between gap-2 sm:gap-3 border-b border-slate-100" style="height:108px">` +
    months.map(m=>{
      // Fixed pixel budget for the bar itself (not a % of the flex item's
      // own height) — the flex item also holds the count number and month
      // label above/below the bar, and percentage heights on a child next
      // to other non-percentage siblings don't resolve the same way across
      // browsers. That's exactly why two very different values (48 vs 65)
      // were rendering as visually identical bar heights: both percentages
      // were being clamped against the same available space instead of
      // scaling proportionally against each other. A plain pixel height
      // computed directly from count/max removes that ambiguity entirely.
      // The budget is sized to the container height itself (108px minus
      // room for the number/label text) so the tallest bar actually reaches
      // up near the top instead of leaving empty space above it.
      const BAR_AREA_PX = 68;
      const isZero = !m.count;
      const barPx = isZero ? 7 : Math.max(Math.round((m.count/max)*BAR_AREA_PX), 10);
      const isCurrentMonth = m.year===now.getFullYear() && m.month===now.getMonth();
      const barClass = isZero ? 'bg-slate-100' : (isCurrentMonth ? 'bg-bajaj-blue' : 'bg-blue-200');
      return `
      <div class="flex-1 flex flex-col items-center justify-end h-full gap-1.5">
        <span class="text-xs font-black ${isZero?'text-slate-300':'text-slate-700'}">${m.count}</span>
        <div class="w-full rounded-t-md ${barClass} transition-all" style="height:${barPx}px"></div>
        <span class="text-[10px] font-bold ${isCurrentMonth?'text-bajaj-blue':'text-slate-400'} uppercase">${m.label}</span>
      </div>`;
    }).join('') + `</div>`;
}

const DASH_READY = { bikes:false, inv:false, hh:false, chalans:false, ex:false, exSr:false };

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

function dashAllReady(){ return DASH_READY.bikes && DASH_READY.inv && DASH_READY.hh && DASH_READY.chalans && DASH_READY.ex && DASH_READY.exSr; }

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

function renderDashboardSkeleton(){
  ['dashModelsCount','dashAvailableCount','dashSoldMonthCount','dashChalanMonthCount','dashExchangeCount'].forEach(id=>{
    const el=document.getElementById(id); if(el) el.innerHTML='<span class="skel skel-num"></span>';
  });
  const rev=document.getElementById('dashRevenueMonth'); if(rev) rev.innerHTML='<span class="skel" style="width:120px;height:28px"></span>';
  ['dashSoldTrend','dashRevenueTrend'].forEach(id=>{ const el=document.getElementById(id); if(el) el.innerHTML=''; });
  const hd=document.getElementById('dashSoldHeadline'); if(hd) hd.innerHTML='<span class="skel skel-line" style="width:190px;display:inline-block"></span>';
  const cust=document.getElementById('dashRecentCustomers'); if(cust) cust.innerHTML=Array(5).fill('<span class="skel" style="width:52px;height:52px;border-radius:50%"></span>').join('');
  const tt=document.getElementById('dashTrendTotal'); if(tt) tt.innerHTML='<span class="skel" style="width:130px;height:30px"></span>';
  const chart=document.getElementById('dashSalesTrendChart');
  if(chart) chart.innerHTML='<div class="flex items-end justify-between gap-3" style="height:108px">'+[40,25,60,35,80,55].map(h=>`<div class="flex-1 flex items-end h-full"><span class="skel" style="width:100%;height:${h}%;border-radius:8px 8px 0 0"></span></div>`).join('')+'</div>';
  const tm=document.getElementById('dashTopModels'); if(tm) tm.innerHTML=Array(3).fill('<div class="flex items-center gap-3 py-2"><span class="skel" style="width:44px;height:44px;border-radius:12px"></span><div class="flex-1"><div class="skel skel-line" style="width:70%;margin-bottom:6px"></div><div class="skel skel-line" style="width:40%"></div></div></div>').join('');
  const bs=document.getElementById('dashBusinessSummary'); if(bs) bs.innerHTML=Array(3).fill('<div class="skel skel-line" style="width:100%;height:16px;margin:6px 0"></div>').join('');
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

  const exchangeInStockEl = document.getElementById('dashExchangeCount');
  if(exchangeInStockEl) exchangeInStockEl.textContent = [...exchangeData, ...exchangeSrData].filter(u=>(u.status||'In Stock')==='In Stock').length;

  // "Low stock" as a dashboard-level alert card was more noise than
  // signal — with lots of models in the price list and only a handful
  // ever actually stocked, nearly everything reads "0 left" all the time,
  // which isn't useful information at a glance. Low Stock still lives as
  // a working view inside the Inventory page itself; the dashboard now
  // shows real business numbers instead (see Business Summary below).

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

  // Business Summary — real rupee totals rather than unit counts, since
  // this is the "important hisab" (accounts) a dashboard should actually
  // lead with: what the current floor stock is worth, what's sold so far
  // this month, and what's tied up in exchange units waiting to be
  // resold.
  const summaryEl = document.getElementById('dashBusinessSummary');
  if(summaryEl){
    const priceOf = model => allMasterBikes.find(b=>b.name===resolveModelName(model))?.price || 0;
    const stockValue = [...invData, ...hhInvData]
      .filter(u=>u.status==='Available')
      .reduce((sum,u)=>sum + priceOf(u.model), 0);
    const soldValueThisMonth = [...invData, ...hhInvData]
      .filter(u=>{
        if(u.status!=='Sold' || !u.soldAt) return false;
        const at = u.soldAt?.toDate ? u.soldAt.toDate() : new Date(u.soldAt);
        return at.getMonth()===now.getMonth() && at.getFullYear()===now.getFullYear();
      })
      .reduce((sum,u)=>sum + priceOf(u.model), 0);
    const exchangeValue = [...exchangeData, ...exchangeSrData]
      .filter(u=>(u.status||'In Stock')==='In Stock')
      .reduce((sum,u)=>sum + (Number(u.valuation)||0), 0);
    const rows = [
      { label:'Current Stock Value', sub:`${[...invData, ...hhInvData].filter(u=>u.status==='Available').length} units available`, value:stockValue, icon:'fa-warehouse', color:'#0FA4AF' },
      { label:'Sold This Month', sub:`${soldThisMonth} unit${soldThisMonth!==1?'s':''} sold`, value:soldValueThisMonth, icon:'fa-chart-line', color:'#059669' },
      { label:'Exchange Stock Value', sub:`${[...exchangeData, ...exchangeSrData].filter(u=>(u.status||'In Stock')==='In Stock').length} old bikes in stock (Mela + Showroom)`, value:exchangeValue, icon:'fa-right-left', color:'#EA580C' },
    ];
    summaryEl.innerHTML = rows.map(r=>`
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0" style="background:${r.color}15"><i class="fas ${r.icon} text-sm" style="color:${r.color}"></i></div>
          <div class="min-w-0">
            <div class="text-sm font-bold text-slate-700 truncate">${r.label}</div>
            <div class="text-[11px] text-slate-400">${r.sub}</div>
          </div>
        </div>
        <div class="text-lg font-black text-slate-800 flex-shrink-0">Rs. ${r.value.toLocaleString('en-IN')}</div>
      </div>
    `).join('');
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

  // Recent customers — from Chalan records, most recent unique names first
  const custEl = document.getElementById('dashRecentCustomers');
  if(custEl){
    const seen = new Set();
    const names = [];
    [...chalanData].sort((a,b)=>{
      const ta = (a.createdAt?.toDate ? a.createdAt.toDate() : new Date(a.createdAt||0)).getTime();
      const tb = (b.createdAt?.toDate ? b.createdAt.toDate() : new Date(b.createdAt||0)).getTime();
      return tb-ta;
    }).forEach(c=>{
      const nm = (c.customerName||'').trim();
      if(nm && !seen.has(nm.toLowerCase())){ seen.add(nm.toLowerCase()); names.push(nm); }
    });
    custEl.innerHTML = names.slice(0,5).map(nm=>{
      const initial = nm.charAt(0).toUpperCase();
      const color = AVATAR_COLORS[[...nm].reduce((s,c)=>s+c.charCodeAt(0),0) % AVATAR_COLORS.length];
      return `<div class="sm-avatar-ring" onclick="window.switchSec('customers')">
        <div class="sm-avatar" style="background:${color}">${escapeHtml(initial)}</div>
        <span class="sm-avatar-name">${escapeHtml(nm.split(' ')[0])}</span>
      </div>`;
    }).join('') + `<div class="sm-avatar-ring" onclick="window.switchSec('customers')">
      <div class="sm-view-all"><i class="fas fa-arrow-right text-xs"></i></div>
      <span class="sm-avatar-name">View all</span>
    </div>`;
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
