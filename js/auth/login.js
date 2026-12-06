/* ==========================================================================
   js/auth/login.js
   Login / logout buttons, password visibility toggle
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

document.getElementById('loginBtn').addEventListener('click', () => {
  const email = document.getElementById('email').value.trim();
  const pass = document.getElementById('pass').value;
  const errEl = document.getElementById('loginErr');
  errEl.classList.add('hidden'); errEl.classList.remove('flex');
  if (!email||!pass) {
    errEl.classList.remove('hidden'); errEl.classList.add('flex');
    document.getElementById('loginErrText').textContent='Please enter email and password.'; return;
  }
  try{ sessionStorage.removeItem('yng_lastSection'); localStorage.removeItem('yng_lastSection'); }catch(e){}
  setBtnState(true);
  // "Keep me signed in" -> local persistence (survives browser restart);
  // unchecked -> session only (cleared when the tab/browser closes).
  const keepSignedIn = document.getElementById('rememberMe')?.checked !== false;
  const persistence = keepSignedIn ? browserLocalPersistence : browserSessionPersistence;
  setPersistence(auth, persistence)
    .catch(()=>{}) // if persistence can't be set, fall back to default and still try to sign in
    .then(()=> signInWithEmailAndPassword(auth, email, pass))
    .then(()=>{
    // Logged with the email typed at the login box (not currentUserEmail,
    // which isn't set yet at this point) — a fresh sign-in only, never on
    // a page-refresh session restore (that path goes through
    // onAuthStateChanged directly, not through here).
    logActivity('Login', 'profiles', { model: email }, email);
  }).catch(e => {
    errEl.classList.remove('hidden'); errEl.classList.add('flex');
    document.getElementById('loginErrText').textContent = friendlyError(e);
    setBtnState(false);
  });
});

document.addEventListener('keydown', e => {
  if (e.key==='Enter' && document.getElementById('login-section').style.display!=='none') document.getElementById('loginBtn').click();
});

document.getElementById('logoutBtn').addEventListener('click', ()=>signOut(auth));

// Sidebar logout — same action as the profile-menu one, just reachable
// without opening a menu first.
window.signOutFromSidebar = ()=>signOut(auth);

window.togglePasswordVisibility = ()=>{
  const input = document.getElementById('pass');
  const icon = document.getElementById('togglePassIcon');
  const btn = document.getElementById('togglePassBtn');
  const isHidden = input.type === 'password';
  input.type = isHidden ? 'text' : 'password';
  icon.className = isHidden ? 'fas fa-eye-slash' : 'fas fa-eye';
  btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
};
