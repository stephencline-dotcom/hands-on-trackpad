'use strict';
// Live classroom presence and individual locks. Nothing is written to student records.
function createStudentScreenStore({now=Date.now,getTeacherSession=()=>null,onlineMs=45000,purgeMs=120000,maxEntries=500}={}){
 const entries=new Map(),epoch=require('crypto').randomUUID();let revision=0;
 const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{20,100}$/.test(value)?value:null;
 const clean=value=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,40);
 function activeOwner(owner){const s=getTeacherSession(owner),t=now();return !!(s&&Number.isFinite(s.expiresAt)&&s.expiresAt>t&&Number.isFinite(s.freezeLeaseAt)&&s.freezeLeaseAt>=t);}
 function prune(){const t=now();for(const[key,e]of entries){if(t-e.lastSeen>purgeMs){entries.delete(key);revision++;continue;}if(e.owner&&(!activeOwner(e.owner)||t-e.lastSeen>onlineMs)){e.owner=null;revision++;}}}
 function present(body){prune();const deviceId=id(body?.deviceId),name=clean(body?.name);if(!deviceId||!name)throw Object.assign(Error('A valid device and student name are required.'),{status:400});let e=entries.get(deviceId);if(!e&&entries.size>=maxEntries)throw Object.assign(Error('Classroom presence is full.'),{status:429});if(!e){e={deviceId,name,lastSeen:now(),owner:null};entries.set(deviceId,e);revision++;}if(e.name!==name){e.name=name;revision++;}e.lastSeen=now();return {deviceId};}
 function state(deviceId){prune();const e=entries.get(id(deviceId));return {studentScreenLocked:!!e?.owner,studentScreenRevision:revision};}
 function list(){prune();const t=now();return [...entries.values()].filter(e=>t-e.lastSeen<=onlineMs).map(e=>({deviceId:e.deviceId,name:e.name,locked:!!e.owner,lastSeen:e.lastSeen})).sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base',numeric:true})||a.deviceId.localeCompare(b.deviceId));}
 function set(deviceId,locked,owner){prune();const e=entries.get(id(deviceId));if(!e||now()-e.lastSeen>onlineMs)throw Object.assign(Error('This student is no longer online.'),{status:404});if(typeof locked!=='boolean')throw Object.assign(Error('Choose lock or unlock.'),{status:400});if(!activeOwner(owner))throw Object.assign(Error('Teacher session is not active.'),{status:401});const next=locked?owner:null;if(e.owner!==next){e.owner=next;revision++;}return list();}
 function releaseOwner(owner){for(const e of entries.values())if(e.owner===owner){e.owner=null;revision++;}}
 function releaseAll(){for(const e of entries.values())if(e.owner){e.owner=null;revision++;}return list();}
 return Object.freeze({present,state,list,set,releaseOwner,releaseAll,prune,snapshot(){const studentScreens=list();return {studentScreens,studentScreensRevision:revision,studentScreensEpoch:epoch};}});
}
module.exports={createStudentScreenStore};
