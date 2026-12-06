/* ==========================================================================
   js/auth/session-guard.js
   Concurrent-login guard (per-ID device limit), session heartbeat/cleanup
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─────────────────────────────────────────────────────────────────────
   Concurrent-login guard (per-ID device limit).

   Every open session registers a doc in `sessions/{id}` and heartbeats it.
   Each session watches all live sessions for its own account: if more than
   the account's allowed number of devices are active, the OLDEST ones sign
   themselves out — newest login wins, exactly like an online game booting
   your other device. A Master ID defaults to 1 device, so a second login
   anywhere kicks the first and shows a "logged in elsewhere" warning — the
   tell-tale that the password may have leaked. Showroom/Normal IDs default
   to 3 devices and can be set per account (maxSessions on the profile).

   Purely client-enforced (no Cloud Functions on the free tier), so it's a
   deterrent and a leak signal, not hard security. NOTE: your Firestore
   rules must allow signed-in users to read/write the `sessions` collection
   for this to work.
   ───────────────────────────────────────────────────────────────────── */
const SESSION_HEARTBEAT_MS = 60 * 1000;

const SESSION_STALE_MS = 180 * 1000;   // a session silent this long is treated as gone

let MY_SESSION_ID = null;

let sessionHeartbeatTimer = null;

let sessionListenerUnsub = null;

let pendingSignoutNotice = '';

function sessionDeviceLabel(){
  const ua = navigator.userAgent || '';
  let os = /Android/i.test(ua)?'Android' : /iPhone|iPad|iPod/i.test(ua)?'iOS' : /Windows/i.test(ua)?'Windows' : /Mac/i.test(ua)?'Mac' : /Linux/i.test(ua)?'Linux' : 'Device';
  let br = /Edg/i.test(ua)?'Edge' : /Chrome/i.test(ua)?'Chrome' : /Firefox/i.test(ua)?'Firefox' : /Safari/i.test(ua)?'Safari' : 'Browser';
  return `${br} on ${os}`;
}

async function startSessionGuard(user){
  try{
    stopSessionGuard(true); // clear any prior timers/listener without deleting a doc we're about to replace
    MY_SESSION_ID = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2,10);
    const sref = doc(db,'sessions', MY_SESSION_ID);
    const now = Date.now();
    await setDoc(sref, {
      uid: user.uid, email: user.email || currentUserEmail || '', name: currentUserName || '',
      role: currentUserRole || 'staff', device: sessionDeviceLabel(),
      createdAt: serverTimestamp(), lastActive: now, revoked: false
    });
    // Heartbeat keeps this session "fresh" so closed tabs age out on their own.
    sessionHeartbeatTimer = setInterval(()=>{
      updateDoc(sref, { lastActive: Date.now() }).catch(()=>{});
    }, SESSION_HEARTBEAT_MS);
    pruneStaleSessions(user.uid);

    sessionListenerUnsub = onSnapshot(
      query(collection(db,'sessions'), where('uid','==', user.uid)),
      snap => {
        const t = Date.now();
        const fresh = snap.docs.map(d=>({ id:d.id, ...d.data() }))
          .filter(s => s.lastActive && (t - s.lastActive) < SESSION_STALE_MS);
        // Rank by server time. A session whose createdAt hasn't resolved yet
        // (just logged in) counts as the newest, so the new device wins and
        // the OLDER ones sign themselves out — never the new one.
        const ms = s => (s.createdAt && typeof s.createdAt.toMillis === 'function') ? s.createdAt.toMillis() : Infinity;
        fresh.sort((a,b)=> ms(b)-ms(a) || (a.id < b.id ? 1 : -1));
        const lim = Math.max(1, currentUserMaxSessions || 1);
        const myDoc = snap.docs.find(d=>d.id===MY_SESSION_ID);
        const revokedMe = myDoc && myDoc.data().revoked === true;
        const myRank = fresh.findIndex(s=>s.id===MY_SESSION_ID);
        if(revokedMe || (myRank >= 0 && myRank >= lim)){
          pendingSignoutNotice = (currentUserRole==='owner')
            ? 'Signed out: this Master ID just logged in on another device. If that wasn\u2019t you, change your password now.'
            : 'Signed out: this ID is now in use on more devices than allowed.';
          stopSessionGuard();
          signOut(auth);
        }
      },
      err => console.error('session guard listener failed', err)
    );
  }catch(e){ console.error('startSessionGuard failed', e); }
}

function stopSessionGuard(keepDoc){
  if(sessionHeartbeatTimer){ clearInterval(sessionHeartbeatTimer); sessionHeartbeatTimer = null; }
  if(sessionListenerUnsub){ try{ sessionListenerUnsub(); }catch{} sessionListenerUnsub = null; }
  if(!keepDoc && MY_SESSION_ID){
    const id = MY_SESSION_ID; MY_SESSION_ID = null;
    deleteDoc(doc(db,'sessions', id)).catch(()=>{});
  }
}

async function pruneStaleSessions(uid){
  try{
    const qs = await getDocs(query(collection(db,'sessions'), where('uid','==', uid)));
    const t = Date.now();
    qs.forEach(d=>{
      const s = d.data();
      if(!s.lastActive || (t - s.lastActive) > SESSION_STALE_MS * 2){ deleteDoc(d.ref).catch(()=>{}); }
    });
  }catch(e){ /* best-effort cleanup only */ }
}

// Free the seat if the tab is closed outright (no more heartbeats).
window.addEventListener('beforeunload', ()=>{ try{ if(MY_SESSION_ID) deleteDoc(doc(db,'sessions', MY_SESSION_ID)); }catch{} });
