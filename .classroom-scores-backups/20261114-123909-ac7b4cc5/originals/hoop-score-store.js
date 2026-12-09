'use strict';
/* A separate app_settings row stores only this game's three best runs.
   Compare-and-swap revisions preserve simultaneous submissions across servers. */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const ROW_ID='hands-on-trackpad-hoop-hopper-scores-v1';
function cleanName(value){return typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,40):'';}
function validRun(value){return typeof value==='string'&&/^[A-Za-z0-9_-]{16,100}$/.test(value);}
function entry(value){if(!value||!validRun(value.runId)||!Number.isInteger(value.score)||value.score<1||value.score>5000000)throw Object.assign(new Error('Invalid score'),{status:400});return {runId:value.runId,score:value.score,name:cleanName(value.name),at:Date.now()};}
function fresh(){return {revision:crypto.randomUUID(),top:[],recent:[]};}
function normalized(raw){if(!raw||typeof raw.revision!=='string'||!Array.isArray(raw.top))throw new Error('Score data is unavailable');return {revision:raw.revision,top:raw.top.slice(0,3).map(v=>({...entry(v),at:Number(v.at)||0})),recent:Array.isArray(raw.recent)?raw.recent.filter(validRun).slice(-128):[]};}
function merge(doc,record){
 const previous=doc.top.find(v=>v.runId===record.runId);
 if(previous&&previous.score>record.score)return doc;
 if(previous&&previous.score===record.score&&previous.name===record.name)return doc;
 const top=doc.top.filter(v=>v.runId!==record.runId);top.push({...record,at:previous?.at||record.at});top.sort((a,b)=>b.score-a.score||a.at-b.at||a.runId.localeCompare(b.runId));
 if(doc.recent.includes(record.runId)&&JSON.stringify(top.slice(0,3))===JSON.stringify(doc.top))return doc;
 return {revision:crypto.randomUUID(),top:top.slice(0,3),recent:[...doc.recent.filter(id=>id!==record.runId),record.runId].slice(-128)};
}
function createHoopScoreStore({supabase=null,dataDir}){
 const file=path.join(dataDir,'hoop-hopper-scores.json');let queue=Promise.resolve();
 const serial=fn=>{const next=queue.then(fn,fn);queue=next.catch(()=>{});return next;};
 async function readRemote(){const {data,error}=await supabase.from('app_settings').select('settings').eq('id',ROW_ID).maybeSingle();if(error)throw error;return data?normalized(data.settings):null;}
 async function remote(record){for(let attempt=0;attempt<16;attempt++){
  let doc=await readRemote();
  if(!doc){const initial=fresh();const {error}=await supabase.from('app_settings').insert({id:ROW_ID,settings:initial,updated_at:new Date().toISOString()});if(error){if(error.code==='23505')continue;throw error;}doc=initial;}
  if(!record)return doc;
  const next=merge(doc,record);if(next===doc)return doc;
  const {data,error}=await supabase.from('app_settings').update({settings:next,updated_at:new Date().toISOString()}).eq('id',ROW_ID).eq('settings->>revision',doc.revision).select('settings');
  if(error)throw error;if(Array.isArray(data)&&data.length)return normalized(data[0].settings);
 }throw new Error('Score storage is busy. Retry shortly.');}
 function readLocal(){if(!fs.existsSync(file))return fresh();return normalized(JSON.parse(fs.readFileSync(file,'utf8')));}
 function writeLocal(doc){fs.mkdirSync(dataDir,{recursive:true});const temporary=path.join(dataDir,'hoop-hopper-scores-'+crypto.randomUUID()+'.tmp');try{fs.writeFileSync(temporary,JSON.stringify(doc));fs.renameSync(temporary,file);}finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}}
 return {read(){return serial(async()=>supabase?remote(null):readLocal());},submit(value){const record=entry(value);return serial(async()=>{if(supabase)return remote(record);const old=readLocal(),next=merge(old,record);if(next!==old)writeLocal(next);return next;});}};
}
module.exports={createHoopScoreStore,cleanName,ROW_ID};
