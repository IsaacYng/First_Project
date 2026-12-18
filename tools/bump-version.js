#!/usr/bin/env node
/* Bump the cache-busting version in ONE go:  node tools/bump-version.js [newTag]
   • rewrites every  ?v=<tag>  in index.html and the value in version.json
   • default tag = today's date + a letter that moves on if you bump twice in a day (20261214a, b, c...)
   Run it before every publish so browsers fetch the new files. */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const htmlPath = path.join(root, 'index.html'), verPath = path.join(root, 'version.json');
let html = fs.readFileSync(htmlPath, 'utf8');
const current = (html.match(/\?v=([0-9]{8}[a-z]?)/) || [])[1];
if (!current) { console.error('No ?v= tag found in index.html'); process.exit(1); }
let next = process.argv[2];
if (!next) {
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const today = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
  const letter = current.startsWith(today) ? String.fromCharCode((current.charCodeAt(8) || 96) + 1) : 'a';
  next = today + letter;
}
const n = (html.match(/\?v=[0-9a-z]+/g) || []).length;
html = html.replace(/\?v=[0-9a-z]+/g, '?v=' + next);
fs.writeFileSync(htmlPath, html);
fs.writeFileSync(verPath, JSON.stringify({ v: next }) + '\n');
console.log(`version ${current} -> ${next}  (${n} references updated)`);
