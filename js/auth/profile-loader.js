/* ==========================================================================
   js/auth/profile-loader.js
   Current-user profile vars, sidebar labels, greeting, loadProfile()
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

const AVATAR_COLORS = ['#0FA4AF','#0FA4AF','#059669','#7C3AED','#DC2626','#0891B2','#DB2777','#4B5563'];

let currentUserRole = 'owner'; // backward-compatible default — see loadProfile

let currentUserMaxSessions = 1; // how many devices this ID may use at once (set in loadProfile)

let currentUserAvatarColor = AVATAR_COLORS[0];

let currentUserPhoto = ''; // base64 data URL, empty if none set

let currentUserBio = '';

let currentUserMobile = '';

// Staged photo change, only committed to Firestore when Save Changes is
// clicked — null means "no change made this session", '' means "explicitly
// removed", a data URL string means "new photo chosen".
let pendingProfilePhoto = null;

// Hides a sidebar heading only when every nav link under it is hidden, so
// headings stay visible for the groups a role CAN see, and no heading is
// ever left floating above an empty gap. Walks forward from each label
// until the next label, which is exactly how the markup groups them.
function hideEmptySidebarLabels(){
  document.querySelectorAll('.sidebar-section-label').forEach(label=>{
    let anyVisible = false;
    let node = label.nextElementSibling;
    while(node && !node.classList.contains('sidebar-section-label')){
      if(node.classList.contains('sidebar-link') && !node.classList.contains('hidden')){ anyVisible = true; break; }
      node = node.nextElementSibling;
    }
    label.classList.toggle('hidden', !anyVisible);
  });
}

// Good Morning/Afternoon/Evening — a small personal touch on the landing
// page, based on the device's local clock and whatever name is on file.
function renderGreeting(){
  const textEl = document.getElementById('greetingText');
  if(!textEl) return;
  const hour = new Date().getHours();
  let greeting, icon;
  if(hour < 5){ greeting = 'Working late'; icon = 'fa-moon'; }
  else if(hour < 12){ greeting = 'Good Morning'; icon = 'fa-sun'; }
  else if(hour < 17){ greeting = 'Good Afternoon'; icon = 'fa-cloud-sun'; }
  else if(hour < 21){ greeting = 'Good Evening'; icon = 'fa-cloud-moon'; }
  else { greeting = 'Working late'; icon = 'fa-moon'; }
  const firstName = (currentUserName||'Admin').trim().split(/\s+/)[0];
  textEl.textContent = `${greeting}, ${firstName}!`;
  const iconEl = document.getElementById('greetingIcon');
  if(iconEl) iconEl.innerHTML = `<i class="fas ${icon}"></i>`;
  const dateEl = document.getElementById('greetingDate');
  if(dateEl) dateEl.textContent = new Date().toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
}

async function loadProfile(uid) {
  try {
    const snap = await getDoc(doc(db,"profiles",uid));
    const data = snap.exists() ? snap.data() : {};
    // A profile disabled from Team Members blocks login immediately, even
    // if the account itself still technically exists in Firebase Auth
    // (client apps can't truly delete other users' accounts — see the
    // Team Members modal for why this is a deactivate, not a delete).
    if(data.active === false){
      toast('This account has been disabled. Contact an admin.', 'err');
      await signOut(auth);
      return;
    }
    const name = data.name || 'Admin';
    currentUserName = name;
    if(data.role === undefined){
      // No role recorded — either a pre-existing account from before Team
      // Members existed, or a profile doc that's incomplete. This must
      // NEVER just default to Master ID for everyone with a missing role
      // field, or any stray/incomplete profile silently becomes an admin.
      // Instead: only auto-grant Master ID if NO Master ID exists ANYWHERE
      // in the system yet (the true first-time-setup case) — otherwise it
      // safely falls back to Normal ID.
      let ownerExists = true;
      try{
        const ownerSnap = await getDocs(query(collection(db,'profiles'), where('role','==','owner')));
        ownerExists = !ownerSnap.empty;
      }catch{ /* if this check fails for any reason, fail safe (assume an owner exists) */ }
      currentUserRole = ownerExists ? 'staff' : 'owner';
      try{ await setDoc(doc(db,'profiles',uid), { role: currentUserRole }, { merge:true }); }catch{}
    } else {
      currentUserRole = data.role;
    }
    // Device limit for the concurrent-login guard. Master ID defaults to a
    // single device (so a second login is a leak signal); other IDs default
    // to 3 (showroom staff share a login across a few devices). Either can
    // be overridden per account via maxSessions on the profile.
    currentUserMaxSessions = (currentUserRole === 'owner')
      ? (Number(data.maxSessions) > 0 ? Number(data.maxSessions) : 1)
      : (Number(data.maxSessions) > 0 ? Number(data.maxSessions) : 3);
    currentUserAvatarColor = data.avatarColor || AVATAR_COLORS[0];
    currentUserPhoto = data.photoBase64 || '';
    currentUserBio = data.bio || '';
    currentUserMobile = data.mobile || '';
    document.getElementById('headerUserName').textContent = name;
    const avatarEl = document.getElementById('navAvatar');
    if(currentUserPhoto){
      avatarEl.innerHTML = `<img src="${escapeHtml(currentUserPhoto)}" class="w-full h-full object-cover rounded-full" alt="Profile photo">`;
      avatarEl.style.background = 'transparent';
    } else {
      avatarEl.textContent = name.charAt(0).toUpperCase();
      avatarEl.style.background = currentUserAvatarColor;
    }
    const pmName = document.getElementById('profileMenuName'); if(pmName) pmName.textContent = name;
    renderGreeting();
    const pmEmail = document.getElementById('profileMenuEmail'); if(pmEmail) pmEmail.textContent = currentUserEmail;
    const pmRole = document.getElementById('profileMenuRoleBadge');
    if(pmRole){
      // Master ID gets a visible badge; Normal ID gets none at all — no
      // need to label everyone who *isn't* special.
      pmRole.textContent = 'Master ID';
      pmRole.className = currentUserRole==='owner' ? 'badge badge-blue' : 'badge badge-blue hidden';
      pmRole.style.cssText = 'font-size:9px;padding:1px 6px;vertical-align:middle;';
    }
    const teamBtn = document.getElementById('teamMembersMenuBtn');
    if(teamBtn) teamBtn.classList.remove('hidden'); // everyone can view the team; only Master ID can manage it
    // Activity Log shows EVERYONE's actions across the whole system — a
    // Normal ID only gets to see their own via "My Activity" in Profile.
    const ALL_NAV_IDS = ['navFinanceTool','navSheetTool','navDashboard','navPrice','navInv','navHHInv','navAllInv','navExchange','navExchangeSr','navReconStock','navPaymentLedger',
      'navCustomers','navFin','navAcc','navDocs','navStorage','navEvents','navStock','navHHStock','navChalans',
      'navHistory','navTrash','navImportant','navModelAliases'];
    ALL_NAV_IDS.forEach(id=>document.getElementById(id)?.classList.remove('hidden'));

    // A Master ID is never restricted anywhere in this app — these two are
    // simply not offered to anyone else.
    const historyNavBtn = document.getElementById('navHistory');
    if(historyNavBtn) historyNavBtn.classList.toggle('hidden', currentUserRole !== 'owner');
    // HH Stock Report is off for everyone except a Master ID, who is never
    // restricted anywhere in this app.
    const hhStockNavBtn = document.getElementById('navHHStock');
    if(hhStockNavBtn) hhStockNavBtn.classList.toggle('hidden', currentUserRole !== 'owner');
    // Important Info is visible to everyone now — Contacts are shared team
    // info; Links and Credentials stay Master-only inside the page itself.
    const importantNavBtn = document.getElementById('navImportant');
    if(importantNavBtn) importantNavBtn.classList.remove('hidden');
    // Model Aliases affects price/insurance lookups app-wide, so only a
    // Master ID manages it — staff shouldn't casually link two models
    // together without oversight.
    const modelAliasNavBtn = document.getElementById('navModelAliases');
    if(modelAliasNavBtn) modelAliasNavBtn.classList.toggle('hidden', currentUserRole !== 'owner');
    // HFL Finance and Accessories are Master-only — staff don't manage
    // finance schemes or accessory default prices.
    ['navFin','navAcc','mNavFin','mNavAcc'].forEach(id=>{
      const b = document.getElementById(id);
      if(b) b.classList.toggle('hidden', currentUserRole !== 'owner');
    });
    // Fix Numbering / Resolve Duplicates are data-repair tools, not day-to-
    // day sales work — a mis-click doesn't destroy anything (both confirm
    // first), but they're clutter for staff whose job is Add/Sell/Chalan,
    // so keep them Master-only to keep the toolbar focused on what staff
    // actually need.
    ['fixSnBtn','fixHHSnBtn','fixExchangeSnBtn','resolveDupBtnInv','resolveDupBtnHH','resolveDupBtnAll'].forEach(id=>{
      const btn = document.getElementById(id);
      if(btn) btn.classList.toggle('hidden', currentUserRole !== 'owner');
    });
    const toolsLabel = document.getElementById('navToolsLabel');
    if(toolsLabel) toolsLabel.classList.remove('hidden');

    // Recondition ID — a narrow role for whoever handles reconditioning
    // on traded-in bikes. They manage their own Recondition Stock in
    // full, and — as originally — also have full control of Exchange
    // Stock (Mela + Showroom), plus the reference pages they need while
    // reconditioning. Not Dashboard, which surfaces business-wide
    // numbers that aren't their concern.
    const isRecondition = currentUserRole === 'recondition';
    if(pmRole && isRecondition){
      pmRole.textContent = 'Recondition ID';
      pmRole.className = 'badge badge-neutral';
      pmRole.style.cssText = 'font-size:9px;padding:1px 6px;vertical-align:middle;';
    }
    // Recondition ID sees Recondition Stock, Exchange Stock (Mela +
    // Showroom, full control) and view-only reference pages — every
    // other nav item is hidden outright rather than shown read-only.
    // Explicit map, not a derived-from-key guess — several IDs
    // (navHHInv, navAllInv, navHHStock) don't follow a simple
    // capitalize pattern. blockIfReconditionOnly() stays in place on
    // every write path too, as defense-in-depth in case a section is
    // ever reached some other way.
    const RECON_NAV_MAP = {
      financeTool:'navFinanceTool', sheetTool:'navSheetTool',
      dashboard:'navDashboard', price:'navPrice', inv:'navInv', hhinv:'navHHInv', allinv:'navAllInv',
      exchange:'navExchange', exchangeSr:'navExchangeSr', reconditionStock:'navReconStock', paymentLedger:'navPaymentLedger', customers:'navCustomers', fin:'navFin', acc:'navAcc',
      docs:'navDocs', storage:'navStorage', events:'navEvents', stock:'navStock', hhstock:'navHHStock',
      chalans:'navChalans', history:'navHistory', trash:'navTrash', important:'navImportant', modelAliases:'navModelAliases'
    };
    const RECON_FULL = ['reconditionStock','exchange','exchangeSr'];
    const RECON_READONLY = ['docs','storage','price','events','trash','sheetTool'];
    if(isRecondition){
      Object.entries(RECON_NAV_MAP).forEach(([key,id])=>{
        const keep = RECON_FULL.includes(key) || RECON_READONLY.includes(key);
        if(!keep) document.getElementById(id)?.classList.add('hidden');
      });
    }
    // Drives the CSS below that strips Add/Edit/Delete controls out of the
    // read-only sections, so those pages genuinely look view-only rather
    // than showing buttons that just error out when tapped.
    document.body.classList.toggle('role-recondition', isRecondition);
    document.body.classList.toggle('role-owner', currentUserRole === 'owner');
    // Section labels stay visible for every role — they're what makes the
    // menu readable. A label is only hidden when nothing under it survived
    // the role filter, so a heading never sits above an empty gap.
    hideEmptySidebarLabels();
  } catch { document.getElementById('headerUserName').textContent = 'Admin'; }
}
