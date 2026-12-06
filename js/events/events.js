/* ==========================================================================
   js/events/events.js
   Events & Offers — melas, campaigns, popup carousel
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   EVENTS & OFFERS — melas, seasonal offers, campaigns. Whatever's running
   today (start date <= today <= end date) shows as a popup automatically
   on login/refresh, and everything is manageable from its own page.
   ═══════════════════════════════════════════════════════════════════════ */
let events = [];

let eventEditingId = null;

let eventPopupShownThisLoad = false;

let eventPopupAutoSlideTimer = null;

let eventPopupCountdownTimers = [];

function loadEvents(){
  onSnapshot(collection(db,"events"), snap => {
    events = snap.docs.map(d=>({id:d.id,...d.data()}));
    markPageReady('pg_events');
    renderEventsPage();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
    if(!eventPopupShownThisLoad){
      eventPopupShownThisLoad = true; // only auto-pop once per login/refresh, not on every live update
      checkAndShowEventPopup();
    }
  }, err => {
    console.error('events listener failed', err);
  });
}

// Today-relative status for a given event, used both for the page's status
// badges and for deciding which event(s) qualify for the auto-popup.
function eventStatus(ev){
  const today = new Date(); today.setHours(0,0,0,0);
  const start = new Date(ev.startDate); start.setHours(0,0,0,0);
  const end = new Date(ev.endDate); end.setHours(23,59,59,999);
  if(today < start) return 'upcoming';
  if(today > end) return 'ended';
  return 'running';
}

// Whichever event's date range covers today, if any — used to default HH
// Inventory's Mela/Event field during a live mela instead of clearing it
// (and making staff retype the same mela name) after every single unit
// added. If two events somehow overlap, the one that started most recently
// wins — the more specific/current one of the two.
function getActiveMelaEventName(){
  const running = events.filter(ev => eventStatus(ev)==='running');
  if(!running.length) return '';
  running.sort((a,b)=> new Date(b.startDate) - new Date(a.startDate));
  return (running[0].title||'').trim();
}

function daysUntil(dateStr){
  const today = new Date(); today.setHours(0,0,0,0);
  const target = new Date(dateStr); target.setHours(0,0,0,0);
  return Math.round((target - today) / (24*60*60*1000));
}

function renderEventsPage(){
  const wrap = document.getElementById('eventsListWrap');
  if(!wrap) return;
  if(!isPageReady('pg_events')){ renderCardSkeleton('eventsListWrap', 3); ensurePageReadyTimeout('pg_events', renderEventsPage); return; }
  if(!events.length){
    wrap.innerHTML = `<div class="col-span-full text-center py-12 text-slate-400"><i class="fas fa-bullhorn text-3xl opacity-25 block mb-2"></i><p class="text-sm">No events yet — add one to show a popup when people open the app.</p></div>`;
    return;
  }
  const sorted = [...events].sort((a,b)=> new Date(a.startDate) - new Date(b.startDate));
  wrap.innerHTML = sorted.map(ev=>{
    const status = eventStatus(ev);
    const badge = status==='running' ? `<span class="badge badge-green"><i class="fas fa-circle-check"></i> Running — ${daysUntil(ev.endDate)} day${daysUntil(ev.endDate)!==1?'s':''} left</span>`
      : status==='upcoming' ? `<span class="badge badge-amber"><i class="fas fa-clock"></i> Starts in ${daysUntil(ev.startDate)} day${daysUntil(ev.startDate)!==1?'s':''}</span>`
      : `<span class="badge badge-neutral"><i class="fas fa-flag-checkered"></i> Ended</span>`;
    const thumb = ev.bgImage
      ? `<div class="w-full h-24 rounded-lg bg-cover bg-center mb-3" style="background-image:url('${escapeHtml(ev.bgImage)}')"></div>`
      : `<div class="w-full h-24 rounded-lg bg-gradient-to-br from-bajaj-blue to-blue-700 mb-3 flex items-center justify-center"><i class="fas fa-bullhorn text-white text-2xl opacity-50"></i></div>`;
    return `<div class="yng-card-shell p-4">
      ${thumb}
      <div class="flex items-start justify-between gap-2 mb-1.5">
        <div class="font-extrabold text-slate-800 text-base leading-snug">${escapeHtml(ev.title||'Untitled')}</div>
        <button type="button" class="kebab-btn flex-shrink-0" onclick="window._toggleKebab(this,'events','${ev.id}')" aria-label="Event actions"><i class="fas fa-ellipsis-vertical"></i></button>
      </div>
      <div class="mb-2">${badge}</div>
      <div class="text-xs text-slate-500 font-semibold mb-1"><i class="fas fa-calendar-days text-slate-300 mr-1"></i>${new Date(ev.startDate).toLocaleDateString('en-GB',{day:'numeric',month:'short'})} – ${new Date(ev.endDate).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</div>
      ${ev.location ? `<div class="text-xs text-slate-500 mb-1"><i class="fas fa-location-dot text-slate-300 mr-1"></i>${escapeHtml(ev.location)}</div>` : ''}
      ${ev.description ? `<div class="text-xs text-slate-500 mt-2 line-clamp-3">${escapeHtml(ev.description)}</div>` : ''}
    </div>`;
  }).join('');
}

window.openEventFormModal = (id)=>{
  eventEditingId = id || null;
  const ev = id ? events.find(x=>x.id===id) : null;
  document.getElementById('eventFormTitle').innerHTML = `<i class="fas fa-bullhorn text-amber-500 text-lg"></i> ${id?'Edit':'Add'} Event`;
  document.getElementById('evTitle').value = ev?.title || '';
  document.getElementById('evStartDate').value = ev?.startDate || '';
  document.getElementById('evEndDate').value = ev?.endDate || '';
  document.getElementById('evLocation').value = ev?.location || '';
  document.getElementById('evDescription').value = ev?.description || '';
  document.getElementById('evBgImage').value = ev?.bgImage || '';
  updateEventBgPreview(ev?.bgImage || '');
  document.getElementById('eventFormModal').classList.add('open');
};

window.closeEventFormModal = ()=>{
  document.getElementById('eventFormModal').classList.remove('open');
  eventEditingId = null;
};

// Shows/hides the preview thumbnail and keeps the upload-area label in sync
// with whatever is currently set — whether that came from an upload or a
// pasted URL, both end up in the same #evBgImage field.
function updateEventBgPreview(src){
  const wrap = document.getElementById('evBgPreviewWrap');
  const img = document.getElementById('evBgPreview');
  const label = document.getElementById('evBgUploadLabel');
  if(src){
    img.src = src;
    wrap.classList.remove('hidden');
    label.textContent = 'Click to replace the image…';
  } else {
    wrap.classList.add('hidden');
    label.textContent = 'Click to upload an image…';
  }
}

window.handleEventBgUrlInput = ()=>{
  updateEventBgPreview(document.getElementById('evBgImage').value.trim());
};

window.removeEventBgImage = ()=>{
  document.getElementById('evBgImage').value = '';
  updateEventBgPreview('');
};

// Resized client-side and stored as base64 directly in the event doc — same
// approach as the profile photo, so this doesn't depend on Firebase Storage
// being set up. Banners are wider than an avatar, so this caps width/height
// instead of cropping to a square, and compresses harder since a marketing
// banner has more detail than a small round photo.
window.handleEventBgImageSelect = (event)=>{
  const file = event.target.files[0];
  if(!file) return;
  if(!file.type.startsWith('image/')){ toast('Please choose an image file.','err'); return; }
  const reader = new FileReader();
  reader.onload = (e)=>{
    const img = new Image();
    img.onload = ()=>{
      const maxW = 900, maxH = 500;
      let w = img.width, h = img.height;
      const scale = Math.min(maxW/w, maxH/h, 1); // never upscale, only shrink if needed
      w = Math.round(w*scale); h = Math.round(h*scale);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      let quality = 0.72;
      let base64 = canvas.toDataURL('image/jpeg', quality);
      // Firestore documents cap out at 1MB total — back off quality a bit
      // more if a busy/detailed poster still comes out large after resizing.
      while(base64.length > 700000 && quality > 0.35){
        quality -= 0.12;
        base64 = canvas.toDataURL('image/jpeg', quality);
      }
      if(base64.length > 700000){ toast('Image is too large even after compression — try a simpler/smaller image.','err'); return; }
      document.getElementById('evBgImage').value = base64;
      updateEventBgPreview(base64);
    };
    img.onerror = ()=>toast('Could not read that image.','err');
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
  event.target.value = '';
};

window.saveEvent = async ()=>{
  const title = document.getElementById('evTitle').value.trim();
  const startDate = document.getElementById('evStartDate').value;
  const endDate = document.getElementById('evEndDate').value;
  const location = document.getElementById('evLocation').value.trim();
  const description = document.getElementById('evDescription').value.trim();
  const bgImage = document.getElementById('evBgImage').value.trim();
  if(!title){ toast('Event title is required.','err'); return; }
  if(!startDate || !endDate){ toast('Start and end dates are required.','err'); return; }
  if(new Date(endDate) < new Date(startDate)){ toast('End date must be on or after the start date.','err'); return; }
  if(bgImage && !/^https?:\/\/.+/i.test(bgImage) && !/^data:image\//i.test(bgImage)){ toast('Background image must be a valid http(s) URL or an uploaded image.','err'); return; }
  const data = { title, startDate, endDate, location, description, bgImage };
  try{
    if(eventEditingId){
      await updateDoc(doc(db,'events',eventEditingId), data);
      logActivity('Updated', 'events', { model: title });
      toast('Event updated.');
    } else {
      if(events.length >= MAX_EVENTS){
        showLimitExceededModal('Event Limit Reached', `Events are capped at ${MAX_EVENTS}. Delete an old one first, or reach out below to have the limit raised.`);
        return;
      }
      await addDoc(collection(db,'events'), data);
      logActivity('Added', 'events', { model: title });
      toast('Event added.');
    }
    closeEventFormModal();
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

// Auto-popup — shows the soonest-ending currently-running event, once per
// fresh login/page load. Picking "soonest ending" means an urgent offer
// wrapping up today surfaces ahead of one that just started.
function checkAndShowEventPopup(){
  // Shows EVERY currently-running event (soonest-ending first), THEN every
  // upcoming one (soonest-starting first) — running and upcoming events
  // used to be either/or (a running event would silently hide ALL upcoming
  // ones), which meant something like "Exchange Mela starts in 2 days"
  // never showed at all just because an unrelated event was already live.
  const running = [...events.filter(ev => eventStatus(ev)==='running')].sort((a,b)=> new Date(a.endDate) - new Date(b.endDate));
  const upcoming = [...events.filter(ev => eventStatus(ev)==='upcoming')].sort((a,b)=> new Date(a.startDate) - new Date(b.startDate));
  const list = [...running.map(ev=>({ev, isUpcoming:false})), ...upcoming.map(ev=>({ev, isUpcoming:true}))];
  if(!list.length) return;

  const carousel = document.getElementById('eventPopupCarousel');
  const dotsWrap = document.getElementById('eventPopupDots');
  carousel.innerHTML = list.map(({ev, isUpcoming}, i)=>{
    const badgeText = isUpcoming
      ? (daysUntil(ev.startDate)<=0 ? 'Starting today!' : `Starts in ${daysUntil(ev.startDate)} day${daysUntil(ev.startDate)!==1?'s':''}`)
      : (daysUntil(ev.endDate)<=0 ? 'Last day!' : `${daysUntil(ev.endDate)} day${daysUntil(ev.endDate)!==1?'s':''} left`);
    const badgeIcon = isUpcoming ? 'fa-hourglass-half' : 'fa-fire';
    // The full poster shows uncropped (object-contain) — a marketing banner
    // is usually packed with text/offers, so cropping it (as a plain CSS
    // background-cover box did before) was cutting off real content. The
    // letterbox behind it is white rather than near-black: most posters are
    // bright, so dark bars read as an error rather than as empty space. The
    // badge gets a white ring instead of a dark gradient wash, which keeps
    // it legible over any poster without dimming the artwork.
    const imageBlock = ev.bgImage
      ? `<div class="w-full bg-white flex items-center justify-center relative">
           <img src="${escapeHtml(ev.bgImage)}" class="w-full h-auto max-h-[60vh] object-contain" alt="${escapeHtml(ev.title||'Event poster')}">
           <div id="eventPopupBadge_${i}" class="absolute bottom-3 left-3 inline-flex items-center gap-1.5 bg-amber-400 text-slate-900 text-xs font-extrabold px-3 py-1.5 rounded-full shadow-lg ring-2 ring-white/90"><i class="fas ${badgeIcon} text-[10px]"></i>${badgeText}</div>
         </div>`
      : `<div class="w-full h-32 bg-gradient-to-br from-bajaj-blue via-blue-700 to-blue-800 flex items-end p-4 relative overflow-hidden">
           <i class="fas fa-bullhorn absolute -right-3 -top-3 text-8xl text-white/10"></i>
           <div id="eventPopupBadge_${i}" class="inline-flex items-center gap-1.5 bg-amber-400 text-slate-900 text-xs font-extrabold px-3 py-1.5 rounded-full shadow-lg"><i class="fas ${badgeIcon} text-[10px]"></i>${badgeText}</div>
         </div>`;
    return `<div class="w-full flex-shrink-0 overflow-y-auto" style="scroll-snap-align:start; max-height:min(calc(92vh - 50px), 640px);">
      ${imageBlock}
      <div class="p-5">
        <div class="section-title text-[1.8rem] leading-tight text-slate-900 mb-2">${escapeHtml(ev.title||'')}</div>
        ${ev.location ? `<div class="inline-flex items-center gap-1.5 bg-blue-50 text-bajaj-blue text-[11px] font-bold px-2.5 py-1 rounded-full mb-3"><i class="fas fa-location-dot"></i> ${escapeHtml(ev.location)}</div>` : ''}
        ${ev.description ? `<div class="text-sm text-slate-600 leading-relaxed whitespace-pre-line mb-4">${escapeHtml(ev.description)}</div>` : ''}
        <button onclick="closeEventPopup()" class="w-full py-2.5 bg-bajaj-blue text-white text-sm font-bold rounded-lg hover:bg-bajaj-blueDark transition-all">Got it</button>
      </div>
    </div>`;
  }).join('');

  // Dot indicators — only shown when there's more than one card, tapping a
  // dot scrolls straight to that card.
  stopEventPopupCountdowns();
  if(list.length > 1){
    dotsWrap.classList.remove('hidden'); dotsWrap.classList.add('flex');
    dotsWrap.innerHTML = list.map((_,i)=>`<button type="button" data-dot="${i}" class="event-popup-dot ${i===0?'active':''}" onclick="scrollEventPopupTo(${i})"></button>`).join('');
    let currentIdx = 0;
    const goTo = (idx)=>{
      currentIdx = ((idx % list.length) + list.length) % list.length;
      carousel.scrollTo({ left: currentIdx * carousel.clientWidth, behavior: 'smooth' });
    };
    carousel.onscroll = ()=>{
      currentIdx = Math.round(carousel.scrollLeft / carousel.clientWidth);
      dotsWrap.querySelectorAll('.event-popup-dot').forEach((d,i)=>d.classList.toggle('active', i===currentIdx));
    };
    // Auto-advance every 5s, looping back to the first card after the last
    // — pauses for a bit whenever the person manually swipes/taps a dot, so
    // it doesn't fight their own navigation.
    const restartAutoSlide = ()=>{
      clearInterval(eventPopupAutoSlideTimer);
      eventPopupAutoSlideTimer = setInterval(()=>goTo(currentIdx+1), 5000);
    };
    carousel.addEventListener('scroll', restartAutoSlide, {passive:true});
    restartAutoSlide();
  } else {
    dotsWrap.classList.add('hidden'); dotsWrap.classList.remove('flex');
    carousel.onscroll = null;
    clearInterval(eventPopupAutoSlideTimer);
  }

  // Once the date/time is close (within ~26 hours), a live ticking
  // HH:MM:SS countdown replaces the plain "X days left" badge — a lot more
  // urgent-feeling right when it actually matters most.
  list.forEach(({ev, isUpcoming}, i)=>{
    const target = isUpcoming ? new Date(ev.startDate) : endOfDay(ev.endDate);
    if((target - new Date()) >= 26*60*60*1000) return; // not near yet — static day-badge is enough
    const badgeEl = document.getElementById('eventPopupBadge_'+i);
    if(!badgeEl) return;
    const tick = ()=>{
      const diff = target - new Date();
      if(diff <= 0){ badgeEl.innerHTML = `<i class="fas fa-fire text-[10px]"></i>${isUpcoming?'Starting now!':'Ending now!'}`; return; }
      const h = Math.floor(diff/3600000), m = Math.floor((diff%3600000)/60000), s = Math.floor((diff%60000)/1000);
      const label = isUpcoming ? 'Starts in' : 'Ends in';
      badgeEl.innerHTML = `<i class="fas fa-stopwatch text-[10px]"></i>${label} ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    };
    tick();
    eventPopupCountdownTimers.push(setInterval(tick, 1000));
  });

  const overlay = document.getElementById('eventPopupOverlay');
  overlay.classList.remove('hidden');
  overlay.classList.add('flex');
}

function endOfDay(dateStr){ const d = new Date(dateStr); d.setHours(23,59,59,999); return d; }

function stopEventPopupCountdowns(){
  eventPopupCountdownTimers.forEach(t=>clearInterval(t));
  eventPopupCountdownTimers = [];
}

window.scrollEventPopupTo = (idx)=>{
  const carousel = document.getElementById('eventPopupCarousel');
  carousel.scrollTo({ left: idx * carousel.clientWidth, behavior: 'smooth' });
};

window.closeEventPopup = ()=>{
  const overlay = document.getElementById('eventPopupOverlay');
  overlay.classList.add('hidden');
  overlay.classList.remove('flex');
  clearInterval(eventPopupAutoSlideTimer);
  stopEventPopupCountdowns();
};
