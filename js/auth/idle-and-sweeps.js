/* ==========================================================================
   js/auth/idle-and-sweeps.js
   Auto-logout on inactivity, active-status check, daily sweeps
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Auto-logout after 10 minutes of inactivity ───────────────────────────
   A security measure for a shared/showroom device — if nobody touches the
   screen (tap, click, key, scroll) for 10 minutes while logged in, the
   session signs itself out automatically. Any activity resets the clock;
   it only fires from genuine idle time, never mid-use. */
const IDLE_LOGOUT_MS = 10 * 60 * 1000;

let idleLogoutTimer = null;

const idleActivityEvents = ['mousedown','mousemove','keydown','touchstart','scroll','wheel'];

function resetIdleLogoutTimer(){
  if(idleLogoutTimer) clearTimeout(idleLogoutTimer);
  idleLogoutTimer = setTimeout(async ()=>{
    toast('Signed out after 10 minutes of inactivity.', 'warn');
    try{ await signOut(auth); }catch(e){ console.error('idle sign-out failed', e); }
  }, IDLE_LOGOUT_MS);
}

function startIdleLogoutTimer(){
  idleActivityEvents.forEach(evt=>document.addEventListener(evt, resetIdleLogoutTimer, {passive:true}));
  resetIdleLogoutTimer();
}

function stopIdleLogoutTimer(){
  if(idleLogoutTimer){ clearTimeout(idleLogoutTimer); idleLogoutTimer = null; }
  idleActivityEvents.forEach(evt=>document.removeEventListener(evt, resetIdleLogoutTimer));
}

/* ─── Mid-session disable check ──────────────────────────────────────────
   loadProfile() only checks the "active" flag at LOGIN time. Without this,
   someone a Master ID disables mid-session would keep full access until
   they happened to log out or hit the 10-minute idle timeout — not exactly
   "blocks their login immediately" like the Team Members page promises.
   This re-checks every few minutes and signs out the moment it's disabled. */
const ACTIVE_STATUS_CHECK_MS = 3 * 60 * 1000;

let activeStatusCheckTimer = null;

// autoArchiveOldSoldUnits/autoDeleteExpiredMelaStock previously only ran
// once at login — fine for a quick daily check-in, but this panel is meant
// to stay open on a shop computer for days at a stretch, so a mela that
// crosses its 7-day-expiry mark mid-session would sit un-swept until
// someone happens to log out and back in. A slow 6-hour recheck is plenty
// for something that only changes on day-granularity anyway.
const DAILY_SWEEP_INTERVAL_MS = 6 * 60 * 60 * 1000;

let dailySweepTimer = null;

function startDailySweeps(){
  stopDailySweeps();
  dailySweepTimer = setInterval(()=>{
    autoArchiveOldSoldUnits();
    autoDeleteExpiredMelaStock();
  }, DAILY_SWEEP_INTERVAL_MS);
}

function stopDailySweeps(){
  if(dailySweepTimer){ clearInterval(dailySweepTimer); dailySweepTimer = null; }
}

function startActiveStatusCheck(){
  stopActiveStatusCheck();
  activeStatusCheckTimer = setInterval(async ()=>{
    if(!auth.currentUser) return;
    try{
      const snap = await getDoc(doc(db,'profiles',auth.currentUser.uid));
      if(snap.exists() && snap.data().active === false){
        toast('This account has been disabled. Contact an admin.', 'err');
        await signOut(auth);
      }
    }catch(e){ console.error('active-status check failed', e); }
  }, ACTIVE_STATUS_CHECK_MS);
}

function stopActiveStatusCheck(){
  if(activeStatusCheckTimer){ clearInterval(activeStatusCheckTimer); activeStatusCheckTimer = null; }
}
