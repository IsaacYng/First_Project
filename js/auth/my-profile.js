/* ==========================================================================
   js/auth/my-profile.js
   My Profile modal — name/avatar, password change, own activity
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   MY PROFILE — personal name/avatar, password change, own activity feed.
   ═══════════════════════════════════════════════════════════════════════ */
window.openProfileModal = ()=>{
  document.getElementById('profileNameInput').value = currentUserName;
  document.getElementById('profileEmailDisplay').value = currentUserEmail;
  document.getElementById('profileMobileInput').value = currentUserMobile;
  document.getElementById('profileBioInput').value = currentUserBio;
  document.getElementById('profileCurrentPass').value = '';
  document.getElementById('profileNewPass').value = '';
  document.getElementById('profileConfirmPass').value = '';
  pendingProfilePhoto = null; // reset staged photo each time the modal opens fresh
  const memberSinceEl = document.getElementById('profileMemberSince');
  const creationTime = auth.currentUser?.metadata?.creationTime;
  memberSinceEl.textContent = creationTime ? 'Member since ' + new Date(creationTime).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}) : '';
  renderAvatarColorPicker();
  renderMyActivity();
  document.getElementById('profileFormModal').classList.remove('hidden');
  document.getElementById('profileFormModal').classList.add('flex');
};

window.closeProfileModal = ()=>{
  document.getElementById('profileFormModal').classList.add('hidden');
  document.getElementById('profileFormModal').classList.remove('flex');
};

// Shows: a newly-staged photo > the saved photo > colour+initial, in that
// priority order, so the preview always reflects what Save Changes would
// actually write.
function renderAvatarColorPicker(){
  const wrap = document.getElementById('avatarColorPicker');
  const preview = document.getElementById('profileAvatarPreview');
  const removeBtn = document.getElementById('removePhotoBtn');
  const name = document.getElementById('profileNameInput').value || currentUserName;
  const effectivePhoto = pendingProfilePhoto !== null ? pendingProfilePhoto : currentUserPhoto;
  if(effectivePhoto){
    preview.innerHTML = `<img src="${escapeHtml(effectivePhoto)}" class="w-full h-full object-cover" alt="Profile photo preview">`;
    preview.style.background = 'transparent';
    removeBtn.classList.remove('hidden');
  } else {
    preview.textContent = name.charAt(0).toUpperCase();
    preview.style.background = currentUserAvatarColor;
    removeBtn.classList.add('hidden');
  }
  wrap.innerHTML = AVATAR_COLORS.map(c=>`
    <button type="button" onclick="selectAvatarColor('${c}')" style="background:${c}"
      class="w-6 h-6 rounded-full flex-shrink-0 transition-all ${c===currentUserAvatarColor?'ring-2 ring-offset-2 ring-slate-400':''}"></button>
  `).join('');
}

window.selectAvatarColor = (color)=>{
  currentUserAvatarColor = color;
  renderAvatarColorPicker();
};

// Resized/compressed client-side and stored as base64 directly in the
// Firestore doc — this project doesn't need Firebase Storage set up just
// for a small square avatar, and a 160x160 JPEG comfortably clears
// Firestore's 1MB document limit with plenty of room to spare.
window.handleProfilePhotoSelect = (event)=>{
  const file = event.target.files[0];
  if(!file) return;
  if(!file.type.startsWith('image/')){ toast('Please choose an image file.','err'); return; }
  const reader = new FileReader();
  reader.onload = (e)=>{
    const img = new Image();
    img.onload = ()=>{
      // A round avatar never needs to be big — 100px is already sharp on
      // any screen it actually appears at, and keeping this small matters
      // more now that every account's photo eats into the same shared
      // storage cap as the Document Vault.
      const size = 100;
      const canvas = document.createElement('canvas');
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext('2d');
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide)/2, sy = (img.height - minSide)/2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      let quality = 0.7;
      let base64 = canvas.toDataURL('image/jpeg', quality);
      while(base64.length > 80000 && quality > 0.3){
        quality -= 0.1;
        base64 = canvas.toDataURL('image/jpeg', quality);
      }
      if(base64.length > 80000){ toast('Photo is too large even after compression — try a simpler image.','err'); return; }
      pendingProfilePhoto = base64;
      renderAvatarColorPicker();
    };
    img.onerror = ()=>toast('Could not read that image.','err');
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
  event.target.value = ''; // lets the same file be re-selected later if needed
};

window.removeProfilePhoto = ()=>{
  pendingProfilePhoto = ''; // explicit "remove" marker, distinct from null ("no change")
  renderAvatarColorPicker();
};

window.saveProfileInfo = async ()=>{
  const name = document.getElementById('profileNameInput').value.trim();
  const mobile = document.getElementById('profileMobileInput').value.trim();
  const bio = document.getElementById('profileBioInput').value.trim();
  if(!name){ toast('Name cannot be empty.','err'); return; }
  const updateData = { name, avatarColor: currentUserAvatarColor, mobile, bio };
  if(pendingProfilePhoto !== null) updateData.photoBase64 = pendingProfilePhoto;
  try{
    await setDoc(doc(db,'profiles',auth.currentUser.uid), updateData, { merge:true });
    try{ await updateProfile(auth.currentUser, { displayName: name }); }catch{} // best-effort, Firestore is the source of truth here
    currentUserName = name;
    currentUserMobile = mobile;
    currentUserBio = bio;
    if(pendingProfilePhoto !== null) currentUserPhoto = pendingProfilePhoto;
    pendingProfilePhoto = null;
    document.getElementById('headerUserName').textContent = name;
    const avatarEl = document.getElementById('navAvatar');
    if(currentUserPhoto){
      avatarEl.innerHTML = `<img src="${escapeHtml(currentUserPhoto)}" class="w-full h-full object-cover rounded-full" alt="Profile photo">`;
      avatarEl.style.background = 'transparent';
    } else {
      avatarEl.innerHTML = '';
      avatarEl.textContent = name.charAt(0).toUpperCase();
      avatarEl.style.background = currentUserAvatarColor;
    }
    const pmName = document.getElementById('profileMenuName'); if(pmName) pmName.textContent = name;
    toast('Profile updated.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.changeOwnPassword = async ()=>{
  const current = document.getElementById('profileCurrentPass').value;
  const next = document.getElementById('profileNewPass').value;
  const confirm = document.getElementById('profileConfirmPass').value;
  if(!current || !next || !confirm){ toast('Fill in all three password fields.','err'); return; }
  if(next.length < 6){ toast('New password must be at least 6 characters.','err'); return; }
  if(next !== confirm){ toast("New password and confirmation don't match.",'err'); return; }
  try{
    // Firebase requires re-proving the current password before allowing a
    // sensitive change like this — protects against someone using an
    // already-open session on a shared computer to lock the real owner out.
    const cred = EmailAuthProvider.credential(auth.currentUser.email, current);
    await reauthenticateWithCredential(auth.currentUser, cred);
    await updatePassword(auth.currentUser, next);
    document.getElementById('profileCurrentPass').value = '';
    document.getElementById('profileNewPass').value = '';
    document.getElementById('profileConfirmPass').value = '';
    toast('Password updated.');
  }catch(e){
    const msg = friendlyError(e);
    toast('Error: '+msg,'err');
  }
};

function renderMyActivity(){
  const wrap = document.getElementById('myActivityList');
  if(!wrap) return;
  const isMaster = currentUserRole === 'owner';
  // Login timestamps are Master-only audit data (full picture lives in the
  // main Activity Log) — a Normal ID's own "My Activity" summary never
  // includes even their own logins.
  const allMine = (activityLogData||[]).filter(a=>a.by===currentUserEmail && (isMaster || a.action!=='Login'));
  const statsWrap = document.getElementById('myActivityStats');
  if(statsWrap){
    if(!allMine.length){
      statsWrap.innerHTML = '';
    } else {
      const now = new Date();
      const thisMonthCount = allMine.filter(a=>{
        const at = a.at?.toDate ? a.at.toDate() : new Date(a.at);
        return at.getMonth()===now.getMonth() && at.getFullYear()===now.getFullYear();
      }).length;
      const counts = {};
      allMine.forEach(a=>{ counts[a.action] = (counts[a.action]||0)+1; });
      const topAction = Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];
      statsWrap.innerHTML = `
        <div class="bg-slate-50 rounded-lg p-2.5 text-center">
          <div class="text-lg font-extrabold text-slate-800">${allMine.length}</div>
          <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Total Actions</div>
        </div>
        <div class="bg-slate-50 rounded-lg p-2.5 text-center">
          <div class="text-lg font-extrabold text-slate-800">${thisMonthCount}</div>
          <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wide">This Month</div>
        </div>
        <div class="bg-slate-50 rounded-lg p-2.5 text-center">
          <div class="text-[13px] font-extrabold text-slate-800 truncate" title="${escapeHtml(topAction?.[0]||'—')}">${escapeHtml(topAction?.[0]||'—')}</div>
          <div class="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Most Common</div>
        </div>`;
    }
  }
  const mine = allMine.slice(0,25);
  if(!mine.length){ wrap.innerHTML = `<div class="text-xs text-slate-400 text-center py-4">No activity recorded yet.</div>`; return; }
  wrap.innerHTML = mine.map(a=>{
    const at = a.at?.toDate ? a.at.toDate() : new Date(a.at);
    const style = ACTION_STYLE[a.action] || {icon:'fa-circle-info', cls:'badge-neutral'};
    return `<div class="flex items-center gap-2.5 text-xs border-b border-slate-50 pb-2">
      <span class="badge ${style.cls} flex-shrink-0"><i class="fas ${style.icon}"></i> ${escapeHtml(a.action||'')}</span>
      <span class="text-slate-600 truncate flex-1">${escapeHtml(a.model||'')}</span>
      <span class="text-slate-400 flex-shrink-0">${at.toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}</span>
    </div>`;
  }).join('');
}

window.exportMyActivity = ()=>{
  const isMaster = currentUserRole === 'owner';
  const mine = (activityLogData||[]).filter(a=>a.by===currentUserEmail && (isMaster || a.action!=='Login'));
  if(!mine.length){ toast('No activity to export yet.','warn'); return; }
  const rows = mine.map(a=>{
    const at = a.at?.toDate ? a.at.toDate() : new Date(a.at);
    return {
      'Date': at.toLocaleDateString('en-GB'),
      'Time': at.toLocaleTimeString('en-GB'),
      'Action': a.action||'',
      'Where': TRASH_LABELS[a.collection]||a.collection||'',
      'Details': a.model||'',
      'Customer': a.customerName||''
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{wch:12},{wch:10},{wch:18},{wch:14},{wch:26},{wch:22}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'My Activity');
  XLSX.writeFile(wb, `my_activity_${currentUserName.replace(/\s+/g,'_')}_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`Exported ${rows.length} entries.`);
};
