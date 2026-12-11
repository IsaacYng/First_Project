# Security setup (do once, in this order)

## 1. Before publishing rules — protect yourself from a lock-out
Firebase Console → Firestore → `profiles` → your own doc must have `role: "owner"` and must NOT have `active: false`.
(The app no longer auto-promotes anyone to Master ID. If you ever need a new Master ID, set `role: "owner"` by hand here.)

## 2. Publish the rules
- Firestore → Rules → paste `firestore.rules` → Publish
- Storage → Rules → paste `storage.rules` → Publish
What they do: only people with a `profiles/{uid}` doc (made by a Master ID) get in; normal IDs cannot change their own
`role` / `active` / `maxSessions`; Finance, Model Aliases and Settings are Master-only to write (Accessories is open to all team members);
activity log can't be edited; Storage only accepts PDF / JPG / PNG / Word / Excel / MP3 / MP4 up to 30 MB.

Test after publishing: log in as a normal ID → open DevTools console → run
`setDoc(doc(db,'profiles',auth.currentUser.uid),{role:'owner'},{merge:true})` → it must say "Missing or insufficient permissions".

## 3. App Check (optional, recommended)
Console → App Check → register the web app with reCAPTCHA v3 → paste the SITE key into `APP_CHECK_SITE_KEY` in
`js/core/firebase-init.js` → deploy → watch App Check → Metrics until requests show "verified" → only then click Enforce.

## 4. Libraries
- Font Awesome, JSZip, html2canvas are now in `vendor/` (no CDN needed). Upload the `vendor/` folder to GitHub.
- SheetJS is `0.20.3` from cdn.sheetjs.com (fixes CVE-2023-30533 and CVE-2024-22363). To host it yourself:
  download https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js into `vendor/xlsx.full.min.js`,
  change the `<script>` in `index.html` to `vendor/xlsx.full.min.js`, and remove `https://cdn.sheetjs.com` from the CSP meta tag.

## 5. CSP
`index.html` has a Content-Security-Policy meta tag. After deploying, open the browser console on every page once:
a "Refused to ..." message means something needs adding to the policy. `'unsafe-inline'` stays until the inline
`onclick=""` handlers are moved to `addEventListener`.

## Known limits (be honest with yourself)
- Storage download URLs contain a token: anyone who has a document's link can open it, rules or not.
- Normal IDs can still READ every collection they use (rules can't hide fields); only Master-only sections are write-locked.
- Roles live in Firestore, not in the login token (that needs Cloud Functions / paid plan). Each rules check costs one extra read.
