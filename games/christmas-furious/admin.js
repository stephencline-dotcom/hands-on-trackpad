(()=>{'use strict';
const defaults={"christmasFuriousGameActive":true,"christmasFuriousVoiceInstructions":false,"christmasFuriousGentlePace":true,"christmasFuriousAllowKeyboard":false,"christmasFuriousClickToFly":false,"christmasFuriousStartingLevel":1},keys=Object.keys(defaults),inputs=keys.map(k=>document.getElementById(k)),panel=document.getElementById('christmasFuriousSettings');
if(!panel||inputs.some(input=>!input))throw Error('Christmas Furious setting is missing.');
let ready=false,busy=false;
const message=document.createElement('p');message.setAttribute('role','status');message.setAttribute('aria-live','polite');message.hidden=true;
const retry=document.createElement('button');retry.type='button';retry.textContent='Retry loading Christmas Furious settings';retry.hidden=true;
panel.append(message,retry);
for(const input of inputs){input.disabled=true;input.addEventListener('change',()=>{panel.setAttribute('data-dirty','true');document.getElementById('soundEnabledToggle')?.dispatchEvent(new Event('change',{bubbles:true}));});}
window.ChristmasFuriousSettings=Object.freeze({snapshot(){if(!ready)throw Error('Christmas Furious settings have not loaded. Use Retry loading in its settings panel before saving.');return Object.fromEntries(keys.map((k,i)=>[k,typeof defaults[k]==='boolean'?inputs[i].checked:Number(inputs[i].value)]));}});
async function load(){
 if(busy||ready)return;busy=true;retry.disabled=true;message.hidden=false;message.textContent='Loading Christmas Furious settings…';
 try{
  const response=await fetch('/api/settings',{cache:'no-store',credentials:'same-origin'});if(!response.ok)throw Error('Settings unavailable');
  const settings=await response.json();if(!settings||typeof settings!=='object'||Array.isArray(settings))throw Error('Invalid settings');
  // New activities may be absent from an older saved settings document.
  // Only absent fields use defaults; explicit false stays false.
  const values=keys.map(key=>{
   if(!Object.prototype.hasOwnProperty.call(settings,key))return defaults[key];
   const value=settings[key];
   if(typeof defaults[key]==='boolean'){if(typeof value!=='boolean')throw Error('Invalid setting: '+key);}
   else if(!Number.isInteger(value)||value<1||value>6)throw Error('Invalid starting level');
   return value;
  });
  inputs.forEach((input,i)=>{if(typeof defaults[keys[i]]==='boolean')input.checked=values[i];else input.value=String(values[i]);input.disabled=false;});
  ready=true;message.hidden=true;retry.hidden=true;
 }catch{
  message.textContent='Christmas Furious settings could not load. Check your connection, then choose Retry loading. Your saved settings have not been changed.';retry.hidden=false;
 }finally{busy=false;retry.disabled=false;}
}
retry.addEventListener('click',load);load();
})();
