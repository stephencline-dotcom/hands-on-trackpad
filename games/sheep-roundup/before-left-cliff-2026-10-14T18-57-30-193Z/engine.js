/* Sheep Roundup simulation. Retry recreates the same seeded meadow. */
(function(root){'use strict';
const levels=[{name:'Bo Peep’s Meadow',count:1,fox:false},{name:'Apple Orchard',count:3,fox:false},{name:'Woodland Clearing',count:5,fox:false},{name:'Fox in the Forest',count:4,fox:true},{name:'Rocky Hillside',count:6,fox:false},{name:'Sunset Valley',count:8,fox:true}];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function inside(p,h,pad=0){return h.type==='hole'?((p.x-h.x)/(h.rx+pad))**2+((p.y-h.y)/(h.ry+pad))**2<1:p.x>h.x-pad&&p.x<h.x+h.w+pad&&p.y>h.y-pad;}
function create(level=0,difficulty='gentle',random=Math.random){const config=levels[level],variant=Math.floor(random()*3),hazards=[];if(level===2||level===5)hazards.push({type:'hole',x:(level===5?230:490)+variant*55,y:565,rx:42,ry:25});if(level===4||level===5)hazards.push({type:'cliff',x:410+variant*35,y:552,w:240});const sheep=Array.from({length:config.count},(_,i)=>({x:340+random()*340,y:380+random()*100,home:false,type:level>=2&&i===0?'curious':level>=4&&i===1?'sleepy':'calm',phase:random()*6.28,panic:0}));return{level,difficulty,random,variant,hazards,time:0,dog:{x:175,y:410},target:{x:175,y:410},sheep,fox:{x:-70,y:305,active:false,retreat:0},foxWait:level===3?7:12,bark:0,home:0,done:false,failure:null,events:[]};}
function fail(s,type,sheep,hazard=null){if(s.done)return;s.done=true;s.failure={type,sheep,hazard,age:0,x:sheep.x,y:sheep.y};s.events.push('failed');}
function bark(s){if(s.bark>0||s.done)return false;s.bark=1.5;s.events.push('bark');if(s.fox.active&&distance(s.dog,s.fox)<245){s.fox.retreat=5;s.events.push('fox-away');for(const sh of s.sheep)sh.panic=0;}return true;}
function guide(s,sh){const dy=sh.y<345?-95:sh.y>450?95:0;const behind={x:clamp(sh.x-105,65,1030),y:clamp(sh.y+dy,305,600)};return distance(s.dog,behind)>55?behind:{x:clamp(sh.x-60,65,1030),y:behind.y};}
function step(s,dt){if(s.done)return;s.events=[];dt=clamp(dt,0,.04);s.time+=dt;s.target.x=clamp(s.target.x,65,1030);s.target.y=clamp(s.target.y,305,600);s.bark=Math.max(0,s.bark-dt);const oldDog={...s.dog},dx=s.target.x-s.dog.x,dy=s.target.y-s.dog.y,d=Math.hypot(dx,dy),speed=310*dt;if(d>1){s.dog.x+=dx/d*Math.min(d,speed);s.dog.y+=dy/d*Math.min(d,speed);}s.dog.x=clamp(s.dog.x,65,1030);s.dog.y=clamp(s.dog.y,305,600);if(s.hazards.some(h=>h.type==='cliff'&&inside(s.dog,h,18))){s.dog=oldDog;s.target={...oldDog};}
const loose=s.sheep.filter(sh=>!sh.home),f=s.fox;
if(levels[s.level].fox&&loose.length){s.foxWait-=dt;if(!f.active&&s.foxWait<=0){f.active=true;f.retreat=0;f.x=s.random()<.5?60:780;f.y=305;s.events.push('fox-arrived');}if(f.active){if(f.retreat>0){f.retreat-=dt;f.x-=150*dt;f.y-=70*dt;if(f.x< -60||f.y<100){f.active=false;s.foxWait=12+s.random()*10;}}else{const nearest=loose.reduce((a,b)=>distance(f,a)<distance(f,b)?a:b),fd=distance(f,nearest);if(fd<=45){fail(s,'fox',nearest);return;}if(fd>1){f.facing=nearest.x<f.x?-1:1;const fs=(s.difficulty==='normal'?46:34)*dt;f.x+=(nearest.x-f.x)/fd*fs;f.y+=(nearest.y-f.y)/fd*fs;}}}}
for(const sh of loose){const old={x:sh.x,y:sh.y};let vx=0,vy=0;const dd=distance(sh,s.dog);if(dd<155&&dd>1){const force=(1-dd/155)*120*(sh.type==='sleepy'?.72:1);vx+=(sh.x-s.dog.x)/dd*force;vy+=(sh.y-s.dog.y)/dd*force;}const scared=f.active&&!f.retreat&&distance(sh,f)<130;if(scared){const fd=Math.max(1,distance(sh,f));vx+=(sh.x-f.x)/fd*21;vy+=(sh.y-f.y)/fd*21;sh.panic=1;}else sh.panic=Math.max(0,sh.panic-dt);
if(dd>180){vx+=Math.cos(s.time*.55+sh.phase)*(sh.type==='curious'?17:4);vy+=Math.sin(s.time*.4+sh.phase)*(sh.type==='curious'?12:3);}
for(const other of loose){if(sh===other)continue;const sd=distance(sh,other);if(sd>1&&sd<49){vx+=(sh.x-other.x)/sd*(49-sd)*1.7;vy+=(sh.y-other.y)/sd*(49-sd)*1.7;}else if(sd>85&&sd<190&&dd<200){vx+=(other.x-sh.x)/sd*6;vy+=(other.y-sh.y)/sd*6;}}
sh.x=clamp(sh.x+vx*dt,70,1005);sh.y=clamp(sh.y+vy*dt,330,580);
// Distant wandering alone cannot cause a fall; dog pressure and fox panic can.
if(dd>=155&&!scared&&s.hazards.some(h=>inside(sh,h,28))){sh.x=old.x;sh.y=old.y;}
for(const h of s.hazards){if(inside(sh,h)){fail(s,h.type,sh,h);return;}}
if(f.active&&!f.retreat&&distance(sh,f)<=45){fail(s,'fox',sh);return;}
if(sh.x>855&&(sh.y<320||sh.y>480))sh.x=855;if(sh.x>880&&sh.y>=320&&sh.y<=480){sh.home=true;s.home++;sh.x=930+(s.home%3)*34;sh.y=310+Math.floor((s.home-1)/3)*70;s.events.push('home');}}
if(s.home===s.sheep.length){s.done=true;f.active=false;s.events.push('complete');}}
root.SheepRoundupEngine={levels,create,step,bark,distance,clamp,inside,guide};if(typeof module!=='undefined')module.exports=root.SheepRoundupEngine;
})(typeof window!=='undefined'?window:globalThis);
