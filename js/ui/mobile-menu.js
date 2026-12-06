/* ==========================================================================
   js/ui/mobile-menu.js
   Mobile sidebar drawer + top hamburger (plain script, runs during parse)
   ========================================================================== */

/* ─── Sidebar drawer (mobile) ─── */
function toggleMobileMenu(){
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarOverlay').classList.toggle('open');
}
// The top hamburger used to always open the old plain sidebar overlay —
// on mobile that meant two different "see everything" experiences (this
// one, and the bottom bar's nicer More sheet). Routes to the same sheet
// on mobile for one consistent way to navigate; desktop keeps the
// original sidebar toggle since there's no bottom bar there.
function handleTopHamburger(){
  if(window.matchMedia('(max-width:768px)').matches){ openSectionsSheet(); }
  else { toggleMobileMenu(); }
}
function closeMobileMenu(){
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('open');
}
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeMobileMenu(); });

/* ─── Profile dropdown ─── */
function toggleProfileMenu(e){
  e.stopPropagation();
  document.getElementById('profileMenu').classList.toggle('open');
}
document.addEventListener('click', (e)=>{
  const menu = document.getElementById('profileMenu');
  const trigger = document.getElementById('profileTrigger');
  if(menu && menu.classList.contains('open') && !menu.contains(e.target) && !trigger.contains(e.target)){
    menu.classList.remove('open');
  }
});
