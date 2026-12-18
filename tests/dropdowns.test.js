const { test } = require('node:test'); const assert = require('node:assert/strict');
const { makeWindow, load, sleep } = require('./_helpers');

test('dropdown manager: only one dropdown open at a time, Esc closes all, menus stay on screen', async () => {
  const w = makeWindow(`<body>
    <div class="relative" id="wModel"><button class="model-filter-btn">Models</button><div class="model-filter-menu hidden" id="mModel"></div></div>
    <div class="relative" id="wYear"><button class="model-filter-btn">Years</button><div class="model-filter-menu hidden" id="mYear"></div></div>
    <div class="cs-wrap"><button class="cs-trigger" id="csTrig">Status</button></div><div id="elsewhere"></div></body>`,
    `var invData=[],hhInvData=[],allMasterBikes=[],stockAreas=[],DEFAULT_AREAS=[]; function escapeHtml(v){return String(v)} function formatBytes(n){return n} function getTotalStorageUsed(){return 0} var STORAGE_CAP_BYTES=1;`);
  const d = w.document;
  for(const [b, m] of [['#wModel button', '#mModel'], ['#wYear button', '#mYear']]) d.querySelector(b).addEventListener('click', () => d.querySelector(m).classList.toggle('hidden'));
  d.getElementById('csTrig').addEventListener('click', e => e.currentTarget.classList.toggle('open'));
  d.querySelector('#wYear button').addEventListener('click', e => e.stopPropagation());          // the old bug: a button that swallows the click
  Object.defineProperty(d.documentElement, 'clientWidth', { value: 360 });
  d.getElementById('wYear').getBoundingClientRect = () => ({ left: 14, right: 136, top: 0, bottom: 40, width: 122, height: 40 });
  d.getElementById('wModel').getBoundingClientRect = () => ({ left: 190, right: 346, top: 0, bottom: 40, width: 156, height: 40 });
  Object.defineProperty(d.getElementById('mYear'), 'offsetWidth', { value: 230 }); Object.defineProperty(d.getElementById('mModel'), 'offsetWidth', { value: 230 });
  load(w, 'js/ui/drive-style.js');
  const hidden = id => d.getElementById(id).classList.contains('hidden');
  d.querySelector('#wModel button').click(); await sleep(15); assert.ok(!hidden('mModel'));
  d.querySelector('#wYear button').click(); await sleep(15);
  assert.ok(hidden('mModel') && !hidden('mYear'), 'opening one closes the other');
  assert.equal(d.getElementById('mYear').style.left, '0px', 'a left-edge pill opens its menu to the right, not off-screen');
  assert.equal(d.getElementById('mModel').style.left, '', 'the right-hand pill keeps the default placement');
  d.getElementById('csTrig').click(); await sleep(15); assert.ok(hidden('mYear') && d.getElementById('csTrig').classList.contains('open'));
  d.querySelector('#wModel button').click(); await sleep(15); assert.ok(!d.getElementById('csTrig').classList.contains('open') && !hidden('mModel'));
  d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(5);
  assert.ok(hidden('mModel') && hidden('mYear') && !d.getElementById('csTrig').classList.contains('open'));
});

test('date picker: weeks start on Sunday, value stays YYYY-MM-DD, Today / Clear work', () => {
  const w = makeWindow('<body><div><input type="date" id="evStartDate"></div></body>');
  load(w, 'js/ui/date-picker.js'); w.enhanceDateInput(w.document.getElementById('evStartDate'));   // the page does this on DOMContentLoaded
  const d = w.document, inp = d.getElementById('evStartDate'), trig = d.querySelector('.dp-wrap .cs-trigger');
  assert.equal(trig.textContent.trim(), 'Select date');
  inp.value = '2026-12-12'; assert.equal(trig.textContent.trim(), '12 Dec 2026');              // programmatic sets show up on the button
  trig.click();
  assert.equal(Array.from(d.querySelectorAll('.dp-dow span'), s => s.textContent).join(' '), 'Su Mo Tu We Th Fr Sa');
  const cells = d.querySelectorAll('.dp-grid .dp-d');
  assert.equal(cells.length, 42); assert.equal(cells[0].dataset.d, '2026-11-29');               // Sunday before Tue 1 Dec 2026
  assert.equal(cells[2].dataset.d, '2026-12-01'); assert.equal(d.querySelector('.dp-d.sel').dataset.d, '2026-12-12');
  d.querySelector('[data-nav="1"]').click(); assert.equal(d.querySelector('.dp-title').textContent, 'January 2027');
  let changed = 0; inp.addEventListener('change', () => changed++);
  d.querySelector('.dp-d[data-d="2027-01-15"]').click();
  assert.equal(inp.value, '2027-01-15'); assert.equal(changed, 1); assert.equal(d.querySelector('.dp-pop'), null);
  trig.click(); d.querySelector('[data-act=clear]').click(); assert.equal(inp.value, '');
});
