(() => {
  if (window.attachScoreReset) return;
 'use strict';
 const readBackground = url => window.trackpadBackgroundReads ? window.trackpadBackgroundReads.read(url) : fetch(url,{credentials:'same-origin',cache:'no-store'});
  const controls = new Map();
  let checking = false;
  let teacher = false;
  async function checkTeacher() {
    if (checking) return;
    checking = true;
    try {
      const response = await readBackground('/api/teacher-session');
      teacher = response.ok && (await response.json()).authenticated === true;
    } catch {
      teacher = false;
    } finally {
      checking = false;
      for (const control of controls.values()) reportButtons(control,teacher);
      if(!teacher)reportClose();
    }
  }

  // Teacher-only expanded views share the original score endpoint and class session.
  let report=null,reportTimer=null,reportGeneration=0,reportBusy=false,reportFailures=0;
  function reportClose(){reportGeneration++;if(reportTimer!==null)clearTimeout(reportTimer);reportTimer=null;if(report){report.box.remove();report.trigger?.focus();report=null;}}
  function scoreLabel(url,row){
    const game=new URL(url,location.href).searchParams.get('game');
    if('levels'in row)return row.levels+' levels · '+(row.attempts!=null?row.attempts+' tries · ':'')+(Math.round((row.totalMs||0)/100)/10)+'s';
    if(game==='penguin-drop')return Math.floor(row.score/60)+':'+String(row.score%60).padStart(2,'0');
    if(game==='melon-heist')return Math.floor(row.score/25000)+' levels · '+(24999-row.score%25000)+' moves';
    if(game==='golden-dot')return 'Lv '+Math.floor(row.score/100)+' · ★ '+row.score%100;
    return String(row.score);
  }
  function reportQueue(delay){if(!report||reportTimer!==null||document.hidden)return;reportTimer=setTimeout(()=>{reportTimer=null;reportRead();},delay);}
  async function reportRead(){
    if(!report||!teacher||reportBusy||document.hidden)return;
    const current=report,generation=reportGeneration;reportBusy=true;
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
    try{
      const url=new URL(current.url,location.href);url.searchParams.set('teacherView',current.view);
      const response=await fetch(url.href,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
      if(response.status===401||response.status===403){teacher=false;for(const c of controls.values())reportButtons(c,false);reportClose();return;}
      if(!response.ok||response.redirected)throw Error('Scores unavailable');
      const data=await response.json();if(!Array.isArray(data.scores)||data.teacherView!==current.view)throw Error('Restart server to enable expanded scores.');
      if(report!==current||generation!==reportGeneration)return;
      current.rows.replaceChildren();
      data.scores.forEach((row,i)=>{const tr=document.createElement('tr');for(const value of [i+1,data.showNames===true?(row.name||'Player'):'Score',scoreLabel(current.url,row)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}current.rows.append(tr);});
      current.status.textContent=data.scores.length?'Best score per student · current class':'No scores recorded in this class yet.';
      reportFailures=0;
    }catch(error){if(report===current&&generation===reportGeneration){current.rows.replaceChildren();current.status.textContent=error.message==='Restart server to enable expanded scores.'?error.message:'Scores unavailable. Reconnecting…';reportFailures=Math.min(4,reportFailures+1);}}
    finally{clearTimeout(timeout);reportBusy=false;reportQueue(Math.min(60000,5000*2**reportFailures));}
  }
  function reportButtons(control,visible){control.button.style.display=visible?'inline-block':'none';if(control.reportTools)control.reportTools.hidden=!visible;}
  function addReportButtons(control,board){
    const tools=document.createElement('div');tools.className='teacher-score-views';tools.hidden=!teacher;control.reportTools=tools;
    for(const [view,label]of [['top10','Top 10'],['all','Whole class']]){
      const button=document.createElement('button');button.type='button';button.textContent=label;button.setAttribute('aria-label','Show '+label+' scores');
      for(const type of ['pointerdown','mousedown','touchstart'])button.addEventListener(type,e=>e.stopPropagation());
      button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(!teacher)return;reportClose();
        const box=document.createElement('dialog');box.className='teacher-score-report';box.setAttribute('aria-label',label+' · '+control.title);
        const heading=document.createElement('h2');heading.textContent=label+' · '+control.title;
        const close=document.createElement('button');close.type='button';close.textContent='Close';close.className='teacher-score-close';close.addEventListener('click',reportClose);
        const status=document.createElement('p');status.textContent='Loading scores…';status.setAttribute('role','status');
        const scroll=document.createElement('div');scroll.className='teacher-score-scroll';const table=document.createElement('table');
        const head=document.createElement('thead'),tr=document.createElement('tr');for(const text of ['Rank','Student','Score']){const th=document.createElement('th');th.scope='col';th.textContent=text;tr.append(th);}head.append(tr);
        const rows=document.createElement('tbody');table.append(head,rows);scroll.append(table);box.append(heading,close,status,scroll);
        for(const type of ['pointerdown','mousedown','touchstart','click','keydown'])box.addEventListener(type,e=>e.stopPropagation());
        box.addEventListener('cancel',e=>{e.preventDefault();reportClose();});document.body.append(box);
        report={box,rows,status,view,url:control.url,trigger:button};reportFailures=0;box.showModal();close.focus();reportRead();
      });tools.append(button);
    }board.append(tools);
  }
  window.addEventListener('classroomScoresReset',event=>{if(report&&report.url===event.detail?.url){reportGeneration++;report.rows.replaceChildren();report.status.textContent='Scores reset. Waiting for new class scores.';if(reportTimer!==null)clearTimeout(reportTimer);reportTimer=null;reportQueue(0);}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(reportTimer!==null)clearTimeout(reportTimer);reportTimer=null;}else reportRead();});
  const reportStyle=document.createElement('style');reportStyle.textContent='.teacher-score-views[hidden]{display:none!important}.teacher-score-views{display:flex;gap:5px;margin-top:5px;pointer-events:auto}.teacher-score-views button{font:500 11px system-ui;padding:3px 6px;border:1px solid #8b9fa8;border-radius:5px;background:#eef3f6;color:#304652;cursor:pointer;line-height:1.2;min-width:0;min-height:0}.teacher-score-report{box-sizing:border-box;width:min(700px,92vw);max-height:86vh;padding:22px;border:2px solid #8caaba;border-radius:18px;background:#f8fcff;color:#173247;font:16px system-ui;pointer-events:auto;z-index:2147483647}.teacher-score-report::backdrop{background:#081c32a6}.teacher-score-report h2{font-size:22px;margin:0 65px 12px 0}.teacher-score-close{position:absolute;right:15px;top:15px;padding:5px 10px;cursor:pointer}.teacher-score-report p{font-size:13px}.teacher-score-scroll{overflow:auto;max-height:60vh}.teacher-score-report table{border-collapse:collapse;width:100%;text-align:left}.teacher-score-report th,.teacher-score-report td{padding:9px 12px;border-bottom:1px solid #d4e1e9}.teacher-score-report th{position:sticky;top:0;background:#e1edf6}.teacher-score-report td:last-child{text-align:right;font-variant-numeric:tabular-nums}';document.head.append(reportStyle);

  window.attachScoreReset = (board, title, url, refresh) => {
    let control = controls.get(board);
    if (!control) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Reset Scores';
      button.style.cssText = 'display:none;pointer-events:auto;position:relative;z-index:1;font:600 12px system-ui;padding:3px 8px;margin-top:3px;cursor:pointer;color:#18324a;background:#fff;border:1px solid #718da3;border-radius:6px';
      button.style.display = teacher ? 'inline-block' : 'none';
      control = {button};
      controls.set(board,control);
      board.append(button);
      addReportButtons(control,board);
      if (controls.size === 1) {
        checkTeacher();
        window.addEventListener('focus',checkTeacher);
        setInterval(()=>{if(!document.hidden)checkTeacher();},30000);
      }
      for (const event of ['pointerdown','mousedown','touchstart']) button.addEventListener(event,e=>e.stopPropagation());
      button.addEventListener('click',async event=>{
        event.stopPropagation();
        const target = {...control};
        if (!teacher || button.disabled || !confirm('Reset only the '+target.title+' leaderboard? Students will stay signed in.')) return;
        button.disabled = true;
        try {
          const response = await fetch(target.url,{method:'DELETE',credentials:'same-origin',cache:'no-store'});
          if (!response.ok || (await response.json()).reset !== true) throw Error();
          window.dispatchEvent(new CustomEvent('classroomScoresReset',{detail:{url:target.url}}));
          await target.refresh();
          if (control.url===target.url) button.textContent='Scores reset';
        } catch {
          alert('Reset could not be confirmed. Check the leaderboard and teacher sign-in before trying again.');
        } finally {
          button.disabled=false;
          setTimeout(()=>{button.textContent='Reset Scores';},1800);
        }
      });
    }
    Object.assign(control,{title,url,refresh});
    control.button.setAttribute('aria-label','Reset '+title+' leaderboard scores');
  };
})();
