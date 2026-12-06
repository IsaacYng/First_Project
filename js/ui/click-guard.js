/* ==========================================================================
   js/ui/click-guard.js
   Double-submit guard for Save / Import / Upload buttons
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─────────────────────────────────────────────────────────────────────
   Double-submit guard. On a slow connection a Save/Import/Upload tap can
   sit for a few seconds with no feedback, so people tap it again — and
   again — and every tap fires another Firestore write, creating duplicate
   records. This swallows repeat clicks on the SAME action button inside a
   short window, before the button's own onclick runs.

   Deliberately skips navigation, tabs, close/cancel, pagination and
   toggles, where clicking again quickly is legitimate and harmless.
   ───────────────────────────────────────────────────────────────────── */
(function installClickGuard(){
  const WINDOW_MS = 1500;
  const SKIP_SELECTOR = '.nav-tab, .sidebar-link, [data-noguard], [role="tab"], [type="checkbox"], [type="radio"]';
  const SKIP_ONCLICK = /close|cancel|switchsec|toggle|openmobile|closemobile|prevpage|nextpage|loadmore|selectrow|_selectrow|expand|collapse/i;
  document.addEventListener('click', function(e){
    const btn = e.target.closest('button, a.cta-primary, a.cta-amber, .login-cta, .cta-primary');
    if(!btn) return;
    if(btn.matches(SKIP_SELECTOR)) return;
    const oc = btn.getAttribute('onclick') || '';
    if(SKIP_ONCLICK.test(oc)) return;
    // Don't fight a button that already manages its own disabled state.
    if(btn.disabled) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    const now = Date.now();
    const last = Number(btn.dataset.lastClickTs || 0);
    if(now - last < WINDOW_MS){
      e.preventDefault();
      e.stopImmediatePropagation(); // block the duplicate before onclick fires
      return;
    }
    btn.dataset.lastClickTs = String(now);
  }, true); // capture phase — runs ahead of the element's own handlers
})();
