// Shared test helpers: a jsdom window per test, classic-script loader and a tiny in-memory Firestore.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

function makeWindow(html = '<body></body>', setup = ''){
  const w = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true }).window;
  w.eval('window.setInterval = function(){ return 0 };');            // no background timers inside tests
  if(setup) w.eval(setup);
  return w;
}
// Load a classic <script> file. 'use strict' is dropped so top-level `function`s become globals, exactly as in a page;
// top-level const/let can be exposed with `expose` (a real page shares them between scripts, eval does not).
function load(w, file, expose = []){
  w.eval(read(file).replace(/^'use strict';\s*$/m, '') + '\n;' + expose.map(n => `window.${n} = ${n};`).join(''));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ── in-memory Firestore (just what the app uses) ── */
function fakeFirestore(){
  const store = new Map(); let auto = 0;
  const parts = p => p.split('/');
  const docRef = (path_) => ({ path: path_, id: parts(path_)[1], col: parts(path_)[0], type: 'doc' });
  const colRef = c => ({ path: c, type: 'col' });
  const api = {
    __store: store,
    db: { fake: true },
    collection: (_db, c) => colRef(c),
    doc: (a, b, c) => (a && a.type === 'col') ? docRef(a.path + '/auto' + (++auto)) : docRef(b + '/' + c),
    getDoc: async ref => ({ id: ref.id, exists: () => store.has(ref.path), data: () => ({ ...store.get(ref.path) }) }),
    getDocs: async ref => {
      const docs = [...store.entries()].filter(([k]) => k.startsWith(ref.path + '/')).map(([k, v]) => ({ id: parts(k)[1], data: () => ({ ...v }) }));
      return { docs, size: docs.length };
    },
    setDoc: async (ref, data, opt) => { store.set(ref.path, opt && opt.merge ? { ...(store.get(ref.path) || {}), ...data } : { ...data }); },
    updateDoc: async (ref, data) => { if(!store.has(ref.path)) throw Object.assign(new Error('not-found'), { code: 'not-found' }); store.set(ref.path, { ...store.get(ref.path), ...data }); },
    deleteDoc: async ref => { store.delete(ref.path); },
    addDoc: async (c, data) => { const ref = docRef(c.path + '/auto' + (++auto)); store.set(ref.path, { ...data }); return ref; },
    writeBatch: () => { const ops = []; return {
      set: (r, d) => ops.push(() => store.set(r.path, { ...d })),
      update: (r, d) => ops.push(() => { if(!store.has(r.path)) throw new Error('batch update on missing ' + r.path); store.set(r.path, { ...store.get(r.path), ...d }); }),
      delete: r => ops.push(() => store.delete(r.path)),
      commit: async () => { ops.forEach(f => f()); } }; },
    runTransaction: async (_db, fn) => {
      const pending = [];
      const tx = { get: async r => api.getDoc(r), set: (r, d) => pending.push(() => store.set(r.path, { ...d })), delete: r => pending.push(() => store.delete(r.path)) };
      await fn(tx); pending.forEach(f => f());
    },
    query: c => c, orderBy: () => null, limit: () => null,
    getCountFromServer: async c => ({ data: () => ({ count: [...store.keys()].filter(k => k.startsWith(c.path + '/')).length }) })
  };
  return api;
}
function installFirestore(w, fs_ = fakeFirestore()){
  const { __store, ...fns } = fs_; Object.assign(w, fns);
  w.eval('var db = window.db;'); return fs_;
}
module.exports = { makeWindow, load, sleep, fakeFirestore, installFirestore, read, ROOT };
