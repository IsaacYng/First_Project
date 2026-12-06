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

// When an Exchange unit is deleted, its Blue Book file in Document Vault
// has nothing pointing at it anymore — so it follows the unit into Trash
// (same 7-day window) instead of quietly occupying storage forever.
// Failures here are logged but never block the unit's own deletion.
async function trashLinkedBlueBook(docId){
  try{
    const d = documents.find(x=>x.id===docId);
    if(!d) return;
    await moveToTrash('documents', docId, d);
    await deleteDoc(doc(db,'documents',docId));
  }catch(e){
    console.error('Blue Book cleanup failed for doc', docId, e);
  }
}

function blockIfReconditionOnly(){
  if(currentUserRole === 'recondition'){
    toast('Recondition ID can view this, but only Recondition Stock and Exchange Stock can be edited.','err');
    return true;
  }
  return false;
}

window._deleteEntry=async(col,id)=>{
  if(currentUserRole === 'recondition'){
    const RECONDITION_ALLOWED_COLLECTIONS = ['recondition_stock','exchange_stock','exchange_stock_showroom'];
    // Blue Book files belong to the Recondition Stock units they're
    // attached to, so a Recondition ID manages those too — but only Blue
    // Books, never the rest of the Document Vault.
    const isOwnBlueBook = col === 'documents' && documents.find(d=>d.id===id)?.category === 'Blue Book';
    if(!RECONDITION_ALLOWED_COLLECTIONS.includes(col) && !isOwnBlueBook){
      toast('Recondition ID can only change Recondition Stock, Exchange Stock, and Blue Book files — everything else is view-only.','err');
      return;
    }
  }
  if(col==='documents' && currentUserRole !== 'owner' && currentUserRole !== 'recondition'){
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
    } else if(col==='exchange_stock'){
      const target = exchangeData.find(x=>x.id===id);
      const deletedSn = target ? Number(target.sn)||0 : 0;

      if(target) await moveToTrash('exchange_stock', id, target);
      await deleteDoc(doc(db,col,id));
      if(target) logActivity('Deleted', 'exchange_stock', target);
      // The unit's Blue Book file goes to Trash with it, rather than
      // sitting in Document Vault forever with nothing pointing at it.
      // Same 7-day recovery window, so restoring the unit and re-linking
      // the file is still possible.
      if(target?.blueBookDocId) await trashLinkedBlueBook(target.blueBookDocId);

      if(deletedSn){
        const toShift = exchangeData.filter(x=>x.id!==id && Number(x.sn)>deletedSn);
        if(toShift.length){
          const batch = writeBatch(db);
          toShift.forEach(x=>batch.update(doc(db,'exchange_stock',x.id),{sn:Number(x.sn)-1}));
          await batch.commit();
        }
      }
      toast('Exchange unit moved to Trash — S.N renumbered automatically.');
    } else if(col==='exchange_stock_showroom'){
      // Showroom Exchange needs its own branch, exactly like Mela
      // Exchange above — falling through to the generic `else` meant its
      // records were deleted with no Trash copy (unrecoverable) and no
      // S.N renumbering, unlike every other collection in the app.
      const target = exchangeSrData.find(x=>x.id===id);
      const deletedSn = target ? Number(target.sn)||0 : 0;

      if(target) await moveToTrash('exchange_stock_showroom', id, target);
      await deleteDoc(doc(db,col,id));
      if(target) logActivity('Deleted', 'exchange_stock_showroom', target);
      if(target?.blueBookDocId) await trashLinkedBlueBook(target.blueBookDocId);

      if(deletedSn){
        const toShift = exchangeSrData.filter(x=>x.id!==id && Number(x.sn)>deletedSn);
        if(toShift.length){
          const batch = writeBatch(db);
          toShift.forEach(x=>batch.update(doc(db,'exchange_stock_showroom',x.id),{sn:Number(x.sn)-1}));
          await batch.commit();
        }
      }
      toast('Showroom exchange unit moved to Trash — S.N renumbered automatically.');
    } else {
      const srcArr = col==='finance_schemes' ? financeSchemes : (col==='accessories' ? accessories : (col==='events' ? events : (col==='documents' ? documents : (col==='payment_ledger' ? paymentLedgerData : []))));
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
