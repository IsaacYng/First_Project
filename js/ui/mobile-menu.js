/* ==========================================================================
   js/ui/mobile-menu.js
   Mobile sidebar drawer + top hamburger (plain script, runs during parse)
   ========================================================================== */

/* ─── Sidebar drawer (mobile) ─── */
function toggleMobileMenu(){
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarOverlay').classList.toggle('open');
}
// The top hamburger opens the app drawer on every screen size.
// (The bottom tab bar and the boxed "All sections" sheet are retired.)
function handleTopHamburger(){ toggleMobileMenu(); }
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
