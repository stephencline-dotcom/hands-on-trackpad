'use strict';
// Live classroom presence, individual locks, and anti-spam warning strikes. Nothing is written to student records.
function createStudentScreenStore({now=Date.now,getTeacherSession=()=>null,onlineMs=45000,purgeMs=120000,maxEntries=500}={}){
 const entries=new Map(),epoch=require('crypto').randomUUID();let revision=0;
 const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(value)?value:null;
 const clean=value=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,40);
 function activeOwner(owner){const s=getTeacherSession(owner),t=now();return !!(s&&Number.isFinite(s.expiresAt)&&s.expiresAt>t&&Number.isFinite(s.freezeLeaseAt)&&s.freezeLeaseAt>=t);}
 function prune(){const t=now();for(const[key,e]of entries){if(t-e.lastSeen>purgeMs){entries.delete(key);revision++;continue;}if(e.owner&&((e.owner!=='antispam'&&!activeOwner(e.owner))||t-e.lastSeen>onlineMs)){e.owner=null;e.lockReason='';revision++;}}}
 function present(body){prune();const deviceId=id(body?.deviceId),name=clean(body?.name);if(!deviceId||!name)throw Object.assign(Error('A valid device and student name are required.'),{status:400});let e=entries.get(deviceId);if(!e&&entries.size>=maxEntries)throw Object.assign(Error('Classroom presence is full.'),{status:429});if(!e){e={deviceId,name,lastSeen:now(),owner:null,warnings:0,lockReason:''};entries.set(deviceId,e);revision++;}if(e.name!==name){e.name=name;revision++;}e.lastSeen=now();return {deviceId};}
 function recordWarning(body){
  prune();
  const deviceId=id(body?.deviceId);
  if(!deviceId)throw Object.assign(Error('A valid device is required.'),{status:400});
  let e=entries.get(deviceId);
  const name=clean(body?.name)||'Student';
  if(!e){
   if(entries.size>=maxEntries)throw Object.assign(Error('Classroom presence is full.'),{status:429});
   e={deviceId,name,lastSeen:now(),owner:null,warnings:0,lockReason:''};
   entries.set(deviceId,e);
  }
  e.lastSeen=now();
  const maxWarnings=Number.isInteger(body?.maxWarnings)&&body.maxWarnings>=1&&body.maxWarnings<=20?body.maxWarnings:3;
  const autoLock=body?.autoLock!==false;
  e.warnings=(e.warnings||0)+1;
  if(autoLock&&e.warnings>=maxWarnings){
   e.owner='antispam';
   e.lockReason='antispam';
  }
  revision++;
  return state(deviceId);
 }
 function state(deviceId){prune();const e=entries.get(id(deviceId));return {studentScreenLocked:!!e?.owner,studentLockReason:e?.lockReason||'',studentWarnings:e?.warnings||0,studentScreenRevision:revision};}
 function list(){prune();const t=now();return [...entries.values()].filter(e=>t-e.lastSeen<=onlineMs||e.lockReason==='antispam').map(e=>({deviceId:e.deviceId,name:e.name,locked:!!e.owner,lockReason:e.lockReason||'',warnings:e.warnings||0,lastSeen:e.lastSeen})).sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true})||a.deviceId.localeCompare(b.deviceId));}
 function set(deviceId,locked,owner){prune();const e=entries.get(id(deviceId));if(!e||(now()-e.lastSeen>onlineMs&&e.lockReason!=='antispam'))throw Object.assign(Error('This student is no longer online.'),{status:404});if(typeof locked!=='boolean')throw Object.assign(Error('Choose lock or unlock.'),{status:400});if(!activeOwner(owner))throw Object.assign(Error('Teacher session is not active.'),{status:401});const next=locked?owner:null;if(e.owner!==next||(!locked&&e.warnings>0)){e.owner=next;e.lockReason=locked?'teacher':'';if(!locked)e.warnings=0;revision++;}return list();}
 function releaseOwner(owner){for(const e of entries.values())if(e.owner===owner){e.owner=null;e.lockReason='';revision++;}}
 function releaseAll(){for(const e of entries.values())if(e.owner||e.warnings>0){e.owner=null;e.lockReason='';e.warnings=0;revision++;}return list();}
 return Object.freeze({present,recordWarning,state,list,set,releaseOwner,releaseAll,prune,snapshot(){const studentScreens=list();return {studentScreens,studentScreensRevision:revision,studentScreensEpoch:epoch};}});
}
module.exports={createStudentScreenStore};