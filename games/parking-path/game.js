(() => {
  'use strict';
  const C = ParkingCore, A = ParkingArt, levels = ParkingLevels;
  const game = 'parking-path';
  const $ = id => document.getElementById(id);
  const canvas = $('scene'), ctx = canvas.getContext('2d', {alpha:false});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  ctx.scale(canvas.width / C.W, canvas.height / C.H);

  let settings = {}, ready = false, access = false, checking = false;
  let index = 0, level = levels[0], mode = 'opening', paused = false;
  let paths = [], grab = null, run = null, blast = null, resultAge = 0;
  let last = 0, bank = 0, modalGo = null, modalBack = null, preview = null;
  let solved = new Set(), student = identity(), scope = null;
  let sound = readSound(), audio = null;
  const voices = new Set();

  function visible(id) {
    const e = $(id);
    return !!(e && !e.hidden && e.getClientRects().length && getComputedStyle(e).display !== 'none');
  }
  function interrupted() {
    return document.hidden || document.body.classList.contains('student-screen-frozen') ||
      visible('studentFreezeOverlay') || visible('trackpadNameOverlay');
  }
  function blocked() { return !access || interrupted(); }
  function active() { return !blocked() && !paused && $('overlay').hidden; }
  function identity() {
    return window.trackpadStudentProfile?.getStudentId?.() || window.trackpadStudentProfile?.getName?.() || 'guest';
  }
  function getScope() {
    return window.classroomScores?.getGameSession?.(game) || window.classroomScores?.getClassSession?.() || null;
  }
  function progressKey() { return 'parking-path-v1:' + student + ':' + scope; }
  function loadProgress() {
    if (!scope) return;
    try {
      const records = JSON.parse(localStorage.getItem(progressKey()) || '[]');
      if (Array.isArray(records)) for (const n of records) {
        if (Number.isInteger(n) && n >= 1 && n <= levels.length) solved.add(n);
      }
    } catch {}
  }
  function saveProgress() {
    if (preview || !scope) return;
    try { localStorage.setItem(progressKey(), JSON.stringify([...solved])); } catch {}
    if (solved.size) window.classroomScores?.update(game, solved.size);
  }
  function syncProgress() {
    const id = identity(), next = getScope();
    if (id === student && next === scope) return false;
    const changed = id !== student || !!scope;
    student = id;
    scope = next;
    if (changed) {
      preview = null;
      solved = new Set();
      loadProgress();
      if (access) welcome();
    } else {
      loadProgress();
      saveProgress();
      hud();
    }
    return changed;
  }
  function nextPuzzle() {
    const i = levels.findIndex((_,i) => !solved.has(i+1));
    return i < 0 ? 0 : i;
  }
  function readSound() {
    try { return localStorage.getItem('parking-path-sound') !== 'false'; } catch { return true; }
  }
  function audible() { return sound && settings.soundEnabled !== false && !blocked(); }
  function unlockSound() {
    if (!audible()) return;
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume()?.catch(() => {});
    } catch {}
  }
  function quiet() {
    for (const voice of voices) { try { voice.stop(); } catch {} }
    voices.clear();
  }
  function play(kind) {
    if (!audible() || !audio) return;
    const notes = {
      drive:[[0,170,262,.17,'triangle']],
      crash:[[0,125,37,.24,'triangle'],[.015,74,28,.32,'sawtooth']],
      win:[[0,523,585,.12,'sine'],[.085,659,700,.12,'sine'],[.16,784,880,.25,'triangle']]
    };
    for (const [delay,from,to,d,type] of notes[kind]) {
      const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
      o.type = type;
      o.frequency.setValueAtTime(from,t);
      o.frequency.exponentialRampToValueAtTime(to,t+d);
      g.gain.setValueAtTime(.0001,t);
      g.gain.exponentialRampToValueAtTime(kind==='crash'?.027:.021,t+.016);
      g.gain.exponentialRampToValueAtTime(.0001,t+d);
      o.connect(g);g.connect(audio.destination);
      voices.add(o);
      o.onended = () => { voices.delete(o);o.disconnect();g.disconnect(); };
      o.start(t);o.stop(t+d+.01);
    }
  }
  function status(message) {
    if ($('status').textContent !== message) $('status').textContent = message;
  }
  function hud() {
    $('levelNum').textContent = index + 1;
    $('levelTitle').textContent = level.title;
    $('score').textContent = solved.size;
    $('practice').hidden = !preview;
    $('driveBtn').disabled = !active() || mode !== 'plan' || !!grab || !paths.some(Boolean);
    $('levelBtn').disabled = blocked() || mode === 'drive' || mode === 'result';
    $('resetBtn').disabled = blocked();
    $('pauseBtn').disabled = blocked() || !$('overlay').hidden;
    $('pauseBtn').textContent = paused ? 'Resume' : 'Pause';
    $('soundBtn').disabled = settings.soundEnabled === false;
    $('soundBtn').setAttribute('aria-pressed', String(audible()));
    $('soundBtn').textContent = sound && settings.soundEnabled !== false ? 'Sound' : 'Muted';
  }
  function show(kind,title,message,label,action,back) {
    cancelGrab();
    modalGo = action;
    modalBack = back;
    $('overlay').dataset.kind = kind;
    $('modalSign').textContent = ({crash:'!',win:'✓',levels:'▦',closed:'–'})[kind] || 'P';
    $('modalTitle').textContent = title;
    $('modalText').textContent = message;
    $('modalGo').textContent = label;
    $('modalGo').hidden = !label;
    $('modalBack').hidden = !back;
    $('levelGrid').hidden = kind !== 'levels';
    $('overlay').hidden = false;
    hud();
    if (!interrupted() && document.activeElement?.closest('.parking')) {
      (label ? $('modalGo') : $('levelGrid').querySelector('button:enabled') || $('modalBack')).focus({preventScroll:true});
    }
  }
  function hide() {
    $('overlay').hidden = true;
    modalGo = modalBack = null;
  }
  function board(i) {
    index = i;
    level = levels[i];
    paths = Array(level.cars.length).fill(null);
    A.prepare(level,index);
  }
  function start(i) {
    if (blocked()) return;
    quiet();
    cancelGrab();
    board(i);
    mode = 'plan';
    paused = false;
    run = blast = null;
    resultAge = bank = 0;
    hide();
    if (!preview && scope) window.classroomScores?.activate?.(game);
    status(i < 3 ? 'Drag to the matching bay. Follow its arrow.' : 'Draw matching paths. All cars drive together.');
    hud();
  }
  function welcome() {
    quiet();
    cancelGrab();
    board(nextPuzzle());
    mode = 'welcome';
    paused = false;
    run = blast = null;
    status('Match each car to its bay.');
    show('welcome','Ready to park?', 'Drag to the matching bay in the arrow’s direction. Press Drive to test your paths.', 'Play', () => start(nextPuzzle()));
  }
  function choose() {
    cancelGrab();
    const back = $('overlay').hidden ? () => {hide();hud();} :
      mode === 'won' ? wonDialog : welcome;
    const host = $('levelGrid');
    host.replaceChildren();
    levels.forEach(({title},i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = solved.has(i+1) ? '✓ '+(i+1) : String(i+1);
      button.classList.toggle('done',solved.has(i+1));
      button.disabled = !preview && !solved.has(i+1) && i > nextPuzzle();
      button.setAttribute('aria-label','Puzzle '+(i+1)+' · '+title);
      button.addEventListener('click',()=>start(i));
      host.append(button);
    });
    show('levels','Choose a puzzle', 'Solve a puzzle to open the next one.', '', null, back);
  }
  function wonDialog() {
    const lastLevel = index + 1 === levels.length;
    show('win',lastLevel?'Lot complete!':'Nicely parked!',lastLevel?'You reached the end of Parking Path Challenge.':'Every car made it to its bay.',
      lastLevel?'Puzzles':'Next puzzle',lastLevel?choose:()=>start(index+1));
  }
  function finish(outcome) {
    mode = 'result';
    resultAge = 0;
    if (outcome.kind === 'win') {
      if (!syncProgress() && !preview) {
        solved.add(index+1);
        saveProgress();
      }
      if (mode !== 'result') return;
      play('win');
      status('All cars parked!');
    } else if (outcome.kind !== 'bay') {
      blast = {point:outcome.point, age:0};
      play('crash');
      status(outcome.kind === 'traffic' ? 'The cars collided.' : 'A car hit a barrier.');
    }
    hud();
  }
  function result() {
    const outcome = run.outcome;
    if (outcome.kind === 'win') {
      mode = 'won';
      wonDialog();
      return;
    }
    mode = 'failed';
    const c = A.paints[level.cars[outcome.car]?.color]?.label;
    const message = outcome.kind === 'traffic' ? 'Give one car a longer route so it reaches the crossing later.' :
      outcome.kind === 'wall' ? 'Leave room for the whole car around walls and the edge.' :
      'Guide the '+c+' car to its bay in the direction of the arrow.';
    show('crash',outcome.kind === 'bay' ? 'Check the bay' : 'Bump!',message,'Try again',()=>start(index));
  }

  function point(e) {
    const r = canvas.getBoundingClientRect();
    return {x:Math.max(-70,Math.min(C.W+70,(e.clientX-r.left)*C.W/r.width)),
      y:Math.max(-70,Math.min(C.H+70,(e.clientY-r.top)*C.H/r.height))};
  }
  function cancelGrab() {
    if (!grab) return;
    const {id} = grab;
    grab = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function extend(p) {
    if (grab.points.length < 3000 && C.distance(grab.points.at(-1),p) >= 2.4) {
      grab.points.push(p);
      grab.path = C.route(grab.points,level.cars[grab.i].bay);
    }
  }
  canvas.addEventListener('pointerdown', e => {
    if (!active() || mode !== 'plan' || grab || e.button !== 0 || e.isPrimary === false) return;
    const p = point(e);
    const i = level.cars.findIndex(({start}) => C.distance(p,start) < 25);
    if (i < 0) return;
    e.preventDefault();
    unlockSound();
    grab = {id:e.pointerId,i,points:[{x:level.cars[i].start.x,y:level.cars[i].start.y}],path:null};
    canvas.setPointerCapture(e.pointerId);
    hud();
  });
  canvas.addEventListener('pointermove', e => {
    if (!grab || e.pointerId !== grab.id || !active()) return;
    const events = e.getCoalescedEvents?.();
    for (const event of events?.length ? events : [e]) extend(point(event));
  });
  canvas.addEventListener('pointerup', e => {
    if (!grab || e.pointerId !== grab.id) return;
    if (active()) {
      extend(point(e));
      const {points,i} = grab;
      if (points.length > 1) {
        paths[i] = C.route(points,level.cars[i].bay);
        const count = paths.filter(p=>p?.snapped).length;
        status(count === level.cars.length ? 'Ready? Press Drive.' : count+' / '+level.cars.length+' paths reach a bay.');
      }
    }
    cancelGrab();
    hud();
  });
  for (const type of ['pointercancel','lostpointercapture']) canvas.addEventListener(type, e => {
    if (grab?.id === e.pointerId) {cancelGrab();hud();}
  });

  $('driveBtn').addEventListener('click', () => {
    if (!active() || mode !== 'plan' || grab || !paths.some(Boolean)) return;
    unlockSound();
    run = C.createRun(level,paths.map((p,i)=>p || C.route([level.cars[i].start])));
    bank = 0;
    mode = 'drive';
    play('drive');
    status('Cars are moving…');
    hud();
  });
  $('resetBtn').addEventListener('click', () => start(index));
  $('pauseBtn').addEventListener('click', () => {
    if (!blocked() && $('overlay').hidden) setPaused(!paused);
  });
  $('levelBtn').addEventListener('click', () => {
    if (!blocked() && mode !== 'drive' && mode !== 'result') choose();
  });
  $('soundBtn').addEventListener('click', () => {
    if (interrupted()) return;
    sound = !sound;
    if (!sound) quiet();
    try { localStorage.setItem('parking-path-sound',String(sound)); } catch {}
    hud();
  });
  $('modalGo').addEventListener('click', () => {if (!interrupted()) modalGo?.();});
  $('modalBack').addEventListener('click', () => {if (!blocked()) modalBack?.();});

  window.trackpadTeacherSkipAdapter = {advance() {
    if (blocked()) return false;
    preview ??= {index,mode,paths,run,blast,resultAge,status:$('status').textContent};
    start((index+1)%levels.length);
    return true;
  }};
  $('exitPractice').addEventListener('click', () => {
    if (!preview || blocked()) return;
    quiet();
    cancelGrab();
    const saved = preview;
    preview = null;
    board(saved.index);
    ({paths,run,blast,resultAge,mode} = saved);
    status(saved.status);
    if (mode === 'welcome') welcome();
    else if (mode === 'won') wonDialog();
    else if (mode === 'failed') result();
    else { hide();setPaused(true); }
    hud();
  });

  function setPaused(value) {
    if (value) {quiet();cancelGrab();bank=0;}
    paused = value;
    hud();
  }
  let wasInterrupted = false;
  function frame(time) {
    const dt = last ? Math.min(.045,(time-last)/1000) : 0;
    last = time;
    const lock = interrupted();
    if (lock !== wasInterrupted) {
      wasInterrupted = lock;
      if(lock && $('overlay').hidden) setPaused(true);
      else hud();
    }
    if (active() && mode === 'drive') {
      bank += dt;
      while (bank >= C.STEP && mode === 'drive') {
        bank -= C.STEP;
        const outcome = C.step(run);
        if (outcome) finish(outcome);
      }
    }
    if (active() && mode === 'result') {
      resultAge += dt;
      if (blast) blast.age = resultAge;
      if (resultAge > (run.outcome.kind === 'win' ? .72 : .64)) result();
    }
    const drawing = grab ? paths.map((p,i)=>i===grab.i ? grab.path : p) : paths;
    A.draw(ctx,level,drawing,run?.positions,run,blast,paused && $('overlay').hidden,reduced);
    requestAnimationFrame(frame);
  }
  async function checkSettings() {
    if (checking || document.hidden) return;
    checking = true;
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),7000);
    try {
      const resp = await (window.trackpadBackgroundReads?.read('/api/settings') ||
        fetch('/api/settings',{cache:'no-store',credentials:'same-origin',signal:controller.signal}));
      if (!resp.ok || resp.redirected) throw new Error('Classroom settings are unavailable.');
      const data = await resp.json();
      if (typeof data.parkingPathGameActive !== 'boolean') throw new Error('Restart Hands-On Trackpad to load Parking Path settings.');
      settings = data;
      ready = true;
      const wasOpen = access;
      access = data.parkingPathGameActive;
      window.trackpadStudentProfile?.configure?.(data);
      if (!access && mode !== 'closed') {
        quiet();
        preview = null;
        paused = false;
        mode = 'closed';
        run = blast = null;
        status('Parking is closed.');
        show('closed','Parking is closed','Your teacher can open the lot in Activity Availability.','Check again',checkSettings);
      } else if (access && !wasOpen) {
        syncProgress();
        welcome();
      }
      if (!audible()) quiet();
      hud();
    } catch(error) {
      if (!ready) show('closed','Opening the lot',error.message,'Try again',checkSettings);
    } finally {
      clearTimeout(timeout);
      checking = false;
    }
  }
  function backgroundPause() { if ($('overlay').hidden) setPaused(true); else quiet(); }
  window.addEventListener('blur',backgroundPause);
  window.addEventListener('pagehide',backgroundPause);
  window.addEventListener('trackpadStudentNamePromptOpen',backgroundPause);
  window.addEventListener('trackpadStudentNameChanged',syncProgress);
  window.addEventListener('classroomScoresReady',syncProgress);
  window.addEventListener('online',checkSettings);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)backgroundPause();else checkSettings();});
  board(0);
  syncProgress();
  checkSettings();
  setInterval(checkSettings,15000);
  setInterval(syncProgress,1000);
  requestAnimationFrame(frame);
})();
