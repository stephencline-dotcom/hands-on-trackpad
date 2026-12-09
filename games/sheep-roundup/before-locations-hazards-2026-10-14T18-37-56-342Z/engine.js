/* Sheep Roundup simulation: deterministic when supplied a seeded random function. */
(function(root){'use strict';
const levels=[{name:'First Little Sheep',count:1,fox:false},{name:'Bring the Friends Home',count:3,fox:false},{name:'The Wandering Sheep',count:5,fox:false},{name:'Fox in the Meadow!',count:4,fox:true},{name:'Guard the Flock',count:6,fox:true},{name:'The Big Roundup',count:8,fox:true}];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function create(level=0,difficulty='gentle',random=Math.random){const config=levels[level];return{level,difficulty,random,time:0,dog:{x:175,y:400},target:{x:175,y:400},sheep:Array.from({length:config.count},(_,i)=>({x:350+random()*370,y:330+random()*220,home:false,type:level>=2&&i===0?'curious':level>=4&&i===1?'sleepy':'calm',phase:random()*6.28,panic:0})),fox:{x:-70,y:300,active:false,retreat:0},foxWait:level===3?5:10,bark:0,home:0,done:false,events:[]};}
function bark(s){if(s.bark>0||s.done)return false;s.bark=1.5;s.events.push('bark');if(s.fox.active&&distance(s.dog,s.fox)<245){s.fox.retreat=5;s.events.push('fox-away');for(const sh of s.sheep)sh.panic=0;}return true;}
function step(s,dt){if(s.done)return;s.events=[];dt=clamp(dt,0,.04);s.time+=dt;s.target.x=clamp(s.target.x,65,1030);s.target.y=clamp(s.target.y,305,600);s.bark=Math.max(0,s.bark-dt);const dx=s.target.x-s.dog.x,dy=s.target.y-s.dog.y,d=Math.hypot(dx,dy),speed=310*dt;if(d>1){s.dog.x+=dx/d*Math.min(d,speed);s.dog.y+=dy/d*Math.min(d,speed);}s.dog.x=clamp(s.dog.x,65,1030);s.dog.y=clamp(s.dog.y,305,600);
const loose=s.sheep.filter(sh=>!sh.home),f=s.fox;
if(levels[s.level].fox&&loose.length){s.foxWait-=dt;if(!f.active&&s.foxWait<=0){f.active=true;f.retreat=0;f.x=s.random()<.5?60:780;f.y=305;s.events.push('fox-arrived');}if(f.active){if(f.retreat>0){f.retreat-=dt;f.x-=150*dt;f.y-=70*dt;if(f.x< -60||f.y<100){f.active=false;s.foxWait=12+s.random()*10;}}else{const nearest=loose.reduce((a,b)=>distance(f,a)<distance(f,b)?a:b),fd=distance(f,nearest),dd=distance(f,s.dog);if(dd<100){f.retreat=4;}else if(fd>1){const fs=(s.difficulty==='normal'?42:29)*dt;f.x+=(nearest.x-f.x)/fd*fs;f.y+=(nearest.y-f.y)/fd*fs;}}}}
for(const sh of loose){let vx=0,vy=0;const dd=distance(sh,s.dog);if(dd<155&&dd>1){const force=(1-dd/155)*120*(sh.type==='sleepy'?.72:1);vx+=(sh.x-s.dog.x)/dd*force;vy+=(sh.y-s.dog.y)/dd*force;}if(f.active&&!f.retreat&&distance(sh,f)<130){const fd=Math.max(1,distance(sh,f));vx+=(sh.x-f.x)/fd*50;vy+=(sh.y-f.y)/fd*50;sh.panic=1;}else sh.panic=Math.max(0,sh.panic-dt);
if(dd>180){vx+=Math.cos(s.time*.55+sh.phase)*(sh.type==='curious'?17:4);vy+=Math.sin(s.time*.4+sh.phase)*(sh.type==='curious'?12:3);}
for(const other of loose){if(sh===other)continue;const sd=distance(sh,other);if(sd>1&&sd<49){vx+=(sh.x-other.x)/sd*(49-sd)*1.7;vy+=(sh.y-other.y)/sd*(49-sd)*1.7;}else if(sd>85&&sd<190&&dd<200){vx+=(other.x-sh.x)/sd*6;vy+=(other.y-sh.y)/sd*6;}}
sh.x=clamp(sh.x+vx*dt,70,1005);sh.y=clamp(sh.y+vy*dt,330,580);
// The fence is solid except for its wide, visible entrance.
if(sh.x>855&&(sh.y<320||sh.y>480))sh.x=855;if(sh.x>880&&sh.y>=320&&sh.y<=480){sh.home=true;s.home++;sh.x=930+(s.home%3)*34;sh.y=310+Math.floor((s.home-1)/3)*70;s.events.push('home');}}
if(s.home===s.sheep.length){s.done=true;f.active=false;s.events.push('complete');}}
root.SheepRoundupEngine={levels,create,step,bark,distance,clamp};if(typeof module!=='undefined')module.exports=root.SheepRoundupEngine;
})(typeof window!=='undefined'?window:globalThis);
