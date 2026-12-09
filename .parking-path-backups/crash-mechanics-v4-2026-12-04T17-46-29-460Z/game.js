(()=>{'use strict';
const $=id=>document.getElementById(id),canvas=$('scene'),ctx=canvas.getContext('2d'),W=960,H=590,colors=['#ff626b','#ffd04c','#4bc5f5','#ae8cff'],N=30;
let settings={},ready=false,enabled=false,paused=true,mode='welcome',level=0,solved=new Set(),routes=[],drag=-1,driveTime=0,driveDuration=0,clock=0,last=0,practice=false,practiceSnapshot=null,student='',scoreSession='',sound=true,audio=null,modalAction=null,modalBack=null,checking=false;
const studentId=()=>window.trackpadStudentProfile?.getStudentId?.()||window.trackpadStudentProfile?.getName?.()||'guest';const sessionId=()=>window.classroomScores?.getGameSession?.('parking-path')||window.classroomScores?.getClassSession?.()||'waiting';const progressKey=()=>`parking-path-v1:${studentId()}:${sessionId()}`;
const blocked=()=>document.hidden||document.body.classList.contains('student-screen-frozen')||!!document.querySelector('#studentFreezeOverlay:not([hidden]),#trackpadNameOverlay:not([hidden])');
function tone(freq=440,d=.12){if(!sound||settings.soundEnabled===false||blocked())return;try{audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume();const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='sine';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*1.28,t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.027,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+d+.02);}catch{}}
function load(){solved=new Set();try{const v=JSON.parse(localStorage.getItem(progressKey())||'[]');if(Array.isArray(v))v.forEach(n=>{if(Number.isInteger(n)&&n>=1&&n<=N)solved.add(n);});}catch{}scoreSession=sessionId();student=studentId();hud();}
function save(){if(practice||!scoreSession||scoreSession==='waiting')return;try{localStorage.setItem(progressKey(),JSON.stringify([...solved]));}catch{}if(solved.size)window.classroomScores?.update('parking-path',solved.size);}
function puzzle(i){
 const n=i+1,count=n<=5?1:n<=12?2:n<=22?3:4;
 const cars=[],spots=[],obstacles=[];
 const patterns=[
  [115,300,475],[475,115,300],[300,475,115],[115,475,300],[475,300,115],
  [300,115,475],[115,300,475],[475,115,300]
 ];
 const lanes=[112,232,355,473];
 const permutation=[0,1,2,3].slice(0,count);
 if(n>3){for(let k=0;k<count;k++){const j=(k*7+i*3)%count;[permutation[k],permutation[j]]=[permutation[j],permutation[k]];}}
 const carY=count===1?[patterns[i%patterns.length][i%3]]:count===2?[160,420]:count===3?[125,295,465]:lanes;
 const endY=count===1?[patterns[(i+2)%patterns.length][(i+1)%3]]:count===2?[160,420]:count===3?[125,295,465]:lanes;
 const startX=[110,145,90,125,108][i%5],endX=[835,865,815,855][i%4];
 for(let j=0;j<count;j++){cars.push({x:startX+(j%2)*24,y:carY[j],c:colors[j]});spots.push({x:endX-(j%2)*20,y:endY[permutation[j]],c:colors[j]});}
 const presets=[
  [],[],[],[],[],
  [{x:450,y:300,r:32}],
  [{x:380,y:200,r:31},{x:590,y:390,r:31}],
  [{x:460,y:290,r:44}],
  [{x:340,y:300,r:30},{x:620,y:300,r:30}],
  [{x:480,y:165,r:33},{x:480,y:420,r:33}],
  [{x:350,y:200,r:35},{x:590,y:375,r:35}],
  [{x:470,y:300,r:38}],
  [{x:310,y:290,r:31},{x:640,y:290,r:31}],
  [{x:450,y:185,r:36},{x:450,y:420,r:36}],
  [{x:330,y:200,r:30},{x:590,y:315,r:30}],
  [{x:350,y:380,r:33},{x:610,y:180,r:33}],
  [{x:450,y:280,r:43}],
  [{x:330,y:165,r:31},{x:580,y:425,r:31}],
  [{x:330,y:305,r:31},{x:610,y:305,r:31}],
  [{x:430,y:180,r:30},{x:540,y:405,r:30}],
  [{x:330,y:200,r:31},{x:490,y:330,r:31},{x:640,y:190,r:31}],
  [{x:330,y:390,r:31},{x:490,y:220,r:31},{x:650,y:385,r:31}],
  [{x:350,y:185,r:30},{x:570,y:300,r:34}],
  [{x:330,y:300,r:30},{x:510,y:180,r:30},{x:640,y:410,r:30}],
  [{x:350,y:420,r:32},{x:500,y:290,r:32},{x:630,y:155,r:32}],
  [{x:370,y:175,r:31},{x:370,y:410,r:31},{x:610,y:295,r:31}],
  [{x:320,y:290,r:30},{x:490,y:165,r:30},{x:640,y:420,r:30}],
  [{x:350,y:170,r:30},{x:500,y:295,r:35},{x:650,y:425,r:30}],
  [{x:330,y:405,r:30},{x:480,y:180,r:30},{x:620,y:295,r:30}],
  [{x:330,y:180,r:30},{x:480,y:400,r:30},{x:640,y:180,r:30}]
 ];
 for(const o of presets[i])if(![...cars,...spots].some(q=>Math.hypot(q.x-o.x,q.y-o.y)<o.r+72))obstacles.push(o);
 return{cars,spots,obstacles,theme:i%5};
}
let p=puzzle(0);
function hud(){ $('levelNum').textContent=level+1;$('total').textContent=N;$('score').textContent=solved.size;$('driveBtn').disabled=!enabled||paused||mode!=='plan'||routes.some(r=>!r?.done);$('clearBtn').disabled=!enabled||paused||mode!=='plan';$('pauseBtn').textContent=paused?'▶ Resume':'Ⅱ Pause';$('practice').hidden=!practice;}
function popup(title,body,button,fn,backLabel='',backFn=null){paused=true;drag=-1;mode='dialog';modalAction=fn;modalBack=backFn;$('modalTitle').textContent=title;$('modalText').textContent=body;$('modalGo').textContent=button;$('modalGo').hidden=!button;$('modalBack').textContent=backLabel;$('modalBack').hidden=!backFn;$('levelGrid').hidden=true;$('overlay').hidden=false;hud();}
function nextUnsolved(){for(let i=0;i<N;i++)if(!solved.has(i+1))return i;return 0;}
function start(i){if(!enabled||blocked())return;level=Math.max(0,Math.min(N-1,i));p=puzzle(level);routes=Array(p.cars.length).fill(null);drag=-1;driveTime=0;driveDuration=0;mode='plan';paused=false;$('overlay').hidden=true;$('hint').textContent='Draw a road from each car to its matching P!';$('status').textContent='Hold, draw, release. Then press DRIVE!';window.classroomScores?.begin('parking-path');hud();}
function choices(){if(!enabled||blocked())return;popup('Choose a parking puzzle','Finish a puzzle to unlock the next one.','',null,'Back',()=>start(level));const host=$('levelGrid');host.replaceChildren();for(let i=0;i<N;i++){const b=document.createElement('button');b.textContent=solved.has(i+1)?'★ '+(i+1):i+1;b.disabled=!practice&&!solved.has(i+1)&&i>nextUnsolved();b.addEventListener('click',()=>start(i));host.append(b);}host.hidden=false;}
function complete(){mode='win';paused=true;if(!practice){solved.add(level+1);save();}tone(720,.24);setTimeout(()=>tone(960,.32),160);popup(level===N-1?'Parking champion!':'Perfect parking!','All cars made it to their matching spaces! '+(practice?'Teacher practice does not change scores.':'A new puzzle is ready!'),level===N-1?'▦ Choose levels':'▶ Next puzzle',()=>level===N-1?choices():start(level+1));}
function reset(){if(mode==='plan'&&!paused){routes=Array(p.cars.length).fill(null);drag=-1;$('status').textContent='Try a new road!';hud();}}
function point(e){const b=canvas.getBoundingClientRect();return{x:(e.clientX-b.left)*W/b.width,y:(e.clientY-b.top)*H/b.height};}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);function segmentDistance(q,a,b){const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/(dx*dx+dy*dy||1)));return dist(q,{x:a.x+dx*t,y:a.y+dy*t});}
function intersects(path){for(const obstacle of p.obstacles)for(let k=1;k<path.length;k++)if(segmentDistance(obstacle,path[k-1],path[k])<obstacle.r+18)return true;return false;}
function routeCross(path,other){if(!other?.done)return false;for(const a of path)for(const b of other.points)if(dist(a,b)<25)return true;return false;}
canvas.addEventListener('pointerdown',e=>{if(!enabled||paused||mode!=='plan'||blocked())return;const q=point(e);for(let i=0;i<p.cars.length;i++)if(dist(q,p.cars[i])<55){drag=i;routes[i]={points:[{...p.cars[i]}],done:false};canvas.setPointerCapture(e.pointerId);tone(370,.07);break;}hud();});
canvas.addEventListener('pointermove',e=>{if(drag<0||paused||mode!=='plan'||blocked())return;const q=point(e),r=routes[drag];if(q.x<25||q.x>935||q.y<40||q.y>550)return;if(dist(q,r.points[r.points.length-1])>7)r.points.push(q);});
function end(){if(drag<0)return;const i=drag;drag=-1;const r=routes[i];if(!r)return;const target=p.spots[i],close=dist(r.points[r.points.length-1],target)<55;if(close&&!intersects(r.points)&&!routes.some((other,j)=>j!==i&&routeCross(r.points,other))){r.points.push({...target});r.done=true;tone(560,.15);$('status').textContent='Great road! Draw the next one or press DRIVE!';}else{routes[i]=null;tone(185,.18);$('status').textContent=close?'Road blocked or crossed! Try another way.':'Connect the road all the way to the matching P!';}hud();}canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',()=>{drag=-1;});canvas.addEventListener('lostpointercapture',()=>{if(drag>=0)end();});
function pathPosition(points,f){let length=0;const lengths=[];for(let j=1;j<points.length;j++){const d=dist(points[j-1],points[j]);length+=d;lengths.push(d);}let remaining=length*Math.max(0,Math.min(1,f));for(let j=1;j<points.length;j++){const d=lengths[j-1];if(remaining<=d||j===points.length-1){const t=d?remaining/d:0;return{x:points[j-1].x+(points[j].x-points[j-1].x)*t,y:points[j-1].y+(points[j].y-points[j-1].y)*t,angle:Math.atan2(points[j].y-points[j-1].y,points[j].x-points[j-1].x)};}remaining-=d;}return{...points[0],angle:0};}
function car(x,y,c,angle=0,t=0){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);
 ctx.fillStyle='#17233344';ctx.beginPath();ctx.ellipse(3,8,36,24,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#142033';for(const xx of [-20,15])for(const yy of [-21,15]){ctx.beginPath();ctx.roundRect(xx,yy,13,8,3);ctx.fill();}
 const paint=ctx.createLinearGradient(0,-20,0,20);paint.addColorStop(0,'#ffffff');paint.addColorStop(.13,c);paint.addColorStop(.75,c);paint.addColorStop(1,'#1d3550');
 ctx.fillStyle=paint;ctx.strokeStyle='#ffffff99';ctx.lineWidth=1.7;ctx.beginPath();ctx.roundRect(-32,-19,64,38,12);ctx.fill();ctx.stroke();
 ctx.fillStyle='#204c68';ctx.beginPath();ctx.roundRect(-9,-15,21,30,6);ctx.fill();
 ctx.fillStyle='#c8f3ff';ctx.beginPath();ctx.roundRect(-7,-12,9,24,3);ctx.fill();
 ctx.fillStyle='#ffffffbb';ctx.beginPath();ctx.roundRect(-26,-12,9,24,4);ctx.fill();
 ctx.fillStyle='#fff3ac';for(const yy of [-13,7]){ctx.beginPath();ctx.roundRect(27,yy,6,7,2);ctx.fill();}
 ctx.fillStyle='#f44949';for(const yy of [-13,7]){ctx.beginPath();ctx.roundRect(-33,yy,5,7,2);ctx.fill();}
 ctx.restore();
}
function draw(ms){const dt=last?Math.min(.04,(ms-last)/1000):0;last=ms;clock+=dt;if(blocked()&&!paused){paused=true;drag=-1;hud();}if(!paused&&mode==='drive'){driveTime+=dt;if(driveTime>=driveDuration){driveTime=driveDuration;complete();}}ctx.clearRect(0,0,W,H);
 const sky=ctx.createLinearGradient(0,0,W,H);sky.addColorStop(0,'#a9e9f2');sky.addColorStop(1,'#c3e7a1');ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 ctx.fillStyle='#5aaf70';ctx.fillRect(0,0,W,65);ctx.fillRect(0,518,W,72);
 for(let x=22;x<W;x+=95){ctx.fillStyle='#327c57';ctx.beginPath();ctx.arc(x,32+(x%3)*7,16,0,Math.PI*2);ctx.fill();ctx.fillStyle='#78cc85';ctx.beginPath();ctx.arc(x-5,25+(x%3)*7,10,0,Math.PI*2);ctx.fill();}
 ctx.fillStyle='#283849';ctx.beginPath();ctx.roundRect(35,55,890,474,25);ctx.fill();
 ctx.strokeStyle='#e4edf3';ctx.lineWidth=8;ctx.beginPath();ctx.roundRect(43,63,874,458,18);ctx.stroke();
 ctx.strokeStyle='#ffffff35';ctx.lineWidth=2;ctx.setLineDash([15,21]);for(let y=155;y<500;y+=112){ctx.beginPath();ctx.moveTo(55,y);ctx.lineTo(905,y);ctx.stroke();}ctx.setLineDash([]);
 ctx.fillStyle='#ffffff';ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillText('PARKING LOT  '+String(level+1).padStart(2,'0'),W/2,91);
 for(let i=0;i<p.spots.length;i++){const s=p.spots[i];ctx.save();ctx.translate(s.x,s.y);ctx.fillStyle=s.c+'44';ctx.strokeStyle=s.c;ctx.lineWidth=6;ctx.beginPath();ctx.roundRect(-47,-36,78,72,10);ctx.fill();ctx.stroke();ctx.font='bold 32px system-ui';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText('P',-8,12);ctx.restore();}for(const o of p.obstacles){ctx.fillStyle='#0c172c88';ctx.beginPath();ctx.ellipse(o.x+5,o.y+o.r*.7,o.r+8,12,0,0,7);ctx.fill();ctx.fillStyle='#f8aa51';ctx.beginPath();ctx.moveTo(o.x,o.y-o.r);ctx.lineTo(o.x+o.r*.83,o.y+o.r);ctx.lineTo(o.x-o.r*.83,o.y+o.r);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';ctx.fillRect(o.x-o.r*.45,o.y+o.r*.15,o.r*.9,6);}routes.forEach((r,i)=>{if(!r||r.points.length<2)return;ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=20;ctx.strokeStyle='#101c38a8';ctx.beginPath();r.points.forEach((q,j)=>j?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y));ctx.stroke();ctx.lineWidth=10;ctx.strokeStyle=p.cars[i].c;ctx.stroke();ctx.lineWidth=2;ctx.strokeStyle='#fff9';ctx.setLineDash([10,15]);ctx.stroke();ctx.setLineDash([]);});p.cars.forEach((c,i)=>{const r=routes[i],f=mode==='drive'||mode==='win'?Math.min(1,driveTime/(driveDuration||1)):0,pos=r?.done&&f>0?pathPosition(r.points,f):{...c,angle:0};car(pos.x,pos.y,c.c,pos.angle,clock);});if(paused&&mode==='drive'){ctx.fillStyle='#06173599';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='bold 42px system-ui';ctx.fillText('PAUSED',W/2,H/2);}requestAnimationFrame(draw);}
$('driveBtn').addEventListener('click',()=>{if(paused||mode!=='plan'||routes.some(r=>!r?.done)||blocked())return;mode='drive';driveTime=0;driveDuration=Math.max(2.2,2.6+p.cars.length*.4);tone(230,.2);$('status').textContent='Look at those cars go!';hud();});$('clearBtn').addEventListener('click',reset);$('resetBtn').addEventListener('click',()=>{if(!blocked()&&enabled)start(level);});$('levelBtn').addEventListener('click',choices);$('pauseBtn').addEventListener('click',()=>{if(!enabled||blocked()||mode==='dialog')return;paused=!paused;hud();});$('soundBtn').addEventListener('click',()=>{sound=!sound;try{localStorage.setItem('parking-path-sound',String(sound));}catch{}$('soundBtn').textContent=sound?'♫ Sound':'♬ Muted';});$('modalGo').addEventListener('click',()=>modalAction?.());$('modalBack').addEventListener('click',()=>modalBack?.());$('exitPractice').addEventListener('click',()=>{if(!practiceSnapshot||blocked())return;const s=practiceSnapshot;practice=false;practiceSnapshot=null;solved=new Set(s.solved);start(s.level);popup('Student puzzle restored','Teacher practice did not change your score.','▶ Continue',()=>start(s.level));});
window.trackpadTeacherSkipAdapter={advance(){if(!enabled||blocked())return false;if(!practice){practiceSnapshot={level,solved:[...solved]};practice=true;}start((level+1)%N);return true;}};
async function check(){if(checking||document.hidden)return;checking=true;try{const response=await(window.trackpadBackgroundReads?.read('/api/settings')||fetch('/api/settings',{cache:'no-store',credentials:'same-origin'}));if(!response.ok)throw Error('Settings unavailable');const s=await response.json();if(typeof s.parkingPathGameActive!=='boolean')throw Error('Restart server to load Parking Path settings');settings=s;ready=true;enabled=s.parkingPathGameActive;window.trackpadStudentProfile?.configure?.(s);if(!enabled){popup('Parking is closed','Your teacher can enable Parking Path Challenge in Activity Availability.','Check again',check);mode='disabled';}else if(mode==='welcome'||mode==='disabled'){popup('Ready to park?','Hold down on a car, draw a road to its matching P, and let go. Then press DRIVE!','▶ Play',()=>start(nextUnsolved()));}hud();}catch(e){if(!ready)popup('Checking classroom',e.message,'Try again',check);}finally{checking=false;}}
function sync(){const s=sessionId(),id=studentId();if(s!==scoreSession||id!==student){load();if(enabled){popup('New classroom parking!','Your classroom scores or student name changed. Ready to begin?','▶ Play',()=>start(nextUnsolved()));}}}window.addEventListener('trackpadStudentNameChanged',sync);window.addEventListener('online',check);document.addEventListener('visibilitychange',()=>{if(document.hidden){paused=true;hud();}else check();});window.addEventListener('blur',()=>{paused=true;hud();});window.addEventListener('pagehide',()=>{paused=true;});window.addEventListener('trackpadStudentNamePromptOpen',()=>{paused=true;hud();});try{sound=localStorage.getItem('parking-path-sound')!=='false';}catch{}load();check();setInterval(()=>{check();sync();},15000);requestAnimationFrame(draw);
})();
