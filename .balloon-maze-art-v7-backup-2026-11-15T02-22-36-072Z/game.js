(()=>{'use strict';
const $=id=>document.getElementById(id),canvas=$('game'),ctx=canvas.getContext('2d'),TAU=Math.PI*2,N=30,KEY='balloon-maze-progress-v1',C=360;
const frozen=()=>document.body.classList.contains('student-screen-frozen')||$('studentFreezeOverlay')?.hidden===false;
let progress={times:Array(N).fill(null)};try{const p=JSON.parse(localStorage.getItem(KEY));if(Array.isArray(p?.times))progress.times=Array.from({length:N},(_,i)=>Number.isFinite(p.times[i])&&p.times[i]>0?p.times[i]:null)}catch{}
let level=0,mode='levels',preview=false,angle=0,ball,balloons=[],vertices=[],barriers=[],paint=[],sparks=[],elapsed=0,last=0,drag=null,sound=true,globalSound=true,audio=null,primary=null,secondary=null,demoTime=0,previousFrozen=false;
const palettes=['#f8d84d','#ff5c75','#e84aa9','#8ce259','#60d7e6','#a18cff','#ff9e54'];
const completed=()=>progress.times.filter(x=>x!==null).length;
const unlocked=()=>Math.min(N,Math.max(0,...progress.times.map((v,i)=>v!==null?i+1:0))+1);
function randGen(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function tone(f=500){if(!sound||!globalSound||frozen()||document.hidden)return;try{audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime;o.type='triangle';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*.65,t+.11);g.gain.setValueAtTime(.065,t);g.gain.exponentialRampToValueAtTime(.001,t+.14);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.15);}catch{}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(progress));}catch{}}
function shape(i){
 const basic=[
 [[-255,-158],[255,-158],[255,158],[-255,158]],
 [[-205,-225],[205,-225],[205,225],[-205,225]],
 [[-242,-198],[242,-198],[242,198],[-242,198]],
 [[-250,-190],[250,-190],[250,190],[-250,190]],
 [[-245,-205],[245,-205],[245,205],[-245,205]],
 [[-230,-215],[230,-215],[230,215],[-230,215]],
 [[-250,-130],[-125,-220],[125,-220],[250,-130],[250,130],[125,220],[-125,220],[-250,130]],
 [[-245,-215],[245,-215],[245,215],[-245,215]],
 [[-240,-195],[240,-195],[240,195],[-240,195]],
 [[-245,-210],[245,-210],[245,210],[-245,210]]
 ];
 if(i<10)return basic[i].map(([x,y])=>({x,y}));
 const sides=5+(i%6),radius=242+(i%3)*4,phase=-Math.PI/2+(i%4)*.09;
 return Array.from({length:sides},(_,k)=>({x:radius*Math.cos(phase+k*TAU/sides),y:radius*Math.sin(phase+k*TAU/sides)}));
}
function polygonEdges(){const area=vertices.reduce((sum,a,i)=>{const b=vertices[(i+1)%vertices.length];return sum+a.x*b.y-b.x*a.y;},0);const sign=area>=0?1:-1;return vertices.map((a,i)=>({a,b:vertices[(i+1)%vertices.length],boundary:true,sign}));}
function innerEdges(){return barriers.map(v=>({a:{x:v.x1,y:v.y1},b:{x:v.x2,y:v.y2},boundary:false}));}
function inside(x,y,r=0){for(const e of polygonEdges()){const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,len=Math.hypot(dx,dy),nx=-dy/len*e.sign,ny=dx/len*e.sign;if((x-e.a.x)*nx+(y-e.a.y)*ny<r+4)return false;}return true;}
function distSegment(x,y,e){const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y,len2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((x-e.a.x)*dx+(y-e.a.y)*dy)/len2)),px=e.a.x+t*dx,py=e.a.y+t*dy;return Math.hypot(x-px,y-py);}
function buildBarriers(i){ /* BALLOON_ARCADE_V6 */
 const plans=[[],[[-105,0,105,0]],[[-160,-50,105,-50]],[[-165,-35,95,-35],[55,-145,55,-75]],[[-165,-85,95,-85],[-90,85,165,85]],[[-75,-145,-75,80],[75,-75,75,145]],[[-145,-65,65,-65],[-65,75,145,75]],[[-165,-115,75,-115],[-75,0,165,0],[-165,115,75,115]],[[-125,-95,125,-95],[-125,95,125,95],[0,-160,0,-120]],[[-135,-125,75,-125],[-75,-10,135,-10],[-135,105,75,105]],[[-140,-65,-30,75],[40,-95,140,35]],[[-130,-120,70,-120],[70,-120,70,65],[-130,65,-25,65]],[[-115,-120,-115,70],[-115,70,90,70],[90,-40,90,70]],[[-140,-90,40,-90],[40,-90,140,20],[-85,75,85,75]],[[-120,-100,120,-100],[0,-100,0,80],[-120,80,-30,80]],[[-130,-90,-15,-90],[-15,-90,-15,80],[40,10,135,10]],[[-135,-115,65,-115],[-65,-15,135,-15],[-135,85,65,85],[65,85,65,135]],[[-145,-75,-35,35],[-35,35,80,35],[80,35,145,-35]],[[-120,-130,-120,45],[-120,45,50,45],[50,-55,50,120]],[[-145,-90,0,-90],[0,-90,0,20],[0,20,140,20],[-100,100,75,100]],[[-145,-120,75,-120],[75,-120,75,-30],[-75,-20,135,-20],[-135,90,70,90]],[[-135,-95,-45,-5],[-45,-5,55,-5],[55,-5,135,75],[-105,105,55,105]],[[-125,-125,100,-125],[-100,-40,125,-40],[-125,45,100,45],[-100,125,125,125]],[[-130,-120,-130,35],[-130,35,15,35],[15,-95,15,110],[15,110,125,110]],[[-130,-100,40,-100],[40,-100,105,-35],[-100,15,75,15],[75,15,130,85]],[[-120,-125,110,-125],[-120,-25,45,-25],[45,-25,45,95],[-115,95,115,95]],[[-135,-100,-35,-100],[-35,-100,-35,45],[35,-45,135,-45],[-130,95,25,95]],[[-140,-115,80,-115],[-80,-40,140,-40],[-140,35,80,35],[-80,110,140,110]],[[-125,-125,10,-125],[10,-125,10,-30],[10,-30,125,-30],[-125,55,25,55],[25,55,25,125]],[[-130,-125,90,-125],[-90,-65,130,-65],[-130,0,90,0],[-90,65,130,65],[-130,125,90,125]]];
 return plans[i].map(([x1,y1,x2,y2])=>({x1,y1,x2,y2}));
}
function spawn(i){const rnd=randGen(9017+i*19231),count=Math.min(84,18+i*2+Math.floor(i/3)*2),out=[];let tries=0;const edges=innerEdges();while(out.length<count&&tries++<12000){const r=11+Math.floor(rnd()*3)*3,x=(rnd()-.5)*490,y=(rnd()-.5)*(i<4?310:480);if(!inside(x,y,r+4)||edges.some(e=>distSegment(x,y,e)<r+12)||Math.hypot(x-205,y+112)<45||out.some(b=>Math.hypot(x-b.x,y-b.y)<r+b.r+2))continue;out.push({x,y,vx:0,vy:0,r,color:palettes[Math.floor(i/4)%palettes.length],hit:false});}return out;}
function makeBall(){ball={x:0,y:0,vx:0,vy:0,r:12};const starts=[{x:205,y:-112},{x:185,y:-80},{x:0,y:0},{x:-185,y:-95}];for(const p of starts){if(inside(p.x,p.y,ball.r+6)&&innerEdges().every(e=>distSegment(p.x,p.y,e)>ball.r+12)){ball.x=p.x;ball.y=p.y;break;}}}
window.balloonMazeLayoutInfo=(i)=>({vertices:shape(i),barriers:buildBarriers(i)});
function setup(i,teacher=false){level=i;preview=teacher;angle=0;elapsed=0;demoTime=0;vertices=shape(i);barriers=buildBarriers(i);balloons=spawn(i);makeBall();paint=[];sparks=[];drag=null;mode='ready';$('levelPanel').hidden=true;$('heading').textContent=`Level ${i+1}`;$('message').textContent=teacher?'Teacher preview: no scores or progress will be saved.':`Rotate the box! The white ball pops the ${balloons.length} rolling paint balloons.`;dialog('Start level',()=>{mode='playing';$('overlay').hidden=true;},'Show me',()=>{mode='demo';demoTime=0;$('overlay').hidden=true;});hud();}
function dialog(label,fn,label2,fn2){primary=fn;secondary=fn2;$('primary').textContent=label;$('secondary').textContent=label2||'';$('secondary').hidden=!label2;$('overlay').hidden=false;}
function levels(){mode='levels';drag=null;$('overlay').hidden=true;$('levelPanel').hidden=false;const grid=$('grid');grid.replaceChildren();for(let i=0;i<N;i++){const b=document.createElement('button');b.textContent=`${i+1}${progress.times[i]!==null?' ✓':''}`;b.disabled=i>=unlocked();b.onclick=()=>setup(i);grid.append(b);}$('levelLabel').textContent=`${completed()} / 30 complete`;}
function fmt(t){return `${Math.floor(t/60)}:${(t%60).toFixed(1).padStart(4,'0')}`;}
function hud(){$('levelLabel').textContent=`Level ${level+1} / 30`;$('timeLabel').textContent=fmt(elapsed);const n=balloons.filter(b=>!b.hit).length;$('balloonLabel').textContent=`${n} balloon${n===1?'':'s'} left`;}
function finish(){mode='won';drag=null;tone(1000);if(!preview){const ms=Math.max(1,Math.round(elapsed*1000));if(progress.times[level]===null||ms<progress.times[level])progress.times[level]=ms;save();try{window.gameResultsStore?.saveResult({gameName:'Balloon Maze',studentName:localStorage.getItem('moving-sound-student-name-v1')||'Student',levelCompleted:level+1,playedAtMs:Date.now()}).catch(()=>{});}catch{}}$('heading').textContent='🎉 All Balloons Popped!';$('message').textContent=`Time: ${fmt(elapsed)}${preview?' — teacher preview, not saved.':''}`;dialog(level===29?'Levels':'Next level',()=>level===29?levels():setup(level+1,preview),'Play again',()=>setup(level,preview));}
// The world is simulated in unrotated container coordinates. Gravity is rotated into it.
// Every body, including balloons, receives identical gravity, wall and body collisions.
function resolveWalls(body,edges){
  for(let pass=0;pass<3;pass++){
    for(const e of edges){
      const dx=e.b.x-e.a.x;
      const dy=e.b.y-e.a.y;
      const len=Math.hypot(dx,dy);
      if(len<0.00001)continue;

      if(e.boundary){
        let nx=-dy/len;
        let ny=dx/len;

        const mx=(e.a.x+e.b.x)/2;
        const my=(e.a.y+e.b.y)/2;

        if((-mx)*nx+(-my)*ny<0){
          nx=-nx;
          ny=-ny;
        }

        const distance=(body.x-e.a.x)*nx+
                       (body.y-e.a.y)*ny;
        const minimum=body.r+5;

        if(distance<minimum){
          body.x+=nx*(minimum-distance);
          body.y+=ny*(minimum-distance);

          const velocity=body.vx*nx+body.vy*ny;

          if(velocity<0){
            body.vx-=1.18*velocity*nx;
            body.vy-=1.18*velocity*ny;
          }
        }
      }else{
        const lengthSquared=dx*dx+dy*dy;
        const t=Math.max(0,Math.min(1,
          ((body.x-e.a.x)*dx+(body.y-e.a.y)*dy)/
          lengthSquared
        ));

        const px=e.a.x+t*dx;
        const py=e.a.y+t*dy;
        const ox=body.x-px;
        const oy=body.y-py;
        const distance=Math.hypot(ox,oy);
        const minimum=body.r+7;

        if(distance<minimum){
          const nx=distance>0.0001?ox/distance:-dy/len;
          const ny=distance>0.0001?oy/distance:dx/len;

          body.x+=nx*(minimum-distance);
          body.y+=ny*(minimum-distance);

          const velocity=body.vx*nx+body.vy*ny;

          if(velocity<0){
            body.vx-=1.15*velocity*nx;
            body.vy-=1.15*velocity*ny;
          }
        }
      }
    }
  }
}
function pair(a,b){const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),min=a.r+b.r;if(d>=min)return false;const nx=d>.00001?dx/d:1,ny=d>.00001?dy/d:0,overlap=min-d,ma=a===ball?1:1.7,mb=b===ball?1:1.7,share=ma+mb;a.x-=nx*overlap*mb/share;b.x+=nx*overlap*ma/share;a.y-=ny*overlap*mb/share;b.y+=ny*overlap*ma/share;const rv=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;if(rv<0){const impulse=-(1+.35)*rv/(1/ma+1/mb);a.vx-=impulse*nx/ma;a.vy-=impulse*ny/ma;b.vx+=impulse*nx/mb;b.vy+=impulse*ny/mb;}return true;}
function splat(b){paint.push({x:b.x,y:b.y,r:b.r*1.5,color:b.color,seed:(b.x*23+b.y*7+level*19)|0});if(paint.length>160)paint.shift();for(let k=0;k<12;k++){const a=k*TAU/12,sp=35+Math.random()*130;sparks.push({x:b.x,y:b.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:.4,color:b.color});}tone(350+Math.random()*380);}
function physics(dt){const steps=Math.max(1,Math.ceil(dt/.007)),h=dt/steps,edges=[...polygonEdges(),...innerEdges()],gx=Math.sin(angle)*510,gy=Math.cos(angle)*510;for(let s=0;s<steps;s++){const bodies=[ball,...balloons.filter(b=>!b.hit)];for(const b of bodies){b.vx=(b.vx+gx*h)*Math.exp(-.9*h);b.vy=(b.vy+gy*h)*Math.exp(-.9*h);const speed=Math.hypot(b.vx,b.vy);if(speed>470){b.vx*=470/speed;b.vy*=470/speed;}b.x+=b.vx*h;b.y+=b.vy*h;resolveWalls(b,edges);}for(let pass=0;pass<2;pass++){for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){const a=bodies[i],b=bodies[j];if(b.hit)continue;if(Math.abs(a.x-b.x)>a.r+b.r||Math.abs(a.y-b.y)>a.r+b.r)continue;if(a===ball&&Math.hypot(a.x-b.x,a.y-b.y)<a.r+b.r){b.hit=true;splat(b);continue;}pair(a,b);}for(const b of bodies)if(!b.hit)resolveWalls(b,edges);}for(const b of bodies){if(!Number.isFinite(b.x+b.y+b.vx+b.vy)){if(b===ball)makeBall();else{b.hit=true;}}}}}
function draw(){ctx.clearRect(0,0,720,720);const back=ctx.createRadialGradient(C,C,0,C,C,350);back.addColorStop(0,['#a4e8ff','#c8fba7','#b6fff3','#ffc6c6'][level%4]);back.addColorStop(1,['#388ac8','#6ac4a1','#49c6c6','#e98787'][level%4]);ctx.fillStyle=back;ctx.beginPath();ctx.arc(C,C,322,0,TAU);ctx.fill();ctx.save();ctx.translate(C,C);ctx.rotate(angle);ctx.beginPath();vertices.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle='#555b82';ctx.fill();ctx.save();ctx.clip();for(const p of paint){const rnd=randGen(p.seed);ctx.fillStyle=p.color;ctx.globalAlpha=.68;ctx.beginPath();ctx.arc(p.x,p.y,p.r*.65,0,TAU);ctx.fill();for(let k=0;k<12;k++){const a=rnd()*TAU,r=p.r*(.35+rnd()*1.1);ctx.beginPath();ctx.arc(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r,2+rnd()*6,0,TAU);ctx.fill();}}ctx.globalAlpha=1;ctx.restore();ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=22;ctx.strokeStyle='#292f50';ctx.stroke();ctx.lineWidth=4;ctx.strokeStyle='#929dc5';ctx.stroke();for(const w of barriers){ctx.beginPath();ctx.moveTo(w.x1,w.y1);ctx.lineTo(w.x2,w.y2);ctx.strokeStyle='#303757';ctx.lineWidth=15;ctx.stroke();ctx.strokeStyle='#8592c4';ctx.lineWidth=3;ctx.stroke();}for(const b of balloons){if(b.hit)continue;ctx.fillStyle='#1e224955';ctx.beginPath();ctx.arc(b.x+2,b.y+3,b.r+1,0,TAU);ctx.fill();const g=ctx.createRadialGradient(b.x-b.r*.4,b.y-b.r*.5,1,b.x,b.y,b.r*1.2);g.addColorStop(0,'#fff7');g.addColorStop(.35,b.color);g.addColorStop(1,b.color);ctx.fillStyle=g;ctx.beginPath();ctx.arc(b.x,b.y,b.r,0,TAU);ctx.fill();ctx.fillStyle='#fff9';ctx.beginPath();ctx.arc(b.x-b.r*.32,b.y-b.r*.35,Math.max(2,b.r*.18),0,TAU);ctx.fill();}for(const p of sparks){ctx.globalAlpha=Math.max(0,p.life*2);ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,3,0,TAU);ctx.fill();}ctx.globalAlpha=1;const shine=ctx.createRadialGradient(ball.x-5,ball.y-6,1,ball.x,ball.y,ball.r);shine.addColorStop(0,'#fff');shine.addColorStop(.5,'#f6ffff');shine.addColorStop(1,'#7898c4');ctx.fillStyle=shine;ctx.beginPath();ctx.arc(ball.x,ball.y,ball.r,0,TAU);ctx.fill();ctx.restore();}
function pause(){if(mode!=='playing')return;mode='paused';drag=null;$('heading').textContent='Paused';$('message').textContent='Your timer is stopped.';dialog('Keep playing',()=>{mode='playing';$('overlay').hidden=true;},'Levels',levels);}
function frame(now){const dt=Math.min(.035,(now-last)/1000||0);last=now;const isFrozen=frozen();if(isFrozen&&!previousFrozen&&mode==='playing')pause();previousFrozen=isFrozen;if(!document.hidden&&!isFrozen){if(mode==='playing'||mode==='demo'){if(mode==='demo'){demoTime+=dt;angle+=dt*.9;if(demoTime>6){setup(level,preview);}}else elapsed+=dt;if(mode==='playing'||mode==='demo'){physics(dt);if(mode==='playing'&&balloons.every(b=>b.hit))finish();hud();}}for(const p of sparks){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;}sparks=sparks.filter(p=>p.life>0);}if(vertices.length)draw();requestAnimationFrame(frame);}
function pos(e){const r=canvas.getBoundingClientRect(),scale=Math.min(r.width,r.height)/720;return{x:(e.clientX-(r.left+r.width/2))/scale,y:(e.clientY-(r.top+r.height/2))/scale};}
canvas.style.touchAction='none';canvas.addEventListener('pointerdown',e=>{if(mode!=='playing'||frozen())return;const p=pos(e);if(Math.hypot(p.x,p.y)<60)return;drag={id:e.pointerId,a:Math.atan2(p.y,p.x)};canvas.setPointerCapture(e.pointerId);});canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId||mode!=='playing'||frozen())return;const p=pos(e),a=Math.atan2(p.y,p.x),delta=Math.atan2(Math.sin(a-drag.a),Math.cos(a-drag.a));angle+=Math.max(-.23,Math.min(.23,delta));drag.a=a;});for(const t of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(t,()=>drag=null);
$('primary').onclick=()=>{if(!frozen())primary?.();};$('secondary').onclick=()=>{if(!frozen())secondary?.();};$('levels').onclick=levels;$('pause').onclick=pause;$('sound').onclick=()=>{sound=!sound;$('sound').textContent=sound?'🔊':'🔇';};window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});window.addEventListener('trackpadStudentNamePromptOpen',pause);window.trackpadTeacherSkipAdapter={advance(){if(level>=29)return false;setup(level+1,true);return true;}};
async function settings(){try{const r=await fetch('/api/settings',{cache:'no-store'});if(!r.ok)return;const s=await r.json();globalSound=s.soundEnabled!==false;if(s.balloonMazeGameActive===false)location.replace('../../index.html');}catch{}}
settings();const poll=setInterval(settings,10000);window.addEventListener('pagehide',()=>{clearInterval(poll);audio?.close();},{once:true});levels();requestAnimationFrame(frame);
})();
