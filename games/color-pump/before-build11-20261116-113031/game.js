(()=>{'use strict';
const $=id=>document.getElementById(id),canvas=$('play'),ctx=canvas.getContext('2d');
const W=440,H=720,KEY='color-pump-progress-v1',COLORS=['#29caff','#ff463c','#ffe22b','#9b6aff','#4be66d'];
const levels=[
 {name:'Color Stream',speed:105,length:2050,seed:11,rows:[['dots',0],['sides',0],['gate',0],['dots',0],['sides',0],['gate',0],['dots',0],['finish',0]]},
 {name:'Color Traffic',speed:118,length:4200,seed:22,rows:[['dots',0],['bluefield',0],['gate',1],['pushwall',0],['pinball',0],['lane',1],['bluefield',1],['pushwall',1],['sweep',0],['pinball',1],['gate',0],['pushwall',2],['bluefield',2],['finish',0]]},
 {name:'Color Cyclone',speed:125,length:5300,seed:33,rows:[['cyclone',0],['crossTraffic',0],['lightning',0],['cyclone',1],['crossTraffic',1],['lightning',1],['pinball',2],['cyclone',2],['crossTraffic',2],['lightning',2],['bluefield',1],['cyclone',3],['crossTraffic',3],['lightning',3],['finish',0]]},
 {name:'Color River',speed:128,length:6500,seed:44,rows:[['river',0],['river',1],['banks',0],['river',2],['dam',0],['banks',1],['river',3],['river',1],['dam',1],['banks',2],['river',0],['dam',2],['finish',0]]},
 {name:'Pinball Panic',speed:133,length:6700,seed:55,rows:[['bumpers',0],['pinball',2],['cannon',0],['bumpers',1],['cannon',1],['pinball',0],['bumpers',2],['cannon',2],['pinball',1],['bumpers',3],['cannon',3],['finish',0]]},
 {name:'Shifting Walls',speed:139,length:7100,seed:66,rows:[['sliders',0],['sweep',0],['sliders',1],['movingGate',0],['sliders',2],['movingGate',1],['bluefield',2],['sliders',3],['movingGate',2],['sliders',0],['movingGate',3],['finish',0]]},
 {name:'Orbit Alley',speed:143,length:7600,seed:77,rows:[['orbitAlley',0],['orbitAlley',1],['crossTraffic',2],['orbitAlley',2],['ringGate',0],['orbitAlley',3],['ringGate',1],['orbitAlley',4],['ringGate',2],['orbitAlley',5],['cyclone',2],['finish',0]]}
];
let progress={unlocked:1,times:Array(7).fill(null)};try{const p=JSON.parse(localStorage.getItem(KEY)||'null');if(p&&Array.isArray(p.times)){progress.unlocked=Math.max(1,Math.min(levels.length,Number(p.unlocked)||1));progress.times=Array.from({length:levels.length},(_,i)=>Number.isFinite(p.times[i])?p.times[i]:null);}}catch{}
let level=0,mode='ready',preview=false,player={x:220,y:550,size:21},objects=[],particles=[],travel=0,elapsed=0,drag=false,target=null,dragPointer=null,last=performance.now(),sound=true,audio=null,session=null,boardBusy=false,demoClock=0;
function save(){try{localStorage.setItem(KEY,JSON.stringify(progress));}catch{}}
function tone(freq=480,duration=.12){if(!sound)return;try{audio ||=new (window.AudioContext||window.webkitAudioContext)();const o=audio.createOscillator(),g=audio.createGain();o.type='triangle';o.frequency.value=freq;g.gain.setValueAtTime(.035,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+duration);}catch{}}
function fmt(ms){const t=Math.floor(ms/100);return `${Math.floor(t/600)}:${String(Math.floor(t/10)%60).padStart(2,'0')}.${t%10}`;}
function burst(x,y,color,count=18){for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,s=60+Math.random()*200;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.65,color});}}
function obstacle(type,x,y,size,color,extra={}){return {type,x,y,size,color,baseX:x,vx:0,vy:0,hit:false,...extra};}
function makeCourse(i){
 if(i>=3&&i<=6)return makeMazeCourse(i);
 const d=levels[i],out=[],space=d.length/(d.rows.length+1);
 d.rows.forEach(([kind,variant],index)=>{
  const y=-160-index*space;
  if(kind==='dots')for(const x of [95,165,275,345])out.push(obstacle('circle',x,y+(x%3)*19,16,0));
  if(kind==='sides'){
   for(const x of [43,75,365,397])out.push(obstacle('block',x,y,22,1));
   for(const x of [190,250])out.push(obstacle('circle',x,y-35,17,0));
  }
  if(kind==='gate'){
   const opening=variant?285:155;
   for(let x=20;x<420;x+=27){if(Math.abs(x-opening)<65)continue;out.push(obstacle('block',x,y,13,index%2?2:1));}
   out.push(obstacle('circle',opening,y-50,17,0));
  }
  if(kind==='sweep'){
   for(let x=42;x<420;x+=31){if(x>180&&x<270)continue;out.push(obstacle('block',x,y,14,1,{moving:true,phase:index*.8}));}
   for(const x of [197,243])out.push(obstacle('circle',x,y-44,15,0));
  }
  // A matching-color wall, bordered by dangerous red blocks. Students must push through blue.
  if(kind==='pushwall'){
   const center=[220,175,265][variant%3],halfWidth=variant===2?67:80;
   for(let x=14;x<=426;x+=27){
    const blue=Math.abs(x-center)<=halfWidth;
    for(const offset of [0,28])out.push(obstacle(blue?'circle':'block',x,y+offset,blue?12:13,blue?0:1));
   }
  }
  // Staggered traffic: broad readable lanes rather than random impossible clutter.
  if(kind==='lane'){
   const center=variant?315:125;
   for(let x=20;x<420;x+=27){if(Math.abs(x-center)<74)continue;out.push(obstacle('block',x,y,13,1));}
   for(const x of [center-25,center,center+25])out.push(obstacle('circle',x,y+31,12,0));
  }
  // Dense safe spheres create moving cover and useful projectiles.
  if(kind==='bluefield'){
   const centers=[220,145,295],center=centers[variant%3];
   for(let row=0;row<4;row++)for(let col=0;col<9;col++){
    const x=55+col*41+(row%2)*14;
    if(Math.abs(x-center)>155&&row===0)continue;
    out.push(obstacle('circle',x,y-row*32,13,0,{moving:row===3,phase:col*.32+index,drift:row===3?14:0}));
   }
   for(const x of [25,415])for(const dy of [0,-30,-60])out.push(obstacle('block',x,y+dy,12,1));
  }
  // A pinball-like formation: safe blue spheres push dangerous colors aside.
  if(kind==='pinball'){
   const center=[220,165,275][variant%3];
   for(let row=0;row<5;row++)for(let col=0;col<7;col++){
    const x=center+(col-3)*34+(row%2)*12;
    if(x<35||x>W-35)continue;
    out.push(obstacle('circle',x,y-row*32,12,0,{moving:row===0||row===4,phase:index+col*.4,drift:12}));
   }
   for(const side of [-1,1])for(let row=0;row<3;row++){
    const x=center+side*(135+row*18);
    if(x>25&&x<W-25)out.push(obstacle('circle',x,y-row*43,14,1,{vx:0,vy:0}));
   }
  }
  // Level 3: rotating clusters with broad lanes and dense blue cover.
  if(kind==='cyclone'){
   const center=[205,250,175,220][variant%4];
   for(let ring=0;ring<3;ring++){
    const count=ring===0?9:ring===1?15:20;
    for(let n=0;n<count;n++){
     const theta=n*Math.PI*2/count+ring*.43;
     const radius=27+ring*43;
     const x=center+Math.cos(theta)*radius,yy=y+Math.sin(theta)*radius;
     if(x<38||x>W-38)continue;
     out.push(obstacle('circle',x,yy,11,0,{orbit:true,orbitX:center,orbitY:y,orbitRadius:radius,orbitAngle:theta,orbitSpeed:(ring%2?-.47:.52),phase:variant*.4}));
    }
   }
   // Colored flank obstacles: never close the entire central lane.
   for(const side of [42,398])for(const dy of [-45,0,45])out.push(obstacle('circle',side,y+dy,13,variant%2?4:1,{moving:true,phase:dy*.01,drift:10}));
  }
  // Alternating horizontal traffic: green hazards and a safe blue screen.
  if(kind==='crossTraffic'){
   const lane=variant%2===0?155:285;
   for(let row=0;row<2;row++)for(let col=0;col<5;col++){
    const x=lane+(col-2)*27;
    out.push(obstacle('circle',x,y-row*29,11,0,{moving:true,phase:col*.65+variant,drift:16}));
   }
   for(const side of [50,390])for(let k=0;k<3;k++){
    out.push(obstacle('circle',side+(side===50?1:-1)*k*27,y-k*33,13,4,{moving:true,phase:k+variant,drift:20}));
   }
   for(const x of [95,345])out.push(obstacle('circle',x,y-115,12,0));
  }
  // Yellow zigzag gates, each with a wide alternating safe blue opening.
  if(kind==='lightning'){
   for(let row=0;row<3;row++){
    const center=((row+variant)%2===0)?125:315;
    const yy=y-row*64;
    for(let x=22;x<420;x+=27){
     if(Math.abs(x-center)<68){out.push(obstacle('circle',x,yy,11,0));continue;}
     out.push(obstacle('block',x,yy,12,row===1?4:2));
    }
   }
  }
  // Color River: staggered moving streams with open banks.
  if(kind==='river'){
   const side=variant%2===0?-1:1;
   for(let row=0;row<5;row++)for(let col=0;col<7;col++){
    const x=220+side*(row-2)*25+(col-3)*28;
    if(x>32&&x<W-32)out.push(obstacle('circle',x,y-row*28+col*7,11,0,{moving:true,phase:col*.42+row*.5,drift:10}));
   }
   for(const edge of [25,415])for(let n=0;n<3;n++)out.push(obstacle('block',edge,y-n*42,13,(n+variant)%2?4:1));
  }
  if(kind==='banks'){
   const opening=[135,300,220][variant%3];
   for(let row=0;row<3;row++)for(let x=24;x<420;x+=30){
    if(Math.abs(x-opening)<85)out.push(obstacle('circle',x,y-row*33,11,0));
    else if(row!==1)out.push(obstacle('block',x,y-row*33,12,row===0?4:2));
   }
  }
  if(kind==='dam'){
   const center=[210,135,300][variant%3];
   for(let row=0;row<5;row++)for(let x=35;x<420;x+=27){
    const blue=Math.abs(x-center)<105;
    out.push(obstacle(blue?'circle':'block',x+(row%2)*8,y-row*26,blue?11:12,blue?0:row%2?4:1));
   }
  }
  // Pinball Panic: triangular bumper fields and launchable blue ammunition.
  if(kind==='bumpers'){
   const center=[220,165,275,220][variant%4];
   for(let row=0;row<5;row++)for(let col=0;col<=row+2;col++){
    const x=center+(col-(row+2)/2)*36;
    if(x>30&&x<410)out.push(obstacle('circle',x,y-row*38,12,0,{vx:(col-(row+2)/2)*5}));
   }
   for(const x of [45,395])out.push(obstacle('circle',x,y-75,19,variant%2?2:4));
  }
  if(kind==='cannon'){
   const side=variant%2===0?1:-1,center=220+side*50;
   for(let row=0;row<4;row++)for(let col=0;col<5;col++)out.push(obstacle('circle',center+(col-2)*29,y-row*30,12,0,{vx:side*(12+row*4)}));
   for(let row=0;row<3;row++)out.push(obstacle('circle',center+side*(115+row*18),y-row*40,14,1+((row+variant)%4)));
  }
  // Shifting Walls: horizontally oscillating gates, not fixed shelves.
  if(kind==='sliders'||kind==='movingGate'){
   const center=[145,290,215,160][variant%4];
   const rows=kind==='sliders'?3:4;
   for(let row=0;row<rows;row++){
    const yy=y-row*(kind==='sliders'?55:47),gapCenter=row%2?W-center:center;
    for(let x=25;x<420;x+=29){
     const safe=Math.abs(x-gapCenter)<(kind==='sliders'?80:72);
     out.push(obstacle(safe?'circle':'block',x,yy,safe?11:12,safe?0:(row+variant)%2?2:4,{moving:true,phase:variant+row*.8,drift:kind==='sliders'?20:26}));
    }
   }
  }
  // Orbit Alley: separated orbiting groups and staggered safe gaps.
  if(kind==='orbitAlley'||kind==='ringGate'){
   const centers=kind==='ringGate'?[125,315]:variant%2?[125,305]:[170,275];
   for(let c=0;c<centers.length;c++){
    const cx=centers[c],cy=y-c*58;
    for(let n=0;n<12;n++){
     const theta=n*Math.PI/6;
     out.push(obstacle('circle',cx+Math.cos(theta)*47,cy+Math.sin(theta)*47,11,0,{orbit:true,orbitX:cx,orbitY:cy,orbitRadius:47,orbitAngle:theta,orbitSpeed:c%2?-.65:.7}));
    }
   }
   for(const x of [25,415])for(let row=0;row<3;row++)out.push(obstacle('block',x,y-row*49,12,(row+variant)%2?1:2));
  }
  if(kind==='finish')out.push(obstacle('finish',220,y,1,2));
 });
 return out;
}

// Build 7: stationary scrolling maze obstacles. Only marked bonus balls move.
// Each stage has a player-width safe corridor; blue gates are pushable, not hazards.
function makeMazeCourse(i){
 const out=[],d=levels[i],stageCount=i===3?17:i===4?19:i===5?20:22;
 const spacing=i===3?255:i===4?260:i===5?275:280;
 const routes={
  3:[220,220,170,170,255,290,290,215,150,150,225,290,235,160,170,270,220],
  4:[220,260,260,190,155,215,290,275,200,150,190,275,290,220,160,185,270,240,220],
  5:[220,170,170,260,280,220,160,270,260,180,155,260,280,200,155,220,280,230,180,220],
  6:[220,270,230,170,180,270,170,220,285,235,165,275,220,165,220,280,175,220,280,175,220,220]
 };
 const route=routes[i];
 function hazard(x,y,size,color=1,type='block',extra={}){
  if(x>=size+16&&x<=W-size-16)out.push(obstacle(type,x,y,size,color,extra));
 }
 for(let k=0;k<stageCount;k++){
  const y=-190-k*spacing,center=route[k],prev=route[Math.max(0,k-1)];
  const color=[1,4,2,3][(k+i)%4];
  if(i===3){
   // River: two readable banks create a left/right winding route.
   // Two-row gates are close enough to demand steering, but never pixel-perfect.
   const gap=118;
   for(let row=0;row<2;row++){
    const yy=y-row*39,mid=row?center*.78+prev*.22:center;
    for(let x=27;x<=413;x+=27){if(Math.abs(x-mid)<gap/2+13)continue;
     hazard(x,yy,12,row?([4,2,1][k%3]):color,k%4===0?'circle':'block');}
   }
   // A pushable blue plug occasionally occupies the passage.
   if(k>0&&k%4===2)for(let row=0;row<2;row++)for(let n=-2;n<=2;n++){
    out.push(obstacle('circle',center+n*22,y-93-row*23,10,0));
   }
   if(k===7||k===13)out.push(obstacle('circle',center+38,y-142,15,0,{moving:true,phase:k,drift:10}));
  }else if(i===4){
   // Pinball Panic: staggered diagonal bumpers and pockets, NOT horizontal gates.
   // A clear winding lane follows route[]; blue ammunition can knock colored balls aside.
   for(const side of [-1,1]){
    const spread=80+(k%3)*8;
    const x=center+side*spread;
    for(let n=0;n<3;n++){
     const bx=x+side*n*20,by=y-n*39;
     hazard(bx,by,15,n===1?4:color,'circle');
    }
    if(k%2===0){
     hazard(x+side*20,y-127,17,2,'circle');
    }
   }
   // A few angled pinball bumpers guard the edges of the safe route.
   if(k%3===1)for(const side of [-1,1])for(let n=0;n<3;n++){
    hazard(center+side*(108+n*23),y-72-n*24,12,side===1?1:4,'block',{angle:side*.35});
   }
   // Dense but pushable blue ammunition in selected pockets.
   if(k%3===0)for(let row=0;row<3;row++)for(let n=-2;n<=2;n++){
    const x=center+n*24+(row%2)*10;
    if(x>28&&x<W-28)out.push(obstacle('circle',x,y-142-row*23,10,0));
   }
   if(k===6||k===14)out.push(obstacle('circle',center+45,y-185,16,0,{moving:true,phase:k,drift:11}));
  }else{
   // Levels 6/7 retain moving-gate identity; slightly closer but fair gaps.
   const gap=118;
   for(let row=0;row<2;row++){
    const yy=y-row*42,mid=row?center*.75+prev*.25:center;
    for(let x=25;x<=415;x+=28){if(Math.abs(x-mid)<gap/2+14)continue;
     hazard(x,yy,12,row?2:color,k%3===0?'circle':'block');}
   }
   if(k>0&&k%3===1)for(let row=0;row<2;row++)for(let n=-2;n<=2;n++){
    out.push(obstacle('circle',center+n*22,y-98-row*23,10,0));
   }
   if(k>3&&k%7===5)out.push(obstacle('circle',center+40,y-155,15,0,{moving:true,phase:k,drift:12}));
  }
 }
 // Finish appears shortly after the final formation, not hundreds of empty pixels later.
 const finishY=-190-(stageCount-1)*spacing-180;
 out.push(obstacle('finish',220,finishY,1,2));
 d.length=-finishY+550;
 return out;
}

function dialog(primary,fn,secondary,other){$('overlay').hidden=false;$('primary').textContent=primary;$('primary').onclick=fn;$('demo').hidden=!secondary;if(secondary){$('demo').textContent=secondary;$('demo').onclick=other;}}
function setup(i,teacher=false){level=i;preview=teacher;mode='ready';player={x:220,y:550,size:21};objects=makeCourse(i);particles=[];travel=0;elapsed=0;drag=false;target=null;demoClock=0;$('levelsPanel').hidden=true;$('level').textContent=`Level ${i+1} / ${levels.length}`;$('headline').textContent=`Level ${i+1} — ${levels[i].name}`;$('instructions').textContent=teacher?'Teacher preview: no scores or progress saved.':'Click and HOLD the blue square. Steer as the course scrolls toward you. Blue is safe to push; avoid red, yellow, green, and purple.';$('progress').textContent='0% through course';dialog('Start Playing',()=>{mode='playing';$('overlay').hidden=true;},'Show Me',()=>{preview=true;mode='demo';$('overlay').hidden=true;});}
function fail(){if(mode!=='playing')return;mode='failed';release();tone(170,.3);burst(player.x,player.y,'#ff4b65',40);$('headline').textContent='Color Crash!';$('instructions').textContent='Avoid different colors. Try steering earlier!';dialog('Try Again',()=>setup(level,preview),'Levels',showLevels);}
function win(){if(mode!=='playing')return;mode='won';release();tone(850,.3);burst(player.x,player.y,'#ffe22b',65);const ms=Math.max(100,Math.round(elapsed));if(!preview){if(progress.times[level]===null||ms<progress.times[level])progress.times[level]=ms;progress.unlocked=Math.max(progress.unlocked,Math.min(levels.length,level+2));save();submit(ms);} $('headline').textContent='🌟 Course Complete!';$('instructions').textContent=`Time: ${fmt(ms)}${preview?' — demonstration, not scored.':''}`;dialog(level===levels.length-1?'Choose Levels':'Next Level',()=>level===levels.length-1?showLevels():setup(level+1,preview),'Play Again',()=>setup(level,preview));}
function intersects(o){const dx=Math.abs(player.x-o.x),dy=Math.abs(player.y-o.y);if(o.type==='circle'){const cx=Math.max(player.x-player.size/2,Math.min(o.x,player.x+player.size/2)),cy=Math.max(player.y-player.size/2,Math.min(o.y,player.y+player.size/2));return Math.hypot(cx-o.x,cy-o.y)<o.size;}return dx<player.size/2+o.size&&dy<player.size/2+o.size;}
function collide(){for(const o of objects){if(o.hit||o.type==='finish'||o.y<-45||o.y>H+45)continue;if(!intersects(o))continue;if(o.color!==0){fail();return;}const dx=o.x-player.x,dy=o.y-player.y,d=Math.max(1,Math.hypot(dx,dy));o.vx+=(dx/d)*145;o.vy+=(dy/d)*120;o.x=Math.max(o.size+8,Math.min(W-o.size-8,o.x+dx/d*2));o.y+=dy/d*2;if(Math.random()<.09)burst(o.x,o.y,COLORS[0],2);}}
// Blue-to-color impacts are safe. Only direct player contact with a hazard fails.
function objectCollisions(){
 const visible=objects.filter(o=>o.type!=='finish'&&o.y>-65&&o.y<H+65);
 for(let i=0;i<visible.length;i++){
  const a=visible[i];if(a.type!=='circle'||a.color!==0)continue;
  for(let j=0;j<visible.length;j++){
   if(i===j)continue;
   const b=visible[j],dx=b.x-a.x,dy=b.y-a.y;
   const ra=a.size,rb=b.type==='circle'?b.size:b.size*1.15;
   const dist=Math.hypot(dx,dy),limit=ra+rb;
   if(dist>=limit||dist<.001)continue;
   const nx=dx/dist,ny=dy/dist,overlap=limit-dist;
   // Safe blue pushes red/yellow/purple shapes without triggering player failure.
   const movable=b.type==='circle';
   a.x-=nx*overlap*(movable?.45:.7);a.y-=ny*overlap*(movable?.45:.7);
   if(movable){b.x+=nx*overlap*.55;b.y+=ny*overlap*.55;}
   const relative=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
   const force=Math.max(20,relative*.45);
   b.vx+=nx*force;b.vy+=ny*force;
   a.vx-=nx*force*.3;a.vy-=ny*force*.3;
   if(b.color!==0&&Math.random()<.015)burst(b.x,b.y,COLORS[0],3);
  }
  a.x=Math.max(a.size+8,Math.min(W-a.size-8,a.x));
 }
}
function moveTo(x,y){const dx=x-player.x,dy=y-player.y,steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/3));for(let k=0;k<steps;k++){player.x=Math.max(21,Math.min(W-21,player.x+dx/steps));player.y=Math.max(65,Math.min(H-32,player.y+dy/steps));collide();if(mode==='failed')return;}}
function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
function frozen(){return document.body.classList.contains('student-screen-frozen')||document.getElementById('studentFreezeOverlay')?.hidden===false;}
canvas.addEventListener('pointerdown',e=>{if(mode!=='playing'||frozen()||e.button!==0)return;const p=point(e);if(Math.hypot(p.x-player.x,p.y-player.y)>40)return;e.preventDefault();drag=true;dragPointer=e.pointerId;target=p;canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!drag||dragPointer!==e.pointerId||mode!=='playing')return;e.preventDefault();target=point(e);});
function release(){drag=false;target=null;dragPointer=null;}canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);window.addEventListener('blur',release);document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
function showLevels(){release();mode='ready';$('overlay').hidden=true;$('levelsPanel').hidden=false;const grid=$('levelButtons');grid.replaceChildren();levels.forEach((d,i)=>{const b=document.createElement('button');b.textContent=`${i+1} · ${d.name}`;b.disabled=i>=progress.unlocked;b.onclick=()=>setup(i);grid.append(b);});}
$('choose').onclick=showLevels;$('closeLevels').onclick=()=>setup(level,preview);$('pause').onclick=()=>{if(mode==='playing'){mode='paused';release();$('headline').textContent='Paused';$('instructions').textContent='The course is stopped. Resume when ready.';dialog('Resume',()=>{mode='playing';$('overlay').hidden=true;},'Restart',()=>setup(level,preview));}};$('sound').onclick=()=>{sound=!sound;$('sound').textContent=sound?'🔊 Sound':'🔇 Muted';};
window.trackpadTeacherSkipAdapter={advance(){if(level>=levels.length-1)return false;setup(level+1,true);return true;}};
function draw(now){ctx.clearRect(0,0,W,H);const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#180c29');g.addColorStop(1,'#270e36');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.strokeStyle='#ffffff0b';ctx.lineWidth=1;for(let x=0;x<W;x+=36){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}for(let y=travel%48;y<H;y+=48){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
 ctx.fillStyle='#ffe12d';for(const x of [6,W-18])for(let y=travel%34-34;y<H;y+=34){ctx.fillRect(x,y,12,22);}for(const o of objects){if(o.y<-45||o.y>H+45)continue;if(o.type==='finish'){ctx.strokeStyle='#ffe22b';ctx.lineWidth=5;ctx.setLineDash([10,9]);ctx.beginPath();ctx.moveTo(16,o.y);ctx.lineTo(W-16,o.y);ctx.stroke();ctx.setLineDash([]);continue;}ctx.save();ctx.shadowColor=COLORS[o.color];ctx.shadowBlur=12;ctx.fillStyle=COLORS[o.color];if(o.type==='circle'){ctx.beginPath();ctx.arc(o.x,o.y,o.size,0,Math.PI*2);ctx.fill();}else{ctx.translate(o.x,o.y);ctx.rotate(o.angle||0);ctx.fillRect(-o.size,-o.size,o.size*2,o.size*2);}ctx.restore();}
 for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/.65);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;ctx.save();ctx.translate(player.x,player.y);ctx.shadowColor='#29caff';ctx.shadowBlur=22;ctx.fillStyle='#29caff';ctx.fillRect(-11,-11,22,22);ctx.shadowBlur=0;ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.strokeRect(-11,-11,22,22);ctx.restore();if(drag){ctx.strokeStyle='#ffffff77';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(player.x,player.y,21,0,Math.PI*2);ctx.stroke();}ctx.fillStyle='#ffffffaa';ctx.font='bold 13px system-ui';ctx.textAlign='center';ctx.fillText('HOLD + DRAG TO STEER',W/2,H-13);}
function frame(now){const dt=Math.min(.04,(now-last)/1000);last=now;const active=(mode==='playing'||mode==='demo')&&!frozen();if(active){if(mode==='playing')elapsed+=dt*1000;else demoClock+=dt;const speed=levels[level].speed;const steps=Math.max(1,Math.ceil(speed*dt/3));for(let i=0;i<steps;i++){const amount=speed*dt/steps;travel+=amount;for(const o of objects){o.y+=amount+o.vy*dt/steps;o.x+=o.vx*dt/steps;if(o.orbit){o.orbitY+=amount;o.orbitAngle+=o.orbitSpeed*dt/steps;const tx=o.orbitX+Math.cos(o.orbitAngle)*o.orbitRadius,ty=o.orbitY+Math.sin(o.orbitAngle)*o.orbitRadius;o.x+=(tx-o.x)*.22;o.y+=(ty-o.y)*.22;}o.vx*=.992;o.vy*=.985;if(o.moving){o.x+=Math.sin(travel/95+o.phase)*(o.drift||22)*dt/steps*1.7;}}if(mode==='demo'){const desired=220+Math.sin(demoClock*.8)*42;player.x+=(desired-player.x)*.04;}else if(drag&&target){const dx=target.x-player.x,dy=target.y-player.y,d=Math.hypot(dx,dy);const max=420*dt/steps;if(d>1)moveTo(player.x+dx*Math.min(1,max/d),player.y+dy*Math.min(1,max/d));}objectCollisions();collide();if(mode==='failed')break;}if(travel>=levels[level].length){if(mode==='demo')setup(level,true);else if(mode==='playing')win();}}
 for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;}particles=particles.filter(p=>p.life>0);$('timer').textContent=fmt(elapsed);$('progress').textContent=`${Math.min(100,Math.floor(travel/levels[level].length*100))}% through course`;draw(now);requestAnimationFrame(frame);}requestAnimationFrame(frame);
let busy=false;async function refreshBoard(){if(busy)return;busy=true;try{const response=await fetch('/api/game-scores?game=color-pump',{cache:'no-store'});if(!response.ok)return;const d=await response.json();session=d.classSession;$('board').hidden=!d.show;const ol=$('board').querySelector('ol');ol.replaceChildren();for(let i=0;i<3;i++){const li=document.createElement('li'),s=d.scores?.[i];li.textContent=s?`${i+1}. ${s.name||'Player'} — ${Math.floor(s.score/100000000)} levels · ${fmt(99999999-(s.score%100000000))}`:`${i+1}. —`;ol.append(li);}}catch{}finally{busy=false;}}
async function submit(ms){try{if(!session)await refreshBoard();if(!session)return;const studentId=window.trackpadStudentProfile?.getStudentId?.()||localStorage.getItem('color-pump-id')||crypto.randomUUID();localStorage.setItem('color-pump-id',studentId);const name=(window.trackpadStudentProfile?.getName?.()||localStorage.getItem('moving-sound-student-name-v1')||'Player').slice(0,40);const count=progress.times.filter(x=>Number.isFinite(x)).length,total=progress.times.reduce((a,x)=>a+(Number.isFinite(x)?x:0),0);const score=count*100000000+Math.max(1,99999999-Math.min(99999998,total));await fetch('/api/game-scores?game=color-pump',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({classSession:session,studentId,name,runId:crypto.randomUUID(),score})});refreshBoard();}catch{}}
refreshBoard();setInterval(refreshBoard,15000);setup(0);
})();
