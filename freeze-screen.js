/* Shared manual Freeze + server-owned countdown. Timer state is never permanent. */
(()=>{'use strict';
const SETTINGS='/api/settings',STATE='/api/classroom-state',TIMER='/api/freeze-timer';
const TEACHER='handsOnTrackpadTeacherSession',FEATURE='freezeScreenFeatureEnabled',ARMED='freezeScreenArmed',DURATION='handsOnTrackpadFreezeTimerSeconds';
const scriptURL=document.currentScript?.src||new URL('/freeze-screen.js',location.href).href,homeURL=new URL('index.html',scriptURL).href;
const parse=(v,f=false)=>v===undefined||v===null?f:v===true||v==='true';
let teacher=false,locked=false,armedAt=0,shared={freezeScreenFeatureEnabled:false,freezeScreenArmed:false,freezeScreenImmediate:false,freezeTimerEndsAt:null};
let epoch=null,revision=-1,issued=0,applied=0,remainingAt=0,timerSupported=false,inFlight=false,busy=false,stopped=false,pollHandle=null,drawHandle=null,heartbeatHandle=null,ui=null,errorText='';
function teacherSession(){return sessionStorage.getItem(TEACHER)==='true';}
function element(tag,id,text){const e=document.createElement(tag);if(id)e.id=id;if(text!==undefined)e.textContent=text;return e;}
function overlay(){if(!document.getElementById('freezeKinderVisualStyle')){const s=element('style','freezeKinderVisualStyle');s.textContent='.freeze-kinder-message{width:min(900px,95vw);padding:20px;box-sizing:border-box}.freeze-kinder-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.freeze-kinder-panel{background:#fff9e8;border:5px solid #ffd54a;border-radius:22px;padding:14px 10px;display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0}.freeze-kinder-panel svg{display:block;width:min(100%,250px);max-height:34vh;overflow:hidden}.freeze-kinder-panel strong{color:#17324d;font-size:clamp(1rem,2.3vw,1.6rem);font-weight:900;text-align:center}.freeze-kinder-message p{margin:18px 0 0;color:white;font-size:clamp(1rem,2vw,1.45rem)}.freeze-head-rise{animation:freezeHeadRise 4.8s ease-in-out infinite}.freeze-headphones-lower{animation:freezeHeadphonesLower 4.8s ease-in-out infinite}@keyframes freezeHeadRise{0%,15%{transform:translateY(34px)}38%,85%{transform:translateY(0)}100%{transform:translateY(34px)}}@keyframes freezeHeadphonesLower{0%,15%{transform:translateY(-30px)}38%,85%{transform:translateY(0)}100%{transform:translateY(-30px)}}@media(prefers-reduced-motion:reduce){.freeze-head-rise,.freeze-headphones-lower{animation:none!important}}@media(max-width:520px){.freeze-kinder-message{padding:10px}.freeze-kinder-grid{gap:8px}.freeze-kinder-panel{padding:8px 4px;border-width:3px}.freeze-kinder-panel svg{max-height:26vh}}';document.head.append(s);}let e=document.getElementById('studentFreezeOverlay');if(e)return e;e=element('div','studentFreezeOverlay');e.className='student-freeze-overlay';e.hidden=true;e.setAttribute('role','alert');e.innerHTML='<div class="student-freeze-message freeze-kinder-message"><div class="freeze-kinder-grid"><div class="freeze-kinder-panel"><svg viewBox="0 0 240 180" role="img" aria-label="Child lifts head from computer and looks toward teacher"><rect x="3" y="3" width="234" height="174" rx="20" fill="#dff4ff"/><rect x="13" y="144" width="214" height="13" rx="5" fill="#b17d51"/><path d="M54 176 Q52 125 120 124 Q188 125 186 176" fill="#f1a13e"/><g class="freeze-head-rise"><rect x="109" y="91" width="23" height="31" rx="9" fill="#eab18b"/><ellipse cx="120" cy="70" rx="43" ry="48" fill="#f5c39e"/><path d="M77 62 Q65 15 117 18 Q166 14 164 62 Q145 36 120 39 Q91 39 77 62" fill="#75452f"/><ellipse cx="105" cy="72" rx="9" ry="11" fill="#fff"/><ellipse cx="136" cy="72" rx="9" ry="11" fill="#fff"/><circle cx="108" cy="72" r="4" fill="#263b51"/><circle cx="139" cy="72" r="4" fill="#263b51"/><path d="M107 94 Q121 105 136 93" stroke="#a75f53" stroke-width="4" fill="none" stroke-linecap="round"/></g><rect x="53" y="110" width="134" height="57" rx="9" fill="#477db1" stroke="#24567e" stroke-width="5"/><rect x="65" y="120" width="110" height="32" rx="4" fill="#a5d8ed"/><path d="M96 176 H145" stroke="#315777" stroke-width="8" stroke-linecap="round"/></svg><strong>EYES UP FRONT</strong></div><div class="freeze-kinder-panel"><svg viewBox="0 0 240 180" role="img" aria-label="Child lowers headphones from ears to rest around neck"><rect x="3" y="3" width="234" height="174" rx="20" fill="#e5f6e2"/><path d="M50 176 Q50 126 120 125 Q190 126 190 176" fill="#54a8d2"/><rect x="108" y="104" width="24" height="31" rx="9" fill="#eab18b"/><g class="freeze-headphones-lower"><path d="M81 139 V130 Q81 105 120 105 Q159 105 159 130 V139" fill="none" stroke="#315db4" stroke-width="13" stroke-linecap="round"/></g><ellipse cx="120" cy="72" rx="43" ry="49" fill="#f4c29c"/><path d="M77 65 Q65 18 120 19 Q170 20 163 65 Q145 42 121 41 Q96 42 77 65" fill="#68452e"/><ellipse cx="104" cy="76" rx="8" ry="10" fill="#fff"/><ellipse cx="137" cy="76" rx="8" ry="10" fill="#fff"/><circle cx="106" cy="76" r="4" fill="#293c50"/><circle cx="139" cy="76" r="4" fill="#293c50"/><path d="M108 99 Q121 109 135 99" stroke="#a85e52" stroke-width="4" fill="none" stroke-linecap="round"/><g class="freeze-headphones-lower"><rect x="71" y="130" width="23" height="30" rx="9" fill="#ffbf39" stroke="#315db4" stroke-width="5"/><rect x="146" y="130" width="23" height="30" rx="9" fill="#ffbf39" stroke="#315db4" stroke-width="5"/></g></svg><strong>HEADPHONES DOWN</strong></div></div><p>Hands off your trackpad.</p></div>';document.body.append(e);return e;}
function lock(){if(teacher||locked)return;locked=true;overlay().hidden=false;document.body.classList.add('student-screen-frozen');}
function unlock(){locked=false;const e=document.getElementById('studentFreezeOverlay');if(e)e.hidden=true;if(document.body.classList.contains('student-screen-frozen'))document.body.classList.remove('student-screen-frozen');}
function applyShared(data,id){
 if(stopped||id<applied)return;
 const nextEpoch=data.freezeStateEpoch||'legacy',nextRevision=Number(data.freezeStateRevision)||0;
 if(epoch===nextEpoch&&nextRevision<revision)return;
 applied=id;epoch=nextEpoch;revision=nextRevision;
 const wasArmed=shared.freezeScreenArmed;
 shared={freezeScreenFeatureEnabled:parse(data.freezeScreenFeatureEnabled),freezeScreenArmed:parse(data.freezeScreenArmed),freezeScreenImmediate:parse(data.freezeScreenImmediate),freezeTimerEndsAt:Number.isFinite(data.freezeTimerEndsAt)?data.freezeTimerEndsAt:null};
 timerSupported=Object.prototype.hasOwnProperty.call(data,'freezeTimerEndsAt');
 remainingAt=shared.freezeTimerEndsAt===null?0:performance.now()+Math.max(0,shared.freezeTimerEndsAt-(Number(data.serverNow)||Date.now()));
 localStorage.setItem(FEATURE,String(shared.freezeScreenFeatureEnabled));
 if(teacher){sessionStorage.setItem(ARMED,String(shared.freezeScreenArmed));unlock();}
 else if(!shared.freezeScreenFeatureEnabled||!shared.freezeScreenArmed)unlock();
 else if(shared.freezeScreenImmediate)lock();
 else if(!wasArmed)armedAt=performance.now();
 render();
}
function blockInput(e){
 if(teacher)return;
 if(!locked&&shared.freezeScreenFeatureEnabled&&shared.freezeScreenArmed&&e.pointerType!=='touch'&&performance.now()-armedAt>=650&&(e.type==='pointermove'||e.type==='pointerdown'))lock();
 if(locked){e.preventDefault();e.stopImmediatePropagation();}
}
let freezePageId = window.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
try { freezePageId=sessionStorage.getItem('trackpadFreezePageId')||freezePageId;sessionStorage.setItem('trackpadFreezePageId',freezePageId); } catch {}
let freezePages=null, freezePagesAt=0;
function receiptHeaders(url) {
 if(url!==STATE || teacher || teacherSession())return {};
 return {'X-Freeze-Page':freezePageId,'X-Freeze-Applied':epoch+'/'+revision+'/'+(locked && document.body.classList.contains('student-screen-frozen') && document.getElementById('studentFreezeOverlay')?.hidden===false?'locked':'open')};
}
async function read(url){const id=++issued,controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),7000);try{const response=await fetch(url,{cache:'no-store',headers:receiptHeaders(url),signal:controller.signal});if(!response.ok||response.redirected)throw Error('Could not read Freeze controls.');const data=await response.json();if(typeof data?.freezeScreenFeatureEnabled!=='boolean'||typeof data?.freezeScreenArmed!=='boolean')throw Error('Unconfirmed classroom state.');applyShared(data,id);return data;}finally{window.clearTimeout(timeout);}}
async function poll(){if(stopped||inFlight||busy||document.hidden)return;inFlight=true;try{await read(STATE);}catch{/* Keep the last confirmed classroom state while offline. */}finally{inFlight=false;}}
async function change(url,body){
 if(busy||stopped||!teacher)return false;
 busy=true;errorText='';render();const id=++issued;
 try{const response=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Error(data.error||'Freeze command failed. Try again.');applyShared(data,id);return true;}
 catch(error){errorText=error.message||'Could not update Freeze. Try again.';return false;}
 finally{busy=false;render();}
}
function timeText(){const seconds=Math.max(0,Math.ceil((remainingAt-performance.now())/1000));return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}
function render(){
 if(!ui)return;
 const enabled=shared.freezeScreenFeatureEnabled&&authHealthy,armed=shared.freezeScreenArmed,running=shared.freezeTimerEndsAt!==null;
 ui.freeze.disabled=busy||!enabled;ui.freeze.classList.toggle('is-armed',armed);ui.freeze.classList.toggle('is-off',!armed);ui.freeze.setAttribute('aria-pressed',String(armed));ui.freeze.setAttribute('aria-label',armed?'Release class':'Arm Freeze Screen');ui.freeze.title=armed?'Release class':'Arm Freeze Screen';
 ui.clock.classList.toggle('has-countdown',running);ui.readout.hidden=!running;ui.readout.textContent=running?timeText():'';ui.clock.title=running?'Freeze in '+timeText()+' — timer controls':'Freeze timer';ui.clock.setAttribute('aria-label',ui.clock.title);
 ui.display.textContent=running?timeText():shared.freezeScreenImmediate?'Class frozen':armed?'Freeze armed':'Ready';
 ui.start.disabled=busy||!enabled||!timerSupported;ui.cancel.disabled=busy||!authHealthy||!running;ui.release.disabled=busy||!authHealthy||(!armed&&!running);ui.logout.disabled=busy||!authHealthy;ui.minutes.disabled=ui.seconds.disabled=busy;
 const receipts=document.getElementById('teacherFreezeReceipts');
 if(receipts)receipts.textContent=!freezePages?'Waiting for student check-ins…':
   Date.now()-freezePagesAt>12000?'Teacher connection delayed. Student counts are stale.':
   freezePages.recent+' student tabs checking in · '+freezePages.frozen+' confirmed frozen · '+freezePages.silent+' silent (seen in last 15 min)';
 const retry=document.getElementById('teacherFreezeNow');if(retry)retry.disabled=busy||!enabled;
 ui.status.classList.toggle('is-error',!!errorText);
 ui.status.textContent=errorText||(!timerSupported?'Restart the Node server, then refresh to use the timer.':!enabled?'Enable Freeze Screen in Teacher Settings first.':shared.freezeScreenImmediate?'Time is up. Check student confirmations below.':running?'The class will freeze automatically when this reaches zero.':armed?'Freeze is armed. Use Release class when you are ready.':'Set working time, then start. Starting a timer releases the class until time is up.');
}
function buildTeacherControls(){
 const freeze=element('button','teacherFreezeButton');freeze.type='button';freeze.className='teacher-freeze-button';freeze.addEventListener('click',()=>change(SETTINGS,{freezeScreenArmed:!shared.freezeScreenArmed}));document.body.append(freeze);
 const clock=element('button','teacherFreezeTimerButton');clock.type='button';clock.className='teacher-freeze-timer-button';clock.setAttribute('aria-expanded','false');clock.setAttribute('aria-controls','teacherFreezeTimerPanel');
 const symbol=element('span',null,'◷');symbol.setAttribute('aria-hidden','true');const readout=element('span','teacherFreezeTimerReadout');readout.hidden=true;clock.append(symbol,readout);document.body.append(clock);
 const panel=element('section','teacherFreezeTimerPanel');panel.className='teacher-freeze-timer-panel';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-labelledby','teacherFreezeTimerHeading');
 const heading=element('div');heading.className='freeze-timer-heading';const title=element('h2','teacherFreezeTimerHeading','Freeze timer'),close=element('button',null,'×');close.type='button';close.setAttribute('aria-label','Close timer controls');heading.append(title,close);panel.append(heading);
 const display=element('output','teacherFreezeTimerCountdown','Ready');display.className='freeze-timer-countdown';display.setAttribute('aria-live','off');panel.append(display);
 let saved=Number(sessionStorage.getItem(DURATION));if(!Number.isInteger(saved)||saved<1||saved>86400)saved=300;
 const fields=element('div');fields.className='freeze-timer-fields';const minLabel=element('label',null,'Minutes'),secLabel=element('label',null,'Seconds');
 const minutes=element('input','teacherFreezeTimerMinutes'),seconds=element('input','teacherFreezeTimerSeconds');
 for(const input of [minutes,seconds]){input.type='number';input.min='0';input.step='1';input.required=true;input.inputMode='numeric';}minutes.max='1440';seconds.max='59';minutes.value=String(Math.floor(saved/60));seconds.value=String(saved%60);minLabel.append(minutes);secLabel.append(seconds);fields.append(minLabel,secLabel);panel.append(fields);
 const actions=element('div');actions.className='freeze-timer-actions';const start=element('button','teacherFreezeTimerStart','Start timer'),cancel=element('button','teacherFreezeTimerCancel','Cancel timer'),release=element('button','teacherFreezeTimerRelease','Release class'),logout=element('button','teacherFreezeTimerLogout','Log out');
 for(const button of [start,cancel,release,logout]){button.type='button';actions.append(button);}panel.append(actions);
 const status=element('p','teacherFreezeTimerStatus');status.setAttribute('role','status');status.setAttribute('aria-live','polite');panel.append(status);
 const receipts=element('p','teacherFreezeReceipts');receipts.setAttribute('role','status');panel.append(receipts);
 const freezeNow=element('button','teacherFreezeNow','Freeze now');freezeNow.type='button';actions.append(freezeNow);
 freezeNow.addEventListener('click',()=>change(TIMER,{action:'freeze-now'}));
 document.body.append(panel);
 ui={freeze,clock,readout,panel,display,minutes,seconds,start,cancel,release,logout,status};
 clock.addEventListener('click',()=>{panel.hidden=!panel.hidden;clock.setAttribute('aria-expanded',String(!panel.hidden));render();if(!panel.hidden)minutes.focus();});
 close.addEventListener('click',()=>{panel.hidden=true;clock.setAttribute('aria-expanded','false');clock.focus();});
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){panel.hidden=true;clock.setAttribute('aria-expanded','false');clock.focus();}});
 start.addEventListener('click',async()=>{
  const m=Number(minutes.value),s=Number(seconds.value),total=m*60+s;
  if(minutes.value.trim()===''||seconds.value.trim()===''||!Number.isInteger(m)||!Number.isInteger(s)||m<0||s<0||s>59||total<1||total>86400){errorText='Enter minutes and seconds, from one second to 24 hours.';render();return;}
  if(await change(TIMER,{durationSeconds:total}))sessionStorage.setItem(DURATION,String(total));
 });
 cancel.addEventListener('click',()=>change(TIMER,{action:'cancel'}));release.addEventListener('click',()=>change(SETTINGS,{freezeScreenArmed:false}));
 async function logoutTeacher(){
  if(!teacher||busy)return false;
  // Keep the teacher session if release fails; never redirect a teacher into a locked student screen.
  if(!await change(SETTINGS,{freezeScreenArmed:false}))return false;
  try { const r=await fetch("/api/teacher-session",{method:"DELETE",credentials:"same-origin",headers:{Accept:"application/json"}});if(!r.ok||r.redirected||!(r.headers.get("content-type")||"").toLowerCase().includes("application/json"))throw Error("Logout failed");const result=await r.json();if(result?.authenticated!==false)throw Error("Logout failed"); } catch { errorText="Could not complete logout. Try again.";render();return false; }
  stopped=true;window.clearInterval(pollHandle);window.clearInterval(drawHandle);window.clearInterval(heartbeatHandle);sessionStorage.removeItem(TEACHER);sessionStorage.removeItem(ARMED);unlock();window.location.assign(homeURL);return true;
 }
 window.handsOnTrackpadTeacherLogout=logoutTeacher;logout.addEventListener('click',logoutTeacher);render();
}
let authCheckBusy=false,heartbeatBusy=false,authHealthy=false;
let authRetryHandle=null;
let inputBlockerInstalled=false;
let authGeneration=0;

function installStudentProtection(){
 if(inputBlockerInstalled)return;
 inputBlockerInstalled=true;
 overlay();
 for(const type of [
  'pointermove','pointerdown','pointerup','click',
  'dblclick','wheel','keydown','contextmenu',
  'dragstart','drop'
 ]){
  document.addEventListener(type,blockInput,{
   capture:true,passive:false
  });
 }
}

function removeTeacherControls(){
 for(const id of [
  'teacherFreezeButton',
  'teacherFreezeTimerButton',
  'teacherFreezeTimerPanel'
 ]){
  document.getElementById(id)?.remove();
 }
 ui=null;
 delete window.handsOnTrackpadTeacherLogout;
}

function deactivateTeacher(){
 authGeneration++;
 teacher=false;
 window.clearInterval(heartbeatHandle);
 window.clearInterval(drawHandle);
 heartbeatHandle=null;
 drawHandle=null;
 removeTeacherControls();
 installStudentProtection();
}

function expireTeacher(){
 deactivateTeacher();
 sessionStorage.removeItem(TEACHER);
 sessionStorage.removeItem(ARMED);
 errorText='';
}

// Only the application's JSON authentication response can invalidate a login.
async function requestAuth(method='GET'){
 const controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),7000);
 try{
  const response=await fetch('/api/teacher-session',{method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},signal:controller.signal});
  const type=response.headers.get('content-type')||'';
  if(response.redirected||response.headers.get('cf-mitigated')==='challenge'||!type.toLowerCase().includes('application/json'))throw Error('Authentication check temporarily unavailable');
  const data=await response.json();
  if(response.ok&&data?.authenticated===true){if(method==='PUT' && data.freezePages){freezePages=data.freezePages;freezePagesAt=Date.now();}return true;}
  if(response.status===401&&(data?.authenticated===false||method==='PUT'&&data?.error==='Teacher session expired. Log in again.'))return false;
  throw Error('Authentication check temporarily unavailable');
 }finally{window.clearTimeout(timeout);}
}
function connectionInterrupted(){
 authHealthy=false;
 errorText='Connection interrupted. Your login is kept; retrying…';
 render();
}
async function heartbeatTick(){
 if(stopped||!teacher||document.hidden||heartbeatBusy)return;
 heartbeatBusy=true;const generation=authGeneration;
 try{
  const valid=await requestAuth('PUT');
  if(stopped||generation!==authGeneration)return;
  if(!valid){expireTeacher();return;}
  authHealthy=true;errorText='';render();
 }catch{if(!stopped&&generation===authGeneration)connectionInterrupted();}
 finally{heartbeatBusy=false;}
}
function startTeacherHeartbeat(){
 if(heartbeatHandle===null)heartbeatHandle=window.setInterval(heartbeatTick,5000);
}

function activateTeacher(){
 if(stopped||teacher)return;

 teacher=true;
 authHealthy=true;
 authGeneration++;
 errorText='';
 unlock();

 if(!ui)buildTeacherControls();

 if(drawHandle===null){
  drawHandle=window.setInterval(render,250);
 }

 startTeacherHeartbeat();
 render();
}

async function verifyTeacher(){
 if(stopped||authCheckBusy||document.hidden)return;
 if(!teacherSession()||teacher)return;

 authCheckBusy=true;

 try{
  const valid=await requestAuth();
  if(stopped)return;
  if(valid){
   activateTeacher();
   try{
    await read(SETTINGS);
   }catch{
    errorText='Could not load Freeze controls. Try again.';
    render();
   }
  }else{
   expireTeacher();
  }
 }catch{
  // A network failure does not invalidate the saved login hint.
 }finally{
  authCheckBusy=false;
 }
}

async function initialize(){
 // Install input protection once. Verified teachers bypass it.
 installStudentProtection();

 shared.freezeScreenFeatureEnabled=parse(
  localStorage.getItem(FEATURE)
 );

 // Never trust sessionStorage as authentication.
 teacher=false;

 await verifyTeacher();

 try{
  await read(SETTINGS);
 }catch{
  if(teacher){
   errorText='Could not load Freeze controls. Check the connection.';
   render();
  }
 }

 pollHandle=window.setInterval(poll,1000);

 function startAuthRetry(){
  if(authRetryHandle!==null)return;
  authRetryHandle=window.setInterval(()=>{
   verifyTeacher();
  },5000);
 }

 startAuthRetry();

 function reconnectFreeze() {
  if(document.hidden || stopped)return;
  render();
  poll();
  if(teacher) heartbeatTick();
  else verifyTeacher();
 }
 document.addEventListener('visibilitychange',reconnectFreeze);
 window.addEventListener('focus',reconnectFreeze);
 window.addEventListener('online',reconnectFreeze);

 window.addEventListener('pageshow',()=>{
  startAuthRetry();
  render();
  poll();
  verifyTeacher();
 });

 window.addEventListener('pagehide',()=>{
  window.clearInterval(authRetryHandle);
  authRetryHandle=null;
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
})();
