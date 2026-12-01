/* Shared classroom Home controls. Admin identity always comes from the server. */
(() => {
  'use strict';
  if(window.studentHomeButtonPolicy)return;
  // Settings/dashboard navigation remains available even on their login screen.
  if(/\/(?:admin(?:-settings)?|teacher)\.html$/i.test(location.pathname))return;
  // Share simultaneous background GETs without changing fetch or auth state.
  // Freeze polling and teacher heartbeats continue to use their original paths.
  if (!window.trackpadBackgroundReads) {
    const slots = new Map();
    window.trackpadBackgroundReads = Object.freeze({read(url) {
      if (!['/api/settings','/api/teacher-session'].includes(url)) {
        return fetch(url,{credentials:'same-origin',cache:'no-store'});
      }
      let slot = slots.get(url);
      if (!slot) {slot={pending:null,retryAt:0,failures:0};slots.set(url,slot);}
      if (!slot.pending) {
        if (Date.now()<slot.retryAt) return Promise.reject(new Error('Background check waiting to retry.'));
        const controller=new AbortController();
        const timeout=setTimeout(()=>controller.abort(),8000);
        slot.pending=(async()=>{
          try {
            const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
            const type=response.headers.get('content-type')||'';
            const expectedStudentResponse=url==='/api/teacher-session'&&response.status===401;
            if ((!response.ok&&!expectedStudentResponse)||response.redirected||!type.toLowerCase().includes('application/json')||response.headers.get('cf-mitigated')==='challenge') throw Error('Background response not confirmed.');
            slot.failures=0;slot.retryAt=0;
            return response;
          } catch(error) {
            slot.failures=Math.min(3,slot.failures+1);
            slot.retryAt=Date.now()+Math.min(60000,15000*2**(slot.failures-1));
            throw error;
          } finally {clearTimeout(timeout);}
        })();
        const pending=slot.pending;
        // Keep rejection handling attached; every caller gets its own response body.
        pending.then(()=>{if(slot.pending===pending)slot.pending=null;},()=>{if(slot.pending===pending)slot.pending=null;});
      }
      return slot.pending.then(response=>response.clone());
    }});
  }
  const readBackground = url => window.trackpadBackgroundReads.read(url);
  const KEY='studentHomeButtonEnabled',MARK='data-student-home-control';
  const controls=new Set();
  let enabled=true,teacher=false,pending=true,busy=false,stopped=false;
  try{enabled=localStorage.getItem(KEY)!=='false';}catch{}
  const style=document.createElement('style');
  style.id='studentHomeButtonPolicyStyle';
  style.textContent=`html.student-home-buttons-hidden [${MARK}]{display:none!important;visibility:hidden!important;pointer-events:none!important}`;
  document.head.append(style);
  function homeControl(el){
    if(!(el instanceof Element)||!el.matches('a,button,[role="button"],input[type="button"],input[type="submit"]'))return false;
    if(el.matches('a[href]')){
      try{const url=new URL(el.getAttribute('href'),location.href);if(url.origin===location.origin&&(url.pathname==='/'||url.pathname==='/index.html'))return true;}catch{}
    }
    if(/^backToMenu/i.test(el.id)||el.matches('.level-result-home,[data-home-button]'))return true;
    const labels=[el.getAttribute('aria-label'),el.getAttribute('title'),el.value,el.textContent];
    return labels.some(value=>{
      const text=String(value||'').replace(/[^a-z\s]/gi,' ').replace(/\s+/g,' ').trim();
      return /^(?:(?:back|return|go)(?: to)? )?(?:the )?(?:home(?: ?page| screen)?|main menu|back to menu)$/i.test(text);
    });
  }
  function mark(el){if(homeControl(el)){if(!el.hasAttribute(MARK))el.setAttribute(MARK,'');controls.add(el);}else if(controls.has(el)){el.removeAttribute(MARK);controls.delete(el);}}
  function scan(root){
    if(root instanceof Element){mark(root);const owner=root.closest('a,button,[role="button"]');if(owner)mark(owner);}
    for(const el of root.querySelectorAll?.('a,button,[role="button"],input[type="button"],input[type="submit"]')||[])mark(el);
  }
  function apply(){
    // During the first settings/session check, keep Home controls out of the
    // tab order and pointer flow. A verified admin then gets them back.
    document.documentElement.classList.toggle('student-home-buttons-hidden',pending||(!enabled&&!teacher));
    for(const el of controls)if(!el.isConnected)controls.delete(el);
  }
  function block(event){
    if(!(pending||(!enabled&&!teacher)))return;
    const el=event.target instanceof Element?event.target.closest('a,button,[role="button"],input'):null;
    if(el&&homeControl(el)){event.preventDefault();event.stopImmediatePropagation();}
  }
  const observer=new MutationObserver(records=>{
    for(const record of records){
      if(record.type==='childList'){for(const node of record.addedNodes)if(node instanceof Element)scan(node);if(record.target instanceof Element)scan(record.target);}
      else if(record.target instanceof Element)scan(record.target);
      else if(record.target.parentElement)scan(record.target.parentElement);
    }
  });
  scan(document);apply();
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['href','aria-label','title','id','role','value']});
  for(const event of ['click','auxclick','keydown'])document.addEventListener(event,e=>{
    if(event!=='keydown'||e.key==='Enter'||e.key===' ')block(e);
  },true);
  async function refresh(){
    if(busy||stopped||document.hidden)return;
    busy=true;
    try{
      const [settingsResult,sessionResult]=await Promise.allSettled([
        readBackground('/api/settings'),
        readBackground('/api/teacher-session')
      ]);
      if(settingsResult.status==='fulfilled'&&settingsResult.value.ok){
        try{const settings=await settingsResult.value.json();if(typeof settings?.[KEY]==='boolean'){enabled=settings[KEY];try{localStorage.setItem(KEY,String(enabled));}catch{}}}catch{/* Preserve the last confirmed Home policy. */}
      }
      if(sessionResult.status==='fulfilled'){
        const response=sessionResult.value,type=response.headers.get('content-type')||'';
        if(!response.redirected&&type.toLowerCase().includes('application/json')){
          const session=await response.json();
          if(response.ok&&session?.authenticated===true)teacher=true;
          else if(response.status===401&&session?.authenticated===false)teacher=false;
        }
      }
    }catch{/* A failed check does not change the last confirmed identity. */}
    finally{pending=false;busy=false;apply();}
  }
  const interval=setInterval(refresh,15000+Math.floor(Math.random()*1500));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  window.addEventListener('pageshow',refresh);
  window.addEventListener('pagehide',event=>{if(!event.persisted){stopped=true;clearInterval(interval);observer.disconnect();}},{once:true});
  window.studentHomeButtonPolicy=Object.freeze({refresh});
  refresh();
})();
