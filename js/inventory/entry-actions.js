/* ==========================================================================
   js/inventory/entry-actions.js
   Serial-number save + central _deleteEntry flow
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

window._saveSn=async(col,id,val)=>{
  const check = Validate.positiveNumber(val, { label:'S.N' });
  if(!check.ok){ toast(check.error,'err'); return; }
  const num = check.value;
  try{
    // Transactional write: re-reads the doc inside the transaction and
    // Firestore automatically retries if another admin's write lands in
    // between the read and the commit, instead of silently clobbering it.
    await runTransaction(db, async (tx) => {
      const ref = doc(db, col, id);
      const snap = await tx.get(ref);
      if(!snap.exists()) throw new Error('This record no longer exists — it may have been deleted by another user.');
      tx.update(ref, { sn: num });
    });
    toast('S.N updated to '+num);
  }catch(e){ toast('Failed: '+friendlyError(e),'err'); }
};

window._deleteEntry=async(col,id)=>{
  if(col==='documents' && currentUserRole !== 'owner'){
    // A Normal ID can only delete a document they uploaded themselves —
    // anyone else's upload still needs a Master ID.
    const d = documents.find(x=>x.id===id);
    const uploader = d?.uploadedBy;
    const isMine = uploader && (uploader===currentUserEmail || uploader===currentUserName);
    if(!isMine){
      toast('Only a Master ID (or whoever uploaded this) can delete it.','err');
      return;
    }
  }
  // Every delete — single row or bulk — waits out a short countdown before
  // the button unlocks. A stray/fast tap can never delete something by
  // accident. Deletes are also soft: the record moves to Trash first (7-day
  // recovery window) before being removed from its live collection.
  const ok = await showDangerousConfirm({
    title: 'Delete this entry?',
    message: col==='bikes' ? "This will remove the model from your price list (recoverable from Trash for 7 days). Remaining S.N numbers will shift up to close the gap." : (col==='finance_schemes' ? "This will remove the finance scheme (recoverable from Trash for 7 days)." : (col==='accessories' ? "This will remove the accessory from the price list (recoverable from Trash for 7 days)." : (col==='events' ? "This will remove the event — it'll stop showing as a popup (recoverable from Trash for 7 days)." : (col==='documents' ? "This will remove the document (recoverable from Trash for 7 days)." : (col==='hh_inventory' ? "This will remove the unit from HH Inventory (recoverable from Trash for 7 days). Remaining S.N numbers will shift up to close the gap." : (col==='exchange_stock' ? "This will remove the unit from Exchange Stock (recoverable from Trash for 7 days). Remaining S.N numbers will shift up to close the gap." : "This will remove the unit from inventory (recoverable from Trash for 7 days). Remaining S.N numbers will shift up to close the gap.")))))),
    okText: 'Delete',
    countdownSec: 3
  });
  if(!ok) return;
  try{
    if(col==='inventory'){
      // Grab the S.N of the unit being removed BEFORE deleting, so we know
      // which remaining units need to shift down by one.
      const target = invData.find(x=>x.id===id);
      const deletedSn = target ? Number(target.sn)||0 : 0;

      if(target) await moveToTrash('inventory', id, target);
      await deleteDoc(doc(db,col,id));
      if(target) logActivity('Deleted', 'inventory', target);

      if(deletedSn){
        const toShift = invData.filter(x=>x.id!==id && Number(x.sn)>deletedSn);
        if(toShift.length){
          const batch = writeBatch(db);
          toShift.forEach(x=>batch.update(doc(db,'inventory',x.id),{sn:Number(x.sn)-1}));
          await batch.commit();
        }
      }
      toast('Unit moved to Trash — S.N renumbered automatically.');
    } else if(col==='bikes'){
      // Same gap-closing behaviour as inventory: shift remaining S.N's down
      // by one so numbering always stays contiguous after a delete.
      const target = allMasterBikes.find(x=>x.id===id);
      const deletedSn = target ? Number(target.sn)||0 : 0;

      if(target) await moveToTrash('bikes', id, target);
      await deleteDoc(doc(db,col,id));
      if(target) logActivity('Deleted', 'bikes', target);

      if(deletedSn){
        const toShift = allMasterBikes.filter(x=>x.id!==id && Number(x.sn)>deletedSn);
        if(toShift.length){
          const batch = writeBatch(db);
          toShift.forEach(x=>batch.update(doc(db,'bikes',x.id),{sn:Number(x.sn)-1}));
          await batch.commit();
        }
      }
      toast('Model moved to Trash — S.N renumbered automatically.');
    } else if(col==='hh_inventory'){
      const target = hhInvData.find(x=>x.id===id);
      const deletedSn = target ? Number(target.sn)||0 : 0;

      if(target) await moveToTrash('hh_inventory', id, target);
      await deleteDoc(doc(db,col,id));
      if(target) logActivity('Deleted', 'hh_inventory', target);

      if(deletedSn){
        const toShift = hhInvData.filter(x=>x.id!==id && Number(x.sn)>deletedSn);
        if(toShift.length){
          const batch = writeBatch(db);
          toShift.forEach(x=>batch.update(doc(db,'hh_inventory',x.id),{sn:Number(x.sn)-1}));
          await batch.commit();
        }
      }
      toast('HH unit moved to Trash — S.N renumbered automatically.');
    } else {
      const srcArr = col==='finance_schemes' ? financeSchemes : (col==='accessories' ? accessories : (col==='events' ? events : (col==='documents' ? documents : [])));
      const target = srcArr.find(x=>x.id===id);
      if(target) await moveToTrash(col, id, target);
      await deleteDoc(doc(db,col,id));
      if(target) logActivity('Deleted', col, target);
      // Deleting an accessory shouldn't leave it lingering as "selected" on
      // whatever categories had it checked — clean those up too, not just
      // filter it out visually.
      if(col==='accessories' && target){
        const affected = financeCategories.filter(c=>(c.accessoryNames||[]).includes(target.name));
        for(const c of affected){
          const updated = (c.accessoryNames||[]).filter(n=>n!==target.name);
          try{ await updateDoc(doc(db,'finance_categories',c.id),{accessoryNames:updated}); }
          catch(e){ console.error('Failed to clean up deleted accessory from category', c.name, e); }
        }
      }
      toast(col==='finance_schemes' ? 'Finance scheme moved to Trash.' : (col==='events' ? 'Event moved to Trash.' : (col==='documents' ? 'Document moved to Trash.' : 'Entry moved to Trash.')));
    }
  }catch(e){toast('Delete failed: '+friendlyError(e),'err');}
};
