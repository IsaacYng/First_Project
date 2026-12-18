# Publish checklist (Bajaj DOS)

## Every release (2 minutes)
0. `npm install` once, then `npm test` — 34 checks (maths, make year, chassis ids, dropdowns, CSP, rules coverage…). Don't publish on a red test.
1. `node tools/bump-version.js` (or `npm run bump`) — new `?v=` everywhere so browsers don't use old files.
2. Upload the whole folder to the GitHub repo (keep the repo's **CNAME** file — it holds the custom domain; it is not inside the zip).
3. Open the site, press **Ctrl+Shift+R**, open the browser console (F12) — it should have no red "Refused to…" or "Uncaught…" lines.
4. Smoke test: log in → Inventory → open a PDF in Document Vault → DP Allocations → Personal EMI.

## After THIS release (new things to switch on)
- **Re-publish `firestore.rules`** — it now has a `client_errors` block (the app error log). Without it the log is silently skipped.
- **Master ID:** open Inventory → the banner "N unit(s) still use old random ids" → **Convert** (it makes you download a backup first). Do it once, outside busy hours. Units whose chassis is missing or duplicated are skipped and listed in the console.
- **Master ID:** do a backup once so the "last backup" reminder has a date.
- **Master ID:** Activity Log → **App errors** shows what staff devices hit (cleared after 30 days).

## One-time Firebase / Google settings (cannot be done from code)
- **Firestore + Storage rules**: paste `firestore.rules` / `storage.rules` and Publish. Your own `profiles/<uid>` must have `role: "owner"` first.
- **API key restriction** (Google Cloud Console → APIs & Services → Credentials → the browser key): *Websites* → add `https://dos.yonghangishak.com.np/*` (+ your local test URL). The key is public by design; this stops other sites using it.
- **Authentication → Settings → Authorized domains**: only `dos.yonghangishak.com.np` (+ `localhost` while testing).
- **App Check** (optional but recommended): paste the reCAPTCHA v3 site key into `APP_CHECK_SITE_KEY` in `js/core/firebase-init.js`, deploy, watch App Check → Metrics, *then* Enforce.
- **Storage CORS** (needed for "Download all as ZIP" in Document Vault): allow `GET` from `https://dos.yonghangishak.com.np`.
- **Billing alert**: set a budget alert (even Rs 500) so a runaway loop can't surprise you.
- **Backups**: use the app's Backup (Excel) regularly — Firestore has no automatic undo.

## Known limits (be aware)
- Security headers such as `X-Frame-Options` / `frame-ancestors` can't be set on GitHub Pages; the CSP in `index.html` covers scripts, styles, frames, objects and network calls.
- `'unsafe-inline'` stays in the CSP until the inline `onclick=""` handlers are moved to `addEventListener`.
- SheetJS 0.20.3 loads from `cdn.sheetjs.com` (no SRI possible there). To remove that dependency, save the file into `vendor/` and point the `<script>` at it.
- Rules do not validate the Make Year range (the check is in the app).
