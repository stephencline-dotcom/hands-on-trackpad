(()=>{'use strict';
const box=document.getElementById('dragonFireIntervalsSettings'),model=window.DragonFireSettings;
if(!box||!model)throw Error('Dragon fire settings module is missing.');
const inputs=[],rows=[],counts=[1,2,3,4],message=document.createElement('p'),retry=document.createElement('button');let ready=false,busy=false;
message.setAttribute('role','status');retry.type='button';retry.textContent='Retry loading fire timing';retry.hidden=true;
for(let l=0;l<4;l++){
 const group=document.createElement('fieldset'),title=document.createElement('legend');title.textContent=`Level ${l+1}`;group.append(title);inputs[l]=[];rows[l]=[];
 for(let d=0;d<12;d++){
  const label=document.createElement('label'),input=document.createElement('input');label.style.cssText='display:inline-flex;gap:8px;align-items:center;margin:8px 16px 8px 0';label.append(document.createTextNode(`Dragon ${d+1}: `));
  input.type='number';input.min='.3';input.max='30';input.step='.05';input.placeholder='Original';input.style.width='100px';input.id=`dragonFireWaitL${l+1}D${d+1}`;input.setAttribute('aria-label',`Level ${l+1}, Dragon ${d+1}: seconds between fire breaths`);input.disabled=true;
  input.addEventListener('input',()=>document.getElementById('soundEnabledToggle')?.dispatchEvent(new Event('change',{bubbles:true})));label.append(input);group.append(label);inputs[l].push(input);rows[l].push(label);
 }
 box.append(group);const count=document.getElementById(`adminDragonCountL${l+1}`);for(const event of ['input','change'])count?.addEventListener(event,()=>updateRows(l));
}
box.append(message,retry);
function updateRows(l){const raw=Number(document.getElementById(`adminDragonCountL${l+1}`)?.value);const count=Number.isFinite(raw)&&raw>=1?Math.max(1,Math.min(12,Math.round(raw))):counts[l];rows[l].forEach((row,d)=>{row.hidden=d>=count;row.style.display=d>=count?'none':'inline-flex';});}
window.DragonFireTimingSettings=Object.freeze({snapshot(){
 if(!ready)throw Error('Dragon fire timing has not loaded. Use Retry loading in Dragon Dodge settings.');
 const values=inputs.map((row,l)=>row.map((input,d)=>{if(input.value.trim()==='')return null;const value=Number(input.value);if(!Number.isFinite(value)||value<.3||value>30)throw Error(`Level ${l+1}, Dragon ${d+1}: use 0.3 to 30 seconds, or leave blank for original timing.`);return value;}));
 return {dragonFireIntervalsByLevel:model.normalizeDragonFireIntervals(values)};
}});
async function load(){if(busy||ready)return;busy=true;retry.disabled=true;message.textContent='Loading fire timing…';try{
 const r=await fetch('/api/settings',{cache:'no-store',credentials:'same-origin'});if(!r.ok||r.redirected)throw Error('Settings unavailable');const settings=await r.json();if(!settings||typeof settings!=='object'||Array.isArray(settings))throw Error('Invalid settings');
 const values=model.normalizeDragonFireIntervals(settings.dragonFireIntervalsByLevel);
 for(let l=0;l<4;l++){counts[l]=Math.max(1,Math.min(12,Math.round(Number(settings.movingSoundSettings?.dragonLevels?.[l]?.dragonCount)||l+1)));inputs[l].forEach((input,d)=>{input.value=values[l][d]===null?'':String(values[l][d]);input.disabled=false;});updateRows(l);}
 ready=true;retry.hidden=true;message.textContent='Blank uses the original timing. Save Settings to share changes; students then reopen Dragon Dodge.';
}catch{retry.hidden=false;message.textContent='Fire timing could not load. Check the connection, then choose Retry loading. Saved settings have not been changed.';}finally{busy=false;retry.disabled=false;}}
retry.addEventListener('click',load);load();
})();
