/* ==========================================================================
   js/tools/personal-emi.js — Personal EMI Calculator (redesign)
   Open to every team member. Pure client-side maths; nothing is saved or sent.
   • EMI calculator: price + down payment (% / Rs) or loan only
   • "What can I afford?": monthly budget -> max loan / price
   • Reducing-balance or flat rate · tenure in months/years · fee · advance EMIs
   • Sliders stay in sync with the typed values (typed values may go beyond them)
   ========================================================================== */
'use strict';
(function(){
  const root = document.getElementById('peRoot');
  if(!root) return;

  const DEF = { mode:'emi', basis:'price', dpType:'pct', feeType:'pct', tUnit:'m', rType:'reducing', tab:'cmp', schedMode:'y' };
  // A ready-made example so the page opens with a real calculation (price 3,00,000 · 50 % DP · 9.99 % · 60 months)
  const EXAMPLE = { price:'3,00,000', loan:'1,50,000', budget:'8,000', dp:'50', rate:'9.99', tenure:'60' };
  const S = Object.assign({ vals:{ price:EXAMPLE.price, loan:EXAMPLE.loan, budget:EXAMPLE.budget }, example:true }, DEF);
  const TENURES = [12, 24, 36, 48, 60, 72, 84];
  const DP_CHIPS = [0, 10, 20, 30, 40, 50, 60];
  const C = 2 * Math.PI * 48;                          // donut circumference

  const $ = id => document.getElementById(id);
  const fmt = n => 'Rs ' + Math.round(isFinite(n) ? n : 0).toLocaleString('en-IN');
  const num = id => { const el = $(id); return el ? (parseFloat(String(el.value).replace(/,/g, '')) || 0) : 0; };
  const key = () => S.mode === 'afford' ? 'budget' : (S.basis === 'loan' ? 'loan' : 'price');
  const LABEL = { price:'Price / cost', loan:'Loan amount', budget:'Monthly EMI I can pay' };
  const PH    = { price:'e.g. 250,000', loan:'e.g. 125,000', budget:'e.g. 8,000' };

  root.innerHTML = `
  <div class="pe">
    <div class="pe-card pe-inp">
      <div class="pe-tabs" id="peModes">
        <button type="button" data-mode="emi" class="on"><i class="fas fa-calculator"></i> EMI calculator</button>
        <button type="button" data-mode="afford"><i class="fas fa-wallet"></i> What can I afford?</button>
      </div>

      <div class="pe-sec">
        <div class="pe-h"><i class="fas fa-sack-dollar"></i><span id="peAmtTitle">What are you financing?</span>
          <span class="pe-seg" id="peBasis" style="margin-left:auto"><button type="button" data-v="price" class="on">Price + DP</button><button type="button" data-v="loan">Loan only</button></span></div>
        <div class="pe-row"><span class="pe-lab" id="peAmtLab">Price / cost</span></div>
        <div class="pe-in"><input id="pe_amt" type="text" inputmode="decimal" autocomplete="off" placeholder="e.g. 250,000"><span class="u">Rs</span></div>
        <input id="pe_amtS" type="range" min="0" max="5000000" step="5000" value="0" aria-label="Amount">
        <div id="peDpBox" style="margin-top:14px">
          <div class="pe-row"><span class="pe-lab" id="peDpLab">Down payment</span>
            <span class="pe-seg" id="peDpType"><button type="button" data-v="pct" class="on">%</button><button type="button" data-v="rs">Rs</button></span></div>
          <div class="pe-in sm"><input id="pe_dp" type="text" inputmode="decimal" autocomplete="off" placeholder="50"><span class="u" id="peDpU">%</span></div>
          <div class="pe-chips" id="peDpChips"></div>
        </div>
        <div class="pe-info" id="peInfo"></div>
      </div>

      <div class="pe-sec">
        <div class="pe-h"><i class="fas fa-percent"></i><span>Loan terms</span>
          <span class="pe-seg" id="peRType" style="margin-left:auto"><button type="button" data-v="reducing" class="on">Reducing</button><button type="button" data-v="flat">Flat</button></span></div>
        <div class="pe-row"><span class="pe-lab">Interest rate</span></div>
        <div class="pe-in sm"><input id="pe_rate" type="text" inputmode="decimal" autocomplete="off" placeholder="12"><span class="u">% p.a.</span></div>
        <input id="pe_rateS" type="range" min="0" max="30" step="0.25" value="12" aria-label="Interest rate">
        <div class="pe-row" style="margin-top:14px"><span class="pe-lab">Tenure</span>
          <span class="pe-seg" id="peTUnit"><button type="button" data-v="m" class="on">Months</button><button type="button" data-v="y">Years</button></span></div>
        <div class="pe-in sm"><input id="pe_tenure" type="text" inputmode="decimal" autocomplete="off" placeholder="60"><span class="u" id="peTU">months</span></div>
        <input id="pe_tenureS" type="range" min="1" max="120" step="1" value="60" aria-label="Tenure">
        <div class="pe-chips" id="peChips"></div>
      </div>

      <div class="pe-sec" id="peAdvWrap">
        <details class="pe-adv">
          <summary><i class="fas fa-sliders" style="color:#0B8790"></i> Extras (fee, insurance, advance EMIs)</summary>
          <div class="pe-adv-body">
            <div>
              <div class="pe-row"><span class="pe-lab">Processing fee (paid upfront)</span>
                <span class="pe-seg" id="peFeeType"><button type="button" data-v="pct" class="on">% of loan</button><button type="button" data-v="rs">Rs</button></span></div>
              <div class="pe-in sm"><input id="pe_fee" type="text" inputmode="decimal" autocomplete="off" placeholder="0"><span class="u" id="peFeeU">%</span></div>
            </div>
            <div class="pe-two">
              <div><div class="pe-row"><span class="pe-lab">Extra financed charges</span></div>
                <div class="pe-in sm"><input id="pe_extra" type="text" inputmode="decimal" autocomplete="off" placeholder="0"><span class="u">Rs</span></div></div>
              <div><div class="pe-row"><span class="pe-lab">EMIs paid in advance</span></div>
                <div class="pe-in sm"><input id="pe_adv" type="text" inputmode="decimal" autocomplete="off" placeholder="0"><span class="u">EMIs</span></div></div>
            </div>
          </div>
        </details>
      </div>

      <div class="pe-actions">
        <button type="button" class="pe-btn pri" id="peCopy"><i class="fas fa-copy"></i> Copy summary</button>
        <button type="button" class="pe-btn" id="peWa"><i class="fab fa-whatsapp"></i> WhatsApp</button>
        <button type="button" class="pe-btn" id="peReset"><i class="fas fa-rotate-left"></i> Reset</button>
      </div>
      <div class="pe-note">Reducing = standard bank EMI (interest on the remaining balance). Flat = interest on the full loan for the whole tenure. Fee and advance EMIs are paid upfront; extra charges (e.g. insurance) are added to the loan. Estimates only.</div>
    </div>

    <div class="pe-hero" id="peHero">
      <div class="pe-hero-top">
        <div class="pe-donut">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="48" fill="none" stroke="#FFB13D" stroke-width="14"></circle>
            <circle id="peArc" cx="60" cy="60" r="48" fill="none" stroke="#35BFD3" stroke-width="14" stroke-linecap="butt" stroke-dasharray="0 ${C.toFixed(2)}"></circle>
          </svg>
          <div class="ctr"><b id="peCtr">—</b><span id="peCtrS">tenure</span></div>
        </div>
        <div style="min-width:0">
          <div class="pe-ex" id="peEx"><i class="fas fa-lightbulb"></i> Example — type your own numbers</div>
          <div class="pe-h-k" id="peHK">Monthly EMI</div>
          <div class="pe-h-big" id="peBig">—</div>
          <div class="pe-h-sub" id="peSub">Fill in the details to see the result.</div>
        </div>
      </div>
      <div class="pe-leg" id="peLeg"></div>
      <div class="pe-stats" id="peStats"></div>
      <div class="pe-warn" id="peWarn"></div>
    </div>

    <div class="pe-card pe-more">
      <div class="pe-tabs" id="peTabs">
        <button type="button" data-tab="cmp" class="on">Compare tenures</button>
        <button type="button" data-tab="sched">Payment schedule</button>
      </div>
      <div id="peTabCmp"><div class="pe-tw"><table class="pe-t"><thead id="peCmpHead"></thead><tbody id="peCmpBody"></tbody></table></div></div>
      <div id="peTabSched" style="display:none">
        <div style="margin-bottom:10px"><span class="pe-seg" id="peSchedMode"><button type="button" data-v="y" class="on">Yearly</button><button type="button" data-v="m">Monthly</button></span><span class="pe-sched-note" id="peSchedNote"></span></div>
        <div class="pe-tw"><table class="pe-t"><thead><tr><th id="peSchedTh">#</th><th>EMI</th><th>Principal</th><th>Interest</th><th>Balance</th></tr></thead><tbody id="peSchedBody"></tbody><tfoot id="peSchedFoot"></tfoot></table></div></div>
    </div>
  </div>`;

  /* ── maths ── */
  function emiFor(P, a, n, type){
    if(P <= 0 || n <= 0) return 0;
    if(type === 'flat') return (P + P * (a / 100) * (n / 12)) / n;
    const r = a / 1200; if(r === 0) return P / n;
    const f = Math.pow(1 + r, n); return P * r * f / (f - 1);
  }
  function loanFor(emi, a, n, type){
    if(emi <= 0 || n <= 0) return 0;
    if(type === 'flat') return emi * n / (1 + (a / 100) * (n / 12));
    const r = a / 1200; if(r === 0) return emi * n;
    const f = Math.pow(1 + r, n); return emi * (f - 1) / (r * f);
  }
  function read(){
    const rawT = num('pe_tenure');
    const n = Math.round(S.tUnit === 'y' ? rawT * 12 : rawT);
    const a = Math.max(0, Math.min(100, num('pe_rate')));
    const out = { n, a, type: S.rType, warn: '' };
    if(n < 1 || n > 480) out.warn = 'Tenure should be between 1 and 480 months.';
    const amt = num('pe_amt'), dpv = num('pe_dp');
    if(S.mode === 'emi'){
      let price = 0, dp = 0, base;
      if(S.basis === 'price'){
        price = amt;
        dp = S.dpType === 'pct' ? price * Math.min(100, dpv) / 100 : Math.min(price, dpv);
        base = Math.max(0, price - dp);
      } else base = amt;
      const loan = base + num('pe_extra');
      const fee = S.feeType === 'pct' ? loan * num('pe_fee') / 100 : num('pe_fee');
      const emi = emiFor(loan, a, n, S.rType), adv = Math.max(0, Math.round(num('pe_adv'))), total = emi * n;
      Object.assign(out, { price, dp, loan, fee, emi, adv, total, interest: Math.max(0, total - loan), upfront: dp + fee + adv * emi });
    } else {
      const loan = loanFor(amt, a, n, S.rType);
      let price, dp;
      if(S.dpType === 'pct'){ const d = Math.min(99.99, dpv); price = loan / (1 - d / 100); dp = price - loan; }
      else { dp = dpv; price = loan + dp; }
      const total = amt * n;
      Object.assign(out, { budget: amt, loan, price, dp, total, interest: Math.max(0, total - loan), emi: amt });
    }
    return out;
  }

  /* ── sliders ── */
  function paintSlider(el){
    const min = +el.min, max = +el.max, v = Math.max(min, Math.min(max, +el.value || 0));
    el.style.setProperty('--pct', (max > min ? (v - min) / (max - min) * 100 : 0) + '%');
  }
  function syncSliders(){
    const k = key(), step = k === 'budget' ? 500 : 5000, base = k === 'budget' ? 100000 : 5000000;
    const amt = $('pe_amtS'), v = num('pe_amt');
    amt.step = step; amt.max = Math.max(base, Math.ceil(v * 1.25 / step) * step); amt.value = v; paintSlider(amt);
    const rt = $('pe_rateS'); rt.max = Math.max(30, Math.ceil(num('pe_rate'))); rt.value = num('pe_rate'); paintSlider(rt);
    const tn = $('pe_tenureS'), yrs = S.tUnit === 'y';
    tn.min = yrs ? 0.5 : 1; tn.step = yrs ? 0.5 : 1;
    tn.max = Math.max(yrs ? 30 : 120, Math.ceil(num('pe_tenure'))); tn.value = num('pe_tenure'); paintSlider(tn);
  }

  /* ── view state ── */
  function show(id, on){ const el = $(id); if(el) el.style.display = on ? '' : 'none'; }
  function applyView(){
    const emi = S.mode === 'emi', price = S.basis === 'price', k = key();
    show('peBasis', emi);
    show('peDpBox', (emi && price) || !emi);
    show('peAdvWrap', emi);
    $('peAmtLab').textContent = LABEL[k];
    $('pe_amt').placeholder = PH[k];
    $('pe_amt').nextElementSibling.textContent = 'Rs';
    $('peAmtTitle').textContent = emi ? 'What are you financing?' : 'Your monthly budget';
    $('peDpLab').textContent = emi ? 'Down payment' : 'Down payment (to find the price)';
    $('peDpU').textContent = S.dpType === 'pct' ? '%' : 'Rs';
    $('peFeeU').textContent = S.feeType === 'pct' ? '%' : 'Rs';
    $('peTU').textContent = S.tUnit === 'y' ? 'years' : 'months';
    document.querySelectorAll('#peModes button').forEach(b => b.classList.toggle('on', b.dataset.mode === S.mode));
    document.querySelectorAll('#peTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
    show('peTabCmp', S.tab === 'cmp'); show('peTabSched', S.tab === 'sched');
    [['peBasis','basis'],['peDpType','dpType'],['peFeeType','feeType'],['peTUnit','tUnit'],['peRType','rType'],['peSchedMode','schedMode']].forEach(([id,k2]) =>
      document.querySelectorAll('#' + id + ' button').forEach(b => b.classList.toggle('on', b.dataset.v === S[k2])));
    $('peChips').innerHTML = TENURES.map(t => `<button type="button" class="pe-chip" data-t="${t}">${t >= 12 && t % 12 === 0 ? (t / 12) + ' yr' : t + ' mo'}</button>`).join('');
    const dpv = num('pe_dp');
    $('peDpChips').innerHTML = DP_CHIPS.map(p => `<button type="button" class="pe-chip${S.dpType === 'pct' && dpv === p ? ' on' : ''}" data-dp="${p}">${p}%</button>`).join('');
  }

  const stat = (k, v) => `<div class="pe-stat"><div class="k">${k}</div><div class="v">${v}</div></div>`;
  let lastSummary = '';

  function render(){
    syncSliders();
    const r = read();
    const emiMode = S.mode === 'emi';
    const ok = r.n >= 1 && r.n <= 480 && r.loan > 0 && (emiMode || r.budget > 0);
    const tl = r.n >= 12 && r.n % 12 === 0 ? (r.n / 12) + ' yr' : r.n + ' mo';
    $('peWarn').style.display = r.warn ? 'block' : 'none'; $('peWarn').textContent = r.warn;
    document.querySelectorAll('#peChips .pe-chip').forEach(c => c.classList.toggle('on', Number(c.dataset.t) === r.n));
    const dpv = num('pe_dp');
    document.querySelectorAll('#peDpChips .pe-chip').forEach(c => c.classList.toggle('on', S.dpType === 'pct' && dpv === Number(c.dataset.dp)));
    $('peHK').textContent = emiMode ? 'Monthly EMI' : 'Maximum loan you can afford';
    $('peEx').style.display = S.example ? '' : 'none';
    $('peInfo').textContent = (emiMode && S.basis === 'price' && r.price > 0) ? `Down payment ${fmt(r.dp)}  ·  Loan ${fmt(r.loan - num('pe_extra'))}` : '';

    if(!ok){
      $('peBig').textContent = '—'; $('peSub').textContent = 'Fill in the details to see the result.';
      $('peArc').setAttribute('stroke-dasharray', '0 ' + C.toFixed(2)); $('peCtr').textContent = '—';
      $('peLeg').innerHTML = ''; $('peStats').innerHTML = '';
      $('peCmpHead').innerHTML = ''; $('peCmpBody').innerHTML = ''; $('peSchedBody').innerHTML = ''; $('peSchedFoot').innerHTML = ''; $('peSchedNote').textContent = '';
      lastSummary = ''; return;
    }
    const pShare = Math.max(0, Math.min(100, r.loan / (r.loan + r.interest) * 100));
    const rt = r.type === 'flat' ? 'flat' : 'reducing';
    $('peArc').setAttribute('stroke-dasharray', (pShare / 100 * C).toFixed(2) + ' ' + C.toFixed(2));
    $('peCtr').textContent = tl;
    $('peBig').textContent = fmt(emiMode ? r.emi : r.loan);
    $('peSub').textContent = emiMode ? `for ${tl} @ ${r.a}% ${rt} on ${fmt(r.loan)}` : `paying ${fmt(r.budget)} / month for ${tl} @ ${r.a}% ${rt}`;
    $('peLeg').innerHTML = `<span><b style="background:#35BFD3"></b>Principal ${pShare.toFixed(0)}%</span><span><b style="background:#FFB13D"></b>Interest ${(100 - pShare).toFixed(0)}%</span>`;

    if(emiMode){
      $('peStats').innerHTML =
        stat('Loan amount', fmt(r.loan)) + stat('Total interest', fmt(r.interest)) +
        stat('Total repayment', fmt(r.total)) +
        (S.basis === 'price' ? stat('Down payment', fmt(r.dp)) : stat('Interest / loan', (r.interest / r.loan * 100).toFixed(1) + '%')) +
        stat('Upfront cash', fmt(r.upfront)) + stat('Total cost (all-in)', fmt(r.dp + r.fee + r.total));
      lastSummary = ['Personal EMI estimate',
        S.basis === 'price' ? `Price: ${fmt(r.price)} | Down payment: ${fmt(r.dp)}` : '',
        `Loan: ${fmt(r.loan)} @ ${r.a}% (${rt}) for ${tl}`, `EMI: ${fmt(r.emi)} / month`,
        `Total interest: ${fmt(r.interest)} | Total repayment: ${fmt(r.total)}`,
        r.fee ? `Processing fee: ${fmt(r.fee)}` : '', r.adv ? `Advance EMIs: ${r.adv}` : ''].filter(Boolean).join('\n');
    } else {
      $('peStats').innerHTML = stat('You can buy up to', fmt(r.price)) + stat('Down payment needed', fmt(r.dp)) +
        stat('Total interest', fmt(r.interest)) + stat('Total repayment', fmt(r.total));
      lastSummary = ['Affordability estimate', `Budget: ${fmt(r.budget)} / month for ${tl} @ ${r.a}% (${rt})`,
        `Max loan: ${fmt(r.loan)}`, `Can buy up to: ${fmt(r.price)} (down payment ${fmt(r.dp)})`, `Total interest: ${fmt(r.interest)}`].join('\n');
    }

    /* tenure comparison */
    const list = TENURES.includes(r.n) ? TENURES.slice() : TENURES.concat([r.n]).sort((x, y) => x - y);
    if(emiMode){
      $('peCmpHead').innerHTML = '<tr><th>Tenure</th><th>EMI</th><th>Interest</th><th>Total</th></tr>';
      $('peCmpBody').innerHTML = list.map(t => { const e = emiFor(r.loan, r.a, t, r.type), tot = e * t;
        return `<tr${t === r.n ? ' class="hl"' : ''}><td>${t} mo</td><td>${fmt(e)}</td><td>${fmt(tot - r.loan)}</td><td>${fmt(tot)}</td></tr>`; }).join('');
    } else {
      $('peCmpHead').innerHTML = '<tr><th>Tenure</th><th>Max loan</th><th>Interest</th><th>Can buy</th></tr>';
      $('peCmpBody').innerHTML = list.map(t => { const L = loanFor(r.budget, r.a, t, r.type), tot = r.budget * t;
        const P = S.dpType === 'pct' ? L / (1 - Math.min(99.99, num('pe_dp')) / 100) : L + num('pe_dp');
        return `<tr${t === r.n ? ' class="hl"' : ''}><td>${t} mo</td><td>${fmt(L)}</td><td>${fmt(tot - L)}</td><td>${fmt(P)}</td></tr>`; }).join('');
    }

    /* schedule (monthly rows, or rolled up per year) */
    const data = []; let bal = r.loan; const mr = r.a / 1200;
    for(let m = 1; m <= r.n; m++){
      let interest, principal;
      if(r.type === 'flat'){ interest = r.interest / r.n; principal = r.loan / r.n; }
      else { interest = bal * mr; principal = r.emi - interest; }
      if(m === r.n) principal = bal;
      bal = Math.max(0, bal - principal);
      data.push({ m, principal, interest, bal });
    }
    $('peSchedTh').textContent = S.schedMode === 'y' ? 'Year' : 'Month';
    const totP = data.reduce((a, d) => a + d.principal, 0), totI = data.reduce((a, d) => a + d.interest, 0);
    $('peSchedFoot').innerHTML = `<tr><td>Total</td><td>${fmt(totP + totI)}</td><td>${fmt(totP)}</td><td>${fmt(totI)}</td><td>—</td></tr>`;
    $('peSchedNote').textContent = S.schedMode === 'y' ? Math.ceil(r.n / 12) + ' year' + (r.n > 12 ? 's' : '') : r.n + ' months';
    if(S.schedMode === 'y'){
      const years = [];
      data.forEach(d => { const y = Math.ceil(d.m / 12); const o = years[y - 1] || (years[y - 1] = { y, principal: 0, interest: 0, bal: 0 }); o.principal += d.principal; o.interest += d.interest; o.bal = d.bal; });
      $('peSchedBody').innerHTML = years.map(o => `<tr><td>${o.y}</td><td>${fmt(o.principal + o.interest)}</td><td>${fmt(o.principal)}</td><td>${fmt(o.interest)}</td><td>${fmt(o.bal)}</td></tr>`).join('');
    } else {
      $('peSchedBody').innerHTML = data.map(d => `<tr><td>${d.m}</td><td>${fmt(d.principal + d.interest)}</td><td>${fmt(d.principal)}</td><td>${fmt(d.interest)}</td><td>${fmt(d.bal)}</td></tr>`).join('');
    }
  }

  const update = () => { applyView(); render(); };
  const toast_ = (m, t) => { if(typeof toast === 'function') toast(m, t); };

  /* ── events ── */
  root.addEventListener('input', e => {
    const t = e.target;
    S.example = false;
    if(t.id === 'pe_amtS'){ $('pe_amt').value = Number(t.value).toLocaleString('en-IN'); }
    else if(t.id === 'pe_rateS'){ $('pe_rate').value = t.value; }
    else if(t.id === 'pe_tenureS'){ $('pe_tenure').value = t.value; }
    if(t.matches('input')) render();
  });
  root.addEventListener('focusout', e => {
    const el = e.target;
    if(!el.matches || !el.matches('input[type=text]')) return;
    const v = parseFloat(String(el.value).replace(/,/g, ''));
    if(!isFinite(v)) return;
    const money = el.id === 'pe_amt' || el.id === 'pe_extra' || (el.id === 'pe_dp' && S.dpType === 'rs') || (el.id === 'pe_fee' && S.feeType === 'rs');
    if(money) el.value = v.toLocaleString('en-IN');
  });
  function setKeyAndSwitch(fn){ S.vals[key()] = $('pe_amt').value; fn(); $('pe_amt').value = S.vals[key()] || ''; update(); }
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    if(b.dataset.mode){ if(b.dataset.mode !== S.mode) setKeyAndSwitch(() => { S.mode = b.dataset.mode; }); return; }
    if(b.dataset.tab){ S.tab = b.dataset.tab; update(); return; }
    if(b.dataset.dp !== undefined){ S.example = false; S.dpType = 'pct'; $('pe_dp').value = b.dataset.dp; update(); return; }
    if(b.dataset.t){ S.example = false; S.tUnit = 'm'; $('pe_tenure').value = b.dataset.t; update(); return; }
    const seg = b.closest('.pe-seg');
    if(seg){
      const map = { peBasis:'basis', peDpType:'dpType', peFeeType:'feeType', peTUnit:'tUnit', peRType:'rType', peSchedMode:'schedMode' };
      const k = map[seg.id]; if(!k || S[k] === b.dataset.v) return;
      if(k === 'basis') return setKeyAndSwitch(() => { S.basis = b.dataset.v; });
      if(k === 'tUnit'){ const t = num('pe_tenure'); $('pe_tenure').value = b.dataset.v === 'y' ? String(+(t / 12).toFixed(2)) : String(Math.round(t * 12)); }
      S[k] = b.dataset.v; update(); return;
    }
    if(b.id === 'peReset'){
      Object.assign(S, DEF); S.example = true; S.vals = { price:EXAMPLE.price, loan:EXAMPLE.loan, budget:EXAMPLE.budget };
      $('pe_amt').value = S.vals.price; $('pe_extra').value = ''; $('pe_adv').value = '';
      $('pe_dp').value = EXAMPLE.dp; $('pe_rate').value = EXAMPLE.rate; $('pe_tenure').value = EXAMPLE.tenure; $('pe_fee').value = '0';
      update(); return;
    }
    if(b.id === 'peCopy'){
      if(!lastSummary) return toast_('Nothing to copy yet', 'err');
      (navigator.clipboard ? navigator.clipboard.writeText(lastSummary) : Promise.reject()).then(
        () => toast_('Summary copied'), () => toast_('Copy not allowed on this browser', 'err'));
      return;
    }
    if(b.id === 'peWa'){
      if(!lastSummary) return toast_('Nothing to share yet', 'err');
      window.open('https://wa.me/?text=' + encodeURIComponent(lastSummary), '_blank', 'noopener');
    }
  });

  /* opens with the example filled in: 50 % down payment, 60 months */
  $('pe_amt').value = S.vals.price;
  $('pe_dp').value = EXAMPLE.dp; $('pe_rate').value = EXAMPLE.rate; $('pe_tenure').value = EXAMPLE.tenure; $('pe_fee').value = '0';
  update();
})();
