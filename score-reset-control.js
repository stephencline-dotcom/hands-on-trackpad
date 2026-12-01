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
      for (const control of controls.values()) control.button.style.display = teacher ? 'inline-block' : 'none';
    }
  }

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
