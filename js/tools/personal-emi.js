/* ==========================================================================
   js/tools/personal-emi.js — Personal EMI Calculator (manual, any loan)
   Open to every team member. Pure client-side maths, nothing is saved or sent.
   Modes:  1) EMI calculator  (price + down payment, or loan only)
           2) "What can I afford?"  (monthly budget -> max loan / price)
   Rate types: reducing balance (standard EMI formula) or flat rate.
   ========================================================================== */
'use strict';
(function(){
  const root = document.getElementById('peRoot');
  if(!root) return;

  const DEFAULTS = { mode:'emi', basis:'price', dpType:'pct', feeType:'pct', tUnit:'m', rType:'reducing' };
  const S = Object.assign({}, DEFAULTS);
  const TENURES = [12, 24, 36, 48, 60, 72, 84];

  const fmt = n => 'Rs ' + Math.round(isFinite(n) ? n : 0).toLocaleString('en-IN');
  const $ = id => document.getElementById(id);
  const num = id => { const el = $(id); return el ? (parseFloat(String(el.value).replace(/,/g, '')) || 0) : 0; };

  root.innerHTML =
  '<div class="pe-wrap">' +
    '<div class="pe-card">' +
      '<div class="pe-title"><span>Loan details</span><small>Everything is manual — type any value</small></div>' +
      '<div class="pe-modes" id="peModes">' +
        '<button type="button" data-mode="emi" class="on">EMI calculator</button>' +
        '<button type="button" data-mode="afford">What can I afford?</button>' +
      '</div>' +
      '<div class="pe-grid">' +
        field('peBasisF', 'Start from', '<div class="pe-seg" id="peBasis"><button type="button" data-v="price" class="on">Price + DP</button><button type="button" data-v="loan">Loan only</button></div>', '', true, 'full', true) +
        field('pePriceF', 'Price / cost', input('pe_price', 'e.g. 250,000', 'Rs', true)) +
        field('peDpF', 'Down payment', input('pe_dp', '50', '%', true), '<div class="pe-seg" id="peDpType"><button type="button" data-v="pct" class="on">%</button><button type="button" data-v="rs">Rs</button></div>') +
        field('peLoanF', 'Loan amount', input('pe_loan', 'e.g. 125,000', 'Rs', true)) +
        field('peBudgetF', 'Monthly EMI I can pay', input('pe_budget', 'e.g. 8,000', 'Rs', true)) +
        field('peRateF', 'Interest rate', input('pe_rate', '12', '% p.a.', true)) +
        field('peRTypeF', 'Rate type', '<div class="pe-in"><select id="pe_rtype"><option value="reducing">Reducing balance</option><option value="flat">Flat rate</option></select></div>') +
        field('peTenureF', 'Tenure', input('pe_tenure', '60', 'months', true), '<div class="pe-seg" id="peTUnit"><button type="button" data-v="m" class="on">Months</button><button type="button" data-v="y">Years</button></div>', false, 'full') +
        field('peFeeF', 'Processing fee (upfront)', input('pe_fee', '0', '%', true), '<div class="pe-seg" id="peFeeType"><button type="button" data-v="pct" class="on">% of loan</button><button type="button" data-v="rs">Rs</button></div>') +
        field('peExtraF', 'Extra financed charges', input('pe_extra', '0', 'Rs', true)) +
        field('peAdvF', 'EMIs paid in advance', input('pe_adv', '0', 'EMIs', true)) +
      '</div>' +
      '<div class="pe-chips" id="peChips"></div>' +
      '<div class="pe-actions">' +
        '<button type="button" class="pe-btn pri" id="peCopy"><i class="fas fa-copy"></i> Copy summary</button>' +
        '<button type="button" class="pe-btn" id="peWa"><i class="fab fa-whatsapp"></i> WhatsApp</button>' +
        '<button type="button" class="pe-btn" id="peReset"><i class="fas fa-rotate-left"></i> Reset</button>' +
      '</div>' +
      '<div class="pe-note">Reducing balance = standard bank EMI. Flat rate = interest on the full loan for the whole tenure. Processing fee and advance EMIs are paid upfront; extra financed charges (e.g. insurance) are added to the loan. Results are estimates only.</div>' +
    '</div>' +
    '<div>' +
      '<div class="pe-hero" id="peHero"></div>' +
      '<div class="pe-warn" id="peWarn"></div>' +
      '<div class="pe-stats" id="peStats"></div>' +
      '<div class="pe-card" style="margin-top:14px"><div class="pe-title"><span id="peCmpTitle">Compare tenures</span><small>same rate &amp; amount</small></div><div class="pe-table-wrap"><table class="pe-t"><thead id="peCmpHead"></thead><tbody id="peCmpBody"></tbody></table></div></div>' +
      '<div class="pe-card" style="margin-top:14px"><div class="pe-title"><span>Payment schedule</span><button type="button" class="pe-btn" id="peSchedBtn" style="height:32px;font-size:12px">Show</button></div><div id="peSched" style="display:none"><div class="pe-table-wrap"><table class="pe-t"><thead><tr><th>#</th><th>EMI</th><th>Principal</th><th>Interest</th><th>Balance</th></tr></thead><tbody id="peSchedBody"></tbody></table></div></div></div>' +
    '</div>' +
  '</div>';

  function input(id, ph, unit, money){
    return '<div class="pe-in"><input id="' + id + '" type="text" inputmode="decimal" autocomplete="off" placeholder="' + ph + '"' + (money ? ' data-money="1"' : '') + '><span class="u">' + unit + '</span></div>';
  }
  function field(id, label, inner, seg, noLabelWrap, cls, isSegOnly){
    if(isSegOnly) return '<div class="pe-f ' + (cls || '') + '" id="' + id + '"><label>' + label + '</label>' + inner + '</div>';
    return '<div class="pe-f ' + (cls || '') + '" id="' + id + '"><label><span>' + label + '</span>' + (seg || '') + '</label>' + inner + '</div>';
  }

  /* ── maths ── */
  function emiFor(P, annualPct, n, type){
    if(P <= 0 || n <= 0) return 0;
    if(type === 'flat') return (P + P * (annualPct / 100) * (n / 12)) / n;
    const r = annualPct / 1200;
    if(r === 0) return P / n;
    const f = Math.pow(1 + r, n);
    return P * r * f / (f - 1);
  }
  function loanFor(emi, annualPct, n, type){
    if(emi <= 0 || n <= 0) return 0;
    if(type === 'flat') return emi * n / (1 + (annualPct / 100) * (n / 12));
    const r = annualPct / 1200;
    if(r === 0) return emi * n;
    const f = Math.pow(1 + r, n);
    return emi * (f - 1) / (r * f);
  }

  function read(){
    const rawT = num('pe_tenure');
    const n = Math.round(S.tUnit === 'y' ? rawT * 12 : rawT);
    const a = Math.max(0, Math.min(100, num('pe_rate')));
    const out = { n, a, type: $('pe_rtype').value, warn: '' };
    if(n < 1 || n > 480) out.warn = 'Tenure should be between 1 and 480 months.';
    if(S.mode === 'emi'){
      let price = 0, dp = 0, base;
      if(S.basis === 'price'){
        price = num('pe_price');
        dp = S.dpType === 'pct' ? price * Math.min(100, num('pe_dp')) / 100 : Math.min(price, num('pe_dp'));
        base = Math.max(0, price - dp);
      } else { base = num('pe_loan'); }
      const extra = num('pe_extra');
      const loan = base + extra;
      const fee = S.feeType === 'pct' ? loan * num('pe_fee') / 100 : num('pe_fee');
      const emi = emiFor(loan, a, n, out.type);
      const adv = Math.max(0, Math.round(num('pe_adv')));
      const total = emi * n;
      Object.assign(out, { price, dp, loan, fee, emi, adv, total, interest: Math.max(0, total - loan), upfront: dp + fee + adv * emi });
    } else {
      const budget = num('pe_budget');
      const loan = loanFor(budget, a, n, out.type);
      let price = 0, dp = 0;
      const dpv = num('pe_dp');
      if(S.dpType === 'pct'){ const d = Math.min(99.99, dpv); price = loan / (1 - d / 100); dp = price - loan; }
      else { dp = dpv; price = loan + dp; }
      const total = budget * n;
      Object.assign(out, { budget, loan, price, dp, total, interest: Math.max(0, total - loan), emi: budget });
    }
    return out;
  }

  /* ── render ── */
  function show(id, on){ const el = $(id); if(el) el.style.display = on ? '' : 'none'; }
  function applyVisibility(){
    const emi = S.mode === 'emi', price = S.basis === 'price';
    show('peBasisF', emi);
    show('pePriceF', emi && price);
    show('peDpF', (emi && price) || !emi);
    show('peLoanF', emi && !price);
    show('peBudgetF', !emi);
    ['peFeeF','peExtraF','peAdvF'].forEach(id => show(id, emi));
    $('peDpF').querySelector('label span').textContent = emi ? 'Down payment' : 'Down payment (to find price)';
    const dpIn = $('pe_dp'); dpIn.nextElementSibling.textContent = S.dpType === 'pct' ? '%' : 'Rs';
    $('pe_fee').nextElementSibling.textContent = S.feeType === 'pct' ? '%' : 'Rs';
    $('pe_tenure').nextElementSibling.textContent = S.tUnit === 'y' ? 'years' : 'months';
    document.querySelectorAll('#peModes button').forEach(b => b.classList.toggle('on', b.dataset.mode === S.mode));
    [['peBasis','basis'],['peDpType','dpType'],['peFeeType','feeType'],['peTUnit','tUnit']].forEach(([id,k]) =>
      document.querySelectorAll('#' + id + ' button').forEach(b => b.classList.toggle('on', b.dataset.v === S[k])));
    $('peChips').innerHTML = TENURES.map(t => '<button type="button" class="pe-chip" data-t="' + t + '">' + t + ' mo</button>').join('');
  }

  function statHtml(k, v){ return '<div class="pe-stat"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'; }

  let lastSummary = '';
  function render(){
    const r = read();
    const ok = r.n >= 1 && r.n <= 480 && r.loan > 0 && (S.mode === 'afford' ? r.budget > 0 : true);
    const tl = r.n % 12 === 0 && r.n >= 12 ? (r.n / 12) + ' yr' : r.n + ' mo';
    $('peWarn').style.display = r.warn ? 'block' : 'none';
    $('peWarn').textContent = r.warn;

    document.querySelectorAll('#peChips .pe-chip').forEach(c => c.classList.toggle('on', Number(c.dataset.t) === r.n));

    if(!ok){
      $('peHero').innerHTML = '<div class="k">' + (S.mode === 'emi' ? 'Monthly EMI' : 'Maximum loan') + '</div><div class="big">—</div><div class="sub">Fill in the details on the left to see the result.</div>';
      $('peStats').innerHTML = ''; $('peCmpBody').innerHTML = ''; $('peCmpHead').innerHTML = ''; $('peSchedBody').innerHTML = '';
      lastSummary = ''; return;
    }

    const pShare = Math.max(0, Math.min(100, r.loan / (r.loan + r.interest) * 100));
    const rt = r.type === 'flat' ? 'flat' : 'reducing';
    if(S.mode === 'emi'){
      $('peHero').innerHTML =
        '<div class="k">Monthly EMI</div><div class="big">' + fmt(r.emi) + '</div>' +
        '<div class="sub">for ' + tl + ' @ ' + r.a + '% ' + rt + ' on ' + fmt(r.loan) + '</div>' +
        '<div class="pe-bar"><i class="p" style="width:' + pShare.toFixed(1) + '%"></i><i class="i" style="width:' + (100 - pShare).toFixed(1) + '%"></i></div>' +
        '<div class="pe-leg"><span><b style="background:#35BFD3"></b>Principal ' + pShare.toFixed(0) + '%</span><span><b style="background:#FFB13D"></b>Interest ' + (100 - pShare).toFixed(0) + '%</span></div>';
      let st = statHtml('Loan amount', fmt(r.loan)) + statHtml('Total interest', fmt(r.interest)) +
               statHtml('Total repayment', fmt(r.total));
      if(S.basis === 'price') st += statHtml('Down payment', fmt(r.dp)); else st += statHtml('Interest / loan', (r.interest / r.loan * 100).toFixed(1) + '%');
      st += statHtml('Upfront cash', fmt(r.upfront)) + statHtml('Total cost (all-in)', fmt(r.upfront + r.total - r.adv * r.emi));
      $('peStats').innerHTML = st;
      lastSummary = ['Personal EMI estimate',
        S.basis === 'price' ? 'Price: ' + fmt(r.price) + ' | Down payment: ' + fmt(r.dp) : '',
        'Loan: ' + fmt(r.loan) + ' @ ' + r.a + '% (' + rt + ') for ' + tl,
        'EMI: ' + fmt(r.emi) + ' / month',
        'Total interest: ' + fmt(r.interest) + ' | Total repayment: ' + fmt(r.total),
        r.fee ? 'Processing fee: ' + fmt(r.fee) : '', r.adv ? 'Advance EMIs: ' + r.adv : ''].filter(Boolean).join('\n');
    } else {
      $('peHero').innerHTML =
        '<div class="k">Maximum loan you can afford</div><div class="big">' + fmt(r.loan) + '</div>' +
        '<div class="sub">paying ' + fmt(r.budget) + ' / month for ' + tl + ' @ ' + r.a + '% ' + rt + '</div>' +
        '<div class="pe-bar"><i class="p" style="width:' + pShare.toFixed(1) + '%"></i><i class="i" style="width:' + (100 - pShare).toFixed(1) + '%"></i></div>' +
        '<div class="pe-leg"><span><b style="background:#35BFD3"></b>Principal ' + pShare.toFixed(0) + '%</span><span><b style="background:#FFB13D"></b>Interest ' + (100 - pShare).toFixed(0) + '%</span></div>';
      $('peStats').innerHTML = statHtml('You can buy up to', fmt(r.price)) + statHtml('Down payment needed', fmt(r.dp)) +
        statHtml('Total interest', fmt(r.interest)) + statHtml('Total repayment', fmt(r.total));
      lastSummary = ['Affordability estimate',
        'Budget: ' + fmt(r.budget) + ' / month for ' + tl + ' @ ' + r.a + '% (' + rt + ')',
        'Max loan: ' + fmt(r.loan), 'Can buy up to: ' + fmt(r.price) + ' (down payment ' + fmt(r.dp) + ')',
        'Total interest: ' + fmt(r.interest)].join('\n');
    }

    /* tenure comparison */
    const list = TENURES.includes(r.n) ? TENURES.slice() : TENURES.concat([r.n]).sort((x, y) => x - y);
    if(S.mode === 'emi'){
      $('peCmpTitle').textContent = 'Compare tenures';
      $('peCmpHead').innerHTML = '<tr><th>Tenure</th><th>EMI</th><th>Interest</th><th>Total</th></tr>';
      $('peCmpBody').innerHTML = list.map(t => {
        const e = emiFor(r.loan, r.a, t, r.type), tot = e * t;
        return '<tr' + (t === r.n ? ' class="hl"' : '') + '><td>' + t + ' mo</td><td>' + fmt(e) + '</td><td>' + fmt(tot - r.loan) + '</td><td>' + fmt(tot) + '</td></tr>';
      }).join('');
    } else {
      $('peCmpTitle').textContent = 'Max loan by tenure';
      $('peCmpHead').innerHTML = '<tr><th>Tenure</th><th>Max loan</th><th>Interest</th><th>Can buy</th></tr>';
      $('peCmpBody').innerHTML = list.map(t => {
        const L = loanFor(r.budget, r.a, t, r.type), tot = r.budget * t;
        const dpv = num('pe_dp');
        const P = S.dpType === 'pct' ? L / (1 - Math.min(99.99, dpv) / 100) : L + dpv;
        return '<tr' + (t === r.n ? ' class="hl"' : '') + '><td>' + t + ' mo</td><td>' + fmt(L) + '</td><td>' + fmt(tot - L) + '</td><td>' + fmt(P) + '</td></tr>';
      }).join('');
    }

    /* schedule */
    const rows = []; let bal = r.loan; const mr = r.a / 1200;
    for(let m = 1; m <= r.n; m++){
      let interest, principal;
      if(r.type === 'flat'){ interest = r.interest / r.n; principal = r.loan / r.n; }
      else { interest = bal * mr; principal = r.emi - interest; }
      if(m === r.n){ principal = bal; }
      bal = Math.max(0, bal - principal);
      rows.push('<tr><td>' + m + '</td><td>' + fmt(principal + interest) + '</td><td>' + fmt(principal) + '</td><td>' + fmt(interest) + '</td><td>' + fmt(bal) + '</td></tr>');
    }
    $('peSchedBody').innerHTML = rows.join('');
  }

  /* ── events ── */
  function update(){ applyVisibility(); render(); }
  root.addEventListener('input', e => { if(e.target.matches('input, select')) render(); });
  root.addEventListener('change', e => { if(e.target.id === 'pe_rtype') render(); });
  root.addEventListener('focusout', e => {
    const el = e.target;
    if(el.matches && el.matches('input[data-money]') && el.id !== 'pe_rate' && el.id !== 'pe_tenure'){
      const v = parseFloat(String(el.value).replace(/,/g, ''));
      if(isFinite(v) && !(el.id === 'pe_dp' && S.dpType === 'pct') && !(el.id === 'pe_fee' && S.feeType === 'pct')) el.value = v.toLocaleString('en-IN');
    }
  });
  root.addEventListener('click', e => {
    const b = e.target.closest('button'); if(!b) return;
    if(b.dataset.mode){ S.mode = b.dataset.mode; update(); return; }
    const seg = b.closest('.pe-seg');
    if(seg){
      const map = { peBasis:'basis', peDpType:'dpType', peFeeType:'feeType', peTUnit:'tUnit' };
      const k = map[seg.id];
      if(k){
        if(k === 'tUnit' && S.tUnit !== b.dataset.v){
          const t = num('pe_tenure');
          $('pe_tenure').value = b.dataset.v === 'y' ? (t / 12 % 1 === 0 ? t / 12 : (t / 12).toFixed(1)) : String(Math.round(t * 12));
        }
        S[k] = b.dataset.v; update();
      }
      return;
    }
    if(b.classList.contains('pe-chip')){
      S.tUnit = 'm'; $('pe_tenure').value = b.dataset.t; update(); return;
    }
    if(b.id === 'peSchedBtn'){
      const open = $('peSched').style.display === 'none';
      $('peSched').style.display = open ? 'block' : 'none'; b.textContent = open ? 'Hide' : 'Show'; return;
    }
    if(b.id === 'peReset'){
      Object.assign(S, DEFAULTS);
      root.querySelectorAll('input').forEach(i => { i.value = ''; });
      $('pe_dp').value = '50'; $('pe_rate').value = '12'; $('pe_tenure').value = '60'; $('pe_fee').value = '0'; $('pe_extra').value = '0'; $('pe_adv').value = '0';
      $('pe_rtype').value = 'reducing'; update(); return;
    }
    if(b.id === 'peCopy'){
      if(!lastSummary){ if(typeof toast === 'function') toast('Nothing to copy yet', 'err'); return; }
      (navigator.clipboard ? navigator.clipboard.writeText(lastSummary) : Promise.reject()).then(
        () => { if(typeof toast === 'function') toast('Summary copied'); },
        () => { if(typeof toast === 'function') toast('Copy not allowed on this browser', 'err'); });
      return;
    }
    if(b.id === 'peWa'){
      if(!lastSummary){ if(typeof toast === 'function') toast('Nothing to share yet', 'err'); return; }
      window.open('https://wa.me/?text=' + encodeURIComponent(lastSummary), '_blank', 'noopener');
    }
  });

  /* defaults: 50 % down payment, 60 months */
  $('pe_dp').value = '50'; $('pe_rate').value = '12'; $('pe_tenure').value = '60';
  $('pe_fee').value = '0'; $('pe_extra').value = '0'; $('pe_adv').value = '0';
  update();
})();
