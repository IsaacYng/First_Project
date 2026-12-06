/* ==========================================================================
   js/admin/team-members.js
   Team members, active devices, staff controls, forgot-password
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   TEAM MEMBERS — everyone who can sign into this admin panel. Only visible
   to 'owner' role accounts. Client apps can't truly delete another user's
   Firebase Auth account (that needs Admin SDK on a backend), so "removing"
   someone here disables their Firestore profile — loadProfile() checks
   that flag on every login and force-signs-out anyone disabled, even
   though their underlying Auth account still technically exists.
   ═══════════════════════════════════════════════════════════════════════ */
let teamMembers = [];

window.openTeamModal = async ()=>{
  const isMaster = currentUserRole === 'owner';
  document.getElementById('teamModalDesc').textContent = isMaster
    ? "Everyone here can sign in and use this admin panel. Disabling someone blocks their login immediately — it doesn't erase their account, so it can be undone anytime."
    : "Everyone who can sign into this admin panel. Only a Master ID can add someone, disable an account, or send a password reset.";
  document.getElementById('teamAddSection').classList.toggle('hidden', !isMaster);
  document.getElementById('activeDevicesSection').classList.toggle('hidden', !isMaster);
  document.getElementById('teamFormModal').classList.remove('hidden');
  document.getElementById('teamFormModal').classList.add('flex');
  await loadTeamMembers();
  if(isMaster) startActiveDevicesWatch();
};

window.closeTeamModal = ()=>{
  document.getElementById('teamFormModal').classList.add('hidden');
  document.getElementById('teamFormModal').classList.remove('flex');
  stopActiveDevicesWatch();
};

/* ─── Active Devices manager (Master): live view of all signed-in
   sessions, with one-tap remote sign-out (sets revoked → that device's
   own session listener boots it). ─── */
let activeDevicesUnsub = null;

function startActiveDevicesWatch(){
  stopActiveDevicesWatch();
  const listEl = document.getElementById('activeDevicesList');
  if(listEl) listEl.innerHTML = `<div class="py-6 text-center text-slate-400 text-xs"><i class="fas fa-circle-notch fa-spin mr-1"></i> Loading…</div>`;
  try{
    activeDevicesUnsub = onSnapshot(collection(db,'sessions'), snap=>{
      const t = Date.now();
      const fresh = snap.docs.map(d=>({ id:d.id, ...d.data() }))
        .filter(s => s.lastActive && (t - s.lastActive) < SESSION_STALE_MS && !s.revoked)
        .sort((a,b)=> (b.lastActive||0)-(a.lastActive||0));
      renderActiveDevices(fresh);
    }, err=>{
      console.error('active devices listener failed', err);
      if(listEl) listEl.innerHTML = `<div class="py-4 text-center text-red-400 text-xs">Couldn't load devices (check Firestore rules for the sessions collection).</div>`;
    });
  }catch(e){ console.error(e); }
}

function stopActiveDevicesWatch(){
  if(activeDevicesUnsub){ try{ activeDevicesUnsub(); }catch{} activeDevicesUnsub = null; }
}

function renderActiveDevices(list){
  const listEl = document.getElementById('activeDevicesList');
  const countEl = document.getElementById('activeDevicesCount');
  if(countEl) countEl.textContent = list.length;
  if(!listEl) return;
  if(!list.length){ listEl.innerHTML = `<div class="py-4 text-center text-slate-400 text-xs">No active devices right now.</div>`; return; }
  listEl.innerHTML = list.map(s=>{
    const when = s.createdAt && s.createdAt.toMillis ? s.createdAt.toMillis() : (s.lastActive||Date.now());
    const ago = Math.max(0, Math.floor((Date.now()-when)/60000));
    const agoTxt = ago<1 ? 'just now' : ago<60 ? `${ago}m ago` : `${Math.floor(ago/60)}h ago`;
    const isMe = s.id === MY_SESSION_ID;
    const roleTag = s.role==='owner' ? '<span class="text-[9px] font-extrabold text-amber-700 bg-amber-100 rounded px-1.5 py-0.5 uppercase">Master</span>' : '';
    return `<div class="flex items-center gap-3 p-2.5 rounded-xl border border-slate-100 bg-slate-50/60">
      <div class="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center flex-shrink-0"><i class="fas fa-mobile-screen text-slate-400 text-xs"></i></div>
      <div class="min-w-0 flex-1">
        <div class="text-xs font-bold text-slate-700 truncate flex items-center gap-1.5">${escapeHtml(s.name||s.email||'Unknown')} ${roleTag} ${isMe?'<span class="text-[9px] text-emerald-600 font-bold">(this device)</span>':''}</div>
        <div class="text-[10.5px] text-slate-400 truncate">${escapeHtml(s.device||'Device')} · signed in ${agoTxt}</div>
      </div>
      ${isMe ? '' : `<button onclick="revokeDeviceSession('${s.id}')" class="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-500 text-[11px] font-bold hover:bg-red-500 hover:text-white hover:border-red-500 transition-all flex-shrink-0"><i class="fas fa-right-from-bracket text-[10px]"></i> Sign out</button>`}
    </div>`;
  }).join('');
}

window.revokeDeviceSession = async (sessionId)=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can sign out devices.','err'); return; }
  const ok = await showConfirm({
    title: 'Sign out this device?',
    message: 'That device will be signed out within a few seconds and sent back to the login screen.',
    okText: 'Sign it out', okColorClass: 'text-red-500 hover:bg-red-50',
    iconClass: 'fa-right-from-bracket', iconColor: '#C0392B', iconBg: '#FBEBE9'
  });
  if(!ok) return;
  try{
    await updateDoc(doc(db,'sessions', sessionId), { revoked: true });
    logActivity('Device Signed Out', 'sessions', { model: 'remote sign-out' });
    toast('Device signed out.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

async function loadTeamMembers(){
  const list = document.getElementById('teamMembersList');
  list.innerHTML = `<div class="text-xs text-slate-400 text-center py-4"><i class="fas fa-circle-notch animate-spin mr-1.5"></i>Loading…</div>`;
  try{
    const snap = await getDocs(collection(db,'profiles'));
    teamMembers = snap.docs.map(d=>({id:d.id,...d.data()}));
    renderTeamMembersList();
  }catch(e){
    list.innerHTML = `<div class="text-xs text-red-500 text-center py-4">Couldn't load team members: ${friendlyError(e)}</div>`;
  }
}

function renderTeamMembersList(){
  const list = document.getElementById('teamMembersList');
  if(!teamMembers.length){ list.innerHTML = `<div class="text-xs text-slate-400 text-center py-4">No team members found.</div>`; return; }
  const sorted = [...teamMembers].sort((a,b)=>(a.name||'').localeCompare(b.name||''));
  list.innerHTML = sorted.map(m=>{
    const isSelf = m.id === auth.currentUser?.uid;
    const isActive = m.active !== false;
    const initial = (m.name||'?').charAt(0).toUpperCase();
    const color = m.avatarColor || AVATAR_COLORS[0];
    const avatarInner = m.photoBase64 ? `<img src="${escapeHtml(m.photoBase64)}" class="w-full h-full object-cover" alt="${escapeHtml(m.name||'Staff')} avatar">` : initial;
    // Role badges are Master-only information. Showing everyone which
    // account is the Master ID hands out the single most useful clue for
    // guessing a password worth guessing — so to anyone who isn't a Master
    // themselves, every teammate simply looks like a teammate.
    const canSeeRoles = currentUserRole === 'owner';
    const roleBadge = !canSeeRoles ? ''
      : m.role==='owner' ? '<span class="badge badge-blue ml-1">Master ID</span>'
      : m.role==='recondition' ? '<span class="badge badge-neutral ml-1">Recondition ID</span>' : '';
    // Same reasoning for the email address — it's half of a login. Your own
    // address still shows (you already know it); everyone else's is hidden
    // unless you're a Master ID who needs it to send a password reset.
    const contactLine = (canSeeRoles || isSelf)
      ? `${escapeHtml(m.email||'')}${m.mobile?' · '+escapeHtml(m.mobile):''}`
      : (m.mobile ? escapeHtml(m.mobile) : '<span class="italic opacity-60">Contact hidden</span>');
    return `<div class="flex items-center gap-3 p-3 border border-slate-100 rounded-xl ${!isActive?'opacity-60':''}">
      <div class="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0 overflow-hidden" style="background:${color}">${avatarInner}</div>
      <div class="flex-1 min-w-0">
        <div class="text-sm font-bold text-slate-800 truncate">${escapeHtml(m.name||'Unnamed')} ${isSelf?'<span class="text-[10px] text-slate-400 font-semibold">(you)</span>':''} ${roleBadge}</div>
        <div class="text-[11px] text-slate-400 truncate">${contactLine}</div>
        ${m.bio ? `<div class="text-[11px] text-slate-500 italic truncate mt-0.5">${escapeHtml(m.bio)}</div>` : ''}
      </div>
      ${!isActive ? '<span class="badge badge-red flex-shrink-0">Disabled</span>' : ''}
      ${currentUserRole==='owner' ? `
      <div class="flex items-center gap-1.5 flex-shrink-0" title="Devices allowed at once">
        <i class="fas fa-mobile-screen text-slate-300 text-xs"></i>
        <input type="number" min="1" max="20" value="${Number(m.maxSessions)>0?Number(m.maxSessions):(m.role==='owner'?1:3)}"
          onchange="setStaffMaxSessions('${m.id}', this.value)"
          class="w-12 bg-slate-50 border border-slate-200 rounded-md px-1.5 py-1 text-xs text-center outline-none focus:border-bajaj-blue"/>
      </div>` : ''}
      ${currentUserRole==='owner' ? `
      <div class="flex items-center gap-1.5 flex-shrink-0">
        ${!isSelf ? `<button onclick="sendStaffPasswordReset('${escapeJsAttr(m.email)}')" title="Send password reset" class="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-bajaj-blue hover:border-bajaj-blue transition-all"><i class="fas fa-key text-xs"></i></button>
        <button onclick="toggleStaffActive('${m.id}', ${isActive})" title="${isActive?'Disable':'Enable'}" class="w-8 h-8 flex items-center justify-center rounded-lg border ${isActive?'border-red-200 text-red-500 hover:bg-red-50':'border-emerald-200 text-emerald-600 hover:bg-emerald-50'} transition-all"><i class="fas ${isActive?'fa-user-slash':'fa-user-check'} text-xs"></i></button>` : ''}
      </div>` : ''}
    </div>`;
  }).join('');
}

window.addTeamMember = async ()=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can add team members.','err'); return; }
  const name = document.getElementById('newStaffName').value.trim();
  const email = document.getElementById('newStaffEmail').value.trim();
  const pass = document.getElementById('newStaffPass').value;
  const role = document.getElementById('newStaffRole').value === 'recondition' ? 'recondition' : 'staff';
  let maxSessions = parseInt(document.getElementById('newStaffMaxSessions')?.value, 10);
  if(!(maxSessions >= 1)) maxSessions = 3;
  if(maxSessions > 20) maxSessions = 20;
  if(!name || !email){ toast('Name and email are required.','err'); return; }
  if(!/^\S+@\S+\.\S+$/.test(email)){ toast('Enter a valid email address.','err'); return; }
  if(!pass || pass.length < 6){ toast('Temporary password must be at least 6 characters.','err'); return; }
  try{
    // Created on the SECONDARY auth instance so this doesn't sign the
    // current admin out of their own session (see the constant's comment
    // near the top of this file for why).
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, pass);
    await setDoc(doc(db,'profiles',cred.user.uid), {
      name, email, role, active:true, maxSessions, avatarColor: AVATAR_COLORS[teamMembers.length % AVATAR_COLORS.length]
    });
    await signOut(secondaryAuth); // clean up the temporary session
    logActivity('Team Member Added', 'profiles', { model: name, customerName: email });
    toast(`${name} can now sign in.`);
    document.getElementById('newStaffName').value = '';
    document.getElementById('newStaffEmail').value = '';
    document.getElementById('newStaffPass').value = '';
    document.getElementById('newStaffRole').value = 'staff';
    const msEl = document.getElementById('newStaffMaxSessions'); if(msEl) msEl.value = '3';
    document.getElementById('newStaffRole')?._csSync?.();
    await loadTeamMembers();
  }catch(e){
    const msg = friendlyError(e);
    toast('Error: '+msg,'err');
  }
};

window.setStaffMaxSessions = async (uid, value)=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can change device limits.','err'); return; }
  let n = parseInt(value, 10);
  if(!(n >= 1)) n = 1;
  if(n > 20) n = 20;
  try{
    await updateDoc(doc(db,'profiles',uid), { maxSessions: n });
    const member = teamMembers.find(m=>m.id===uid);
    logActivity('Device Limit Changed', 'profiles', { model: (member?.name||''), customerName: n + ' devices' });
    toast(`Device limit set to ${n}.`);
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.toggleStaffActive = async (uid, currentlyActive)=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can do that.','err'); return; }
  const member = teamMembers.find(m=>m.id===uid);
  if(!member) return;
  const proceed = await showConfirm({
    title: currentlyActive ? `Disable ${member.name}?` : `Re-enable ${member.name}?`,
    message: currentlyActive
      ? `<b>${escapeHtml(member.name)}</b> won't be able to sign in anymore. Their account itself isn't deleted — you can re-enable it anytime.`
      : `<b>${escapeHtml(member.name)}</b> will be able to sign in again.`,
    okText: currentlyActive ? 'Disable' : 'Enable',
    okColorClass: currentlyActive ? 'text-red-500 hover:bg-red-50' : 'text-emerald-600 hover:bg-emerald-50',
    iconClass: currentlyActive ? 'fa-user-slash' : 'fa-user-check',
    iconColor: currentlyActive ? '#ef4444' : '#059669',
    iconBg: currentlyActive ? '#FDEDED' : '#ECFDF5'
  });
  if(!proceed) return;
  try{
    await updateDoc(doc(db,'profiles',uid), { active: !currentlyActive });
    logActivity(currentlyActive ? 'Team Member Disabled' : 'Team Member Enabled', 'profiles', { model: member.name, customerName: member.email });
    toast(currentlyActive ? `${member.name} has been disabled.` : `${member.name} re-enabled.`);
    await loadTeamMembers();
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.sendStaffPasswordReset = async (email)=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can do that.','err'); return; }
  try{
    await sendPasswordResetEmail(auth, email);
    toast(`Password reset link sent to ${email}.`);
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.handleForgotPassword = async ()=>{
  const email = document.getElementById('email')?.value.trim();
  if(!email){ toast('Type your email in the field above first, then tap "Forgot password?" again.','err'); return; }
  try{
    await sendPasswordResetEmail(auth, email);
    toast(`If an account exists for ${email}, a reset link has been sent.`);
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};
