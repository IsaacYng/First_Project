const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const { read, ROOT } = require('./_helpers');
const walk = (dir, ext) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name), ext) : (e.name.endsWith(ext) ? [path.join(dir, e.name)] : []));
const html = read('index.html');

test('every JS file parses', () => { for(const f of walk('js', '.js').concat(walk('tools', '.js'))) assert.doesNotThrow(() => new vm.Script(read(f), { filename: f }), f); });
test('every local file index.html points at exists, and every js file is loaded', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"#]+?)"/g)].map(m => m[1]).filter(r => !/^(https?:|data:|mailto:|tel:|javascript:)/.test(r));
  const missing = refs.map(r => r.split('?')[0]).filter(r => !fs.existsSync(path.join(ROOT, r)) && !/^(favicon\.png|logo\.jpg)$/.test(r));   // those two live on GitHub
  assert.deepEqual(missing, []);
  const loaded = new Set([...html.matchAll(/src="(js\/[^"?]+)/g)].map(m => m[1]));
  assert.deepEqual(walk('js', '.js').filter(f => !loaded.has(f.replace(/\\/g, '/'))), []);
});
test('one cache-busting version everywhere (index.html == version.json)', () => {
  const tags = new Set([...html.matchAll(/\?v=([0-9a-z]+)/g)].map(m => m[1]));
  assert.equal(tags.size, 1); assert.equal(JSON.parse(read('version.json')).v, [...tags][0]);
});
test('no duplicate element ids in index.html', () => {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]); const dup = ids.filter((x, i) => ids.indexOf(x) !== i); assert.deepEqual(dup, []);
});
test('CSP: Document Vault PDF preview (embed) and Firebase Storage stay allowed, everything else stays tight', () => {
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  const dir = Object.fromEntries(csp.split(';').map(s => s.trim()).filter(Boolean).map(s => [s.split(/\s+/)[0], s.split(/\s+/).slice(1)]));
  for(const need of ['https://firebasestorage.googleapis.com', 'https://*.firebasestorage.app', 'data:', 'blob:']) assert.ok(dir['object-src'].includes(need), 'object-src needs ' + need);
  assert.ok(!dir['object-src'].includes("'none'") && !dir['object-src'].includes('*') && !dir['object-src'].includes('https:'));
  assert.ok(dir['default-src'].join(' ') === "'self'" && dir['base-uri'].join(' ') === "'self'");
});
test('the admin panel is not indexable and the repo root has no stray files', () => {
  assert.match(html, /name="robots" content="noindex/); assert.match(read('robots.txt'), /Disallow: \//);
  const allowed = new Set(['.gitignore', '.nojekyll', 'PUBLISH-CHECKLIST.md', 'README.md', 'SECURITY-SETUP.md', 'css', 'firestore.rules', 'index.html', 'js', 'node_modules', 'package-lock.json', 'package.json', 'robots.txt', 'src', 'storage.rules', 'tailwind.config.js', 'tests', 'tools', 'vendor', 'version.json']);
  assert.deepEqual(fs.readdirSync(ROOT).filter(f => !allowed.has(f)), []);
});
test('firestore.rules covers every collection the app uses', () => {
  const rules = read('firestore.rules'); const named = new Set([...rules.matchAll(/match \/(\w+)\/\{/g)].map(m => m[1]));
  const generic = new Set([...rules.match(/col in \[([\s\S]*?)\]/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]));
  const used = new Set(); for(const f of walk('js', '.js')) for(const m of read(f).matchAll(/\b(?:collection|doc)\(\s*db\s*,\s*['"`]([A-Za-z0-9_]+)['"`]/g)) used.add(m[1]);
  assert.deepEqual([...used].filter(c => !named.has(c) && !generic.has(c)), []);
});
