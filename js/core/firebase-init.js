/* ==========================================================================
   js/core/firebase-init.js
   Firebase config, app/auth/db/storage init, offline banner
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   SECURITY NOTE (read before deploying)
   ───────────────────────────────────────────────────────────────────────
   The Firebase Web config below (apiKey/authDomain/projectId/appId) is NOT
   a secret — Google's own docs confirm client apps always ship it in the
   bundle, and it is not what protects your data. Anyone can read it from
   devtools regardless of how it's obfuscated here. Real protection comes
   from two places that live OUTSIDE this file, on the Firebase Console:
     1. Firestore Security Rules — lock every collection to
        `allow read, write: if request.auth != null` at minimum, and
        ideally check a custom-claim/role on the authenticated user
        (e.g. `request.auth.token.admin == true`) so a signed-in
        non-admin account still can't write. Rules are the only real
        gatekeeper for direct REST/SDK calls that bypass this UI.
     2. Firebase App Check — attaches a per-app attestation token so
        requests from outside this exact deployed origin are rejected
        before they even reach your rules.
   The ready-made rules are in firestore.rules / storage.rules (see SECURITY-SETUP.md).
   This refactor adds defense-in-depth on the client (input validation,
   transactional writes, capped reads) but none of it is a substitute for
   Security Rules — treat that as the actual launch blocker.
   ═══════════════════════════════════════════════════════════════════════ */
const firebaseConfig = {
  apiKey: "AIzaSyAXQW4khEovrBUtP5JpYFTUch_p5KT-8F8",
  authDomain: "first-project-2082-12-26.firebaseapp.com",
  projectId: "first-project-2082-12-26",
  storageBucket: "first-project-2082-12-26.firebasestorage.app",
  messagingSenderId: "545170954251",
  appId: "1:545170954251:web:0d2f7905834af3b0be8f0e"
};

const app = initializeApp(firebaseConfig);

/* ─── Firebase App Check (reCAPTCHA v3) ─────────────────────────────────
   Paste the reCAPTCHA v3 SITE key (Firebase Console → App Check → Apps →
   Register → reCAPTCHA v3) between the quotes. Empty = App Check stays off
   and nothing changes. Turn on "Enforce" in the console only AFTER you have
   seen tokens arriving (App Check → Metrics) or every request will fail.
   Local testing: open the site once with  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true
   in the console, then register the printed debug token in the console. */
const APP_CHECK_SITE_KEY = '';
if (APP_CHECK_SITE_KEY && typeof initializeAppCheck === 'function') {
  try {
    initializeAppCheck(app, { provider: new ReCaptchaV3Provider(APP_CHECK_SITE_KEY), isTokenAutoRefreshEnabled: true });
  } catch (e) { console.warn('App Check init failed:', e); }
}

const auth = getAuth(app);

// Offline support — Firestore keeps a local copy of everything already
// loaded in the browser's IndexedDB. So at a mela with no signal the app
// still opens and shows the latest data it saw, and any Add/Edit done
// offline is queued and syncs automatically the moment the connection is
// back. persistentMultipleTabManager lets it work across multiple open
// tabs. Falls back to plain in-memory (online-only) if the browser blocks
// persistent storage (e.g. private mode), so the app never fails to load.
let db;

try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
  });
} catch (e) {
  console.warn('Offline cache unavailable, using online-only Firestore:', e);
  db = getFirestore(app);
}

// Firebase Storage holds the actual file bytes. Keeping them here instead
// of inline in Firestore is what stops every page load from downloading
// the entire Document Vault before the app can render.
const storage = getStorage(app);

// A second, independent Firebase app instance — used ONLY when creating a
// new staff account. createUserWithEmailAndPassword normally signs in as
// the newly-created user on whatever auth instance it's called against; by
// running it against this separate instance instead of the main one, the
// admin creating the account stays signed in on their own session the
// whole time. Signed out immediately after each use.
const secondaryApp = initializeApp(firebaseConfig, "StaffCreation");
if (APP_CHECK_SITE_KEY && typeof initializeAppCheck === 'function') {
  try {
    initializeAppCheck(secondaryApp, { provider: new ReCaptchaV3Provider(APP_CHECK_SITE_KEY), isTokenAutoRefreshEnabled: true });
  } catch (e) { console.warn('App Check (staff creation) init failed:', e); }
}

const secondaryAuth = getAuth(secondaryApp);

// Offline status banner — a small fixed pill that appears only when the
// device loses connection, so the user knows the app is running on cached
// data and that anything they add will sync once they're back online.
(function setupOfflineBanner(){
  function ensureBanner(){
    let b = document.getElementById('offlineBanner');
    if(!b){
      b = document.createElement('div');
      b.id = 'offlineBanner';
      b.style.cssText = 'position:fixed;bottom:12px;right:12px;z-index:9999;background:rgba(122,92,30,.95);color:#fff;font-size:11px;font-weight:600;padding:5px 11px;border-radius:999px;box-shadow:0 3px 10px rgba(0,0,0,.2);display:none;align-items:center;gap:6px;white-space:nowrap;backdrop-filter:blur(4px);';
      b.innerHTML = '<i class="fas fa-cloud-slash" style="opacity:.75;font-size:10px"></i> Offline · will sync';
      (document.body||document.documentElement).appendChild(b);
    }
    return b;
  }
  function update(){
    const b = ensureBanner();
    b.style.display = navigator.onLine ? 'none' : 'flex';
  }
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  if(document.readyState !== 'loading') update();
  else document.addEventListener('DOMContentLoaded', update);
})();
