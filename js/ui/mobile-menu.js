/* ==========================================================================
   js/ui/mobile-menu.js
   Mobile sidebar drawer + top hamburger (plain script, runs during parse)
   ========================================================================== */

/* ─── App drawer ───
   Phone/tablet: slides in over the page (hamburger, swipe-right from the left
   edge, tap the dim overlay, Esc or swipe-left to close).
   PC (>=1024px): open from the start; the hamburger / chevron / a swipe-left
   slides it shut and the page widens. The choice is remembered. */
const DRAWER_DESKTOP_MQ = '(min-width:1024px)';
function isDrawerDesktop(){ return window.matchMedia(DRAWER_DESKTOP_MQ).matches; }
function setDrawerCollapsed(collapsed){
  document.documentElement.classList.toggle('sidebar-collapsed', collapsed);
  try{ localStorage.setItem('yng_drawerCollapsed', collapsed ? '1' : '0'); }catch(e){}
  const b = document.getElementById('hamburgerOpen'); if(b) b.setAttribute('aria-expanded', String(!collapsed));
}
function toggleMobileMenu(){
  if(isDrawerDesktop()){ setDrawerCollapsed(!document.documentElement.classList.contains('sidebar-collapsed')); return; }
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('sidebarOverlay').classList.toggle('open');
}
function handleTopHamburger(){ toggleMobileMenu(); }
// Called after every navigation click: closes the phone drawer, but leaves
// the PC drawer exactly as the person set it.
function closeMobileMenu(){
  if(isDrawerDesktop()) return;
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('open');
}
function openDrawerNow(){
  if(isDrawerDesktop()){ setDrawerCollapsed(false); return; }
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebarOverlay').classList.add('open');
}
function closeDrawerNow(){
  if(isDrawerDesktop()){ setDrawerCollapsed(true); return; }
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('open');
}
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeMobileMenu(); });
window.addEventListener('resize', ()=>{ if(isDrawerDesktop()){ document.getElementById('sidebar')?.classList.remove('open'); document.getElementById('sidebarOverlay')?.classList.remove('open'); } });

// Slide gestures (touch + mouse drag): drag the drawer left to close it;
// on a phone, drag right from the very left edge to open it.
(function initDrawerSlide(){
  let startX = null, startY = 0, mode = null;
  document.addEventListener('pointerdown', e=>{
    const sb = document.getElementById('sidebar'); if(!sb) return;
    if(sb.contains(e.target)){ startX = e.clientX; startY = e.clientY; mode = 'close'; }
    else if(!isDrawerDesktop() && e.pointerType === 'touch' && e.clientX < 22){ startX = e.clientX; startY = e.clientY; mode = 'open'; }
    else startX = null;
  }, {passive:true});
  document.addEventListener('pointerup', e=>{
    if(startX === null) return;
    const dx = e.clientX - startX, dy = Math.abs(e.clientY - startY);
    if(dy < 60 && mode === 'close' && dx < -70) closeDrawerNow();
    else if(dy < 60 && mode === 'open' && dx > 70) openDrawerNow();
    startX = null;
  }, {passive:true});
  document.addEventListener('pointercancel', ()=>{ startX = null; }, {passive:true});
})();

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
