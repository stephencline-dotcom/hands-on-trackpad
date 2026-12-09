/* Hoop Hopper: original endless one-click platform timing game. */
(function(root){
 'use strict';
 const TAU=Math.PI*2,BALL=13,G=1100,HEIGHT=48,WIDTH=480;
 function rng(s){let n=s.seed;n^=n<<13;n^=n>>>17;n^=n<<5;s.seed=n>>>0;return s.seed/4294967296;}
 function point(s,i){return s.stations[i-s.base];}
 function makeStation(s,index){const previous=s.stations.at(-1),phase=['medium','hard','easy','medium','hard','medium','easy'];
  const kind=index<5?'easy':phase[index%phase.length];
  const slow=kind==='easy'?.85:kind==='hard'?1.12:1;
  const speed=index<5?1.4+index*.11:(1.8+Math.min(1.45,index*.025))*slow;
  const gap=index<5?2.15-index*.08:kind==='easy'?2.05:kind==='medium'?1.65:Math.max(1.08,1.5-index*.009);
  const direction=index%3===1?-1:1;
  const double=index>14&&kind==='hard'&&rng(s)>.55;
  const x=index<5?240:240+(rng(s)-.5)*56;
  const distance=252+rng(s)*34;
  return {index,x,y:previous?previous.y+distance:0,kind,speed,gap,direction,double,pulse:index>8&&index%4===0,twin:!double&&kind==='easy'&&index>6,activeAt:index===0?0:null,baseAngle:index===0?Math.PI/2:-Math.PI/2};
 }
 function extend(s){while(s.base+s.stations.length<s.current+5)s.stations.push(makeStation(s,s.base+s.stations.length));const count=Math.max(0,s.current-s.base-2);if(count){s.stations.splice(0,count);s.base+=count;}}
 function create(seed){const s={seed:(seed===undefined?(Math.random()*4294967295)>>>0:seed>>>0)||1,base:0,current:0,stations:[],time:0,score:0,jumps:0,attempts:0,misses:0,player:{x:240,y:BALL},flight:null,outcome:'playing',events:[]};extend(s);return s;}
 function rings(station,time){const active=station.activeAt!==null,age=active?Math.max(0,time-station.activeAt):0;
  const rotation=station.speed*age+(station.pulse?.16*(1-Math.cos(age*2.1)):0);
  const base=station.baseAngle+station.direction*rotation;
  const gap=active?station.gap:2.5;
  const result=[{x:station.x,y:station.y+BALL,r:station.double?80:95,width:12,gap,angle:base,windows:station.twin?2:1}];
  if(station.double)result.push({x:station.x,y:station.y+BALL,r:108,width:11,gap:active?station.gap+.08:2.5,angle:station.baseAngle-station.direction*rotation,windows:1});
  return result;
 }
 function arcs(ring){const out=[],period=TAU/ring.windows;for(let i=0;i<ring.windows;i++)out.push({x:ring.x,y:ring.y,r:ring.r,width:ring.width,start:ring.angle+i*period+ring.gap/2,span:period-ring.gap});return out;}
 function collides(player,arc){const dx=player.x-arc.x,dy=player.y-arc.y,distance=Math.hypot(dx,dy),relative=((Math.atan2(dy,dx)-arc.start)%TAU+TAU)%TAU;
  if(relative<=arc.span)return Math.abs(distance-arc.r)<=BALL+arc.width/2;
  const end=arc.start+arc.span;
  return Math.min(Math.hypot(dx-Math.cos(arc.start)*arc.r,dy-Math.sin(arc.start)*arc.r),Math.hypot(dx-Math.cos(end)*arc.r,dy-Math.sin(end)*arc.r))<=BALL+arc.width/2;
 }
 function jump(s){if(s.outcome!=='playing'||s.flight)return false;const a=point(s,s.current),b=point(s,s.current+1),height=b.y-a.y,v=Math.sqrt(2*G*(height+HEIGHT)),duration=(v+Math.sqrt(v*v-2*G*height))/G;
  s.flight={elapsed:0,duration,v,x0:a.x,x1:b.x,y0:a.y+BALL};s.attempts++;return true;}
 function step(s,dt){s.events=[];if(s.outcome!=='playing')return s.events;let remaining=Math.max(0,Math.min(.1,dt));while(remaining>1e-7&&s.outcome==='playing'){
  const delta=Math.min(remaining,1/240);remaining-=delta;s.time+=delta;if(!s.flight)continue;
  const f=s.flight;f.elapsed=Math.min(f.duration,f.elapsed+delta);const u=f.elapsed/f.duration,ease=u*u*(3-2*u);s.player.x=f.x0+(f.x1-f.x0)*ease;s.player.y=f.y0+f.v*f.elapsed-G*f.elapsed*f.elapsed/2;
  const current=point(s,s.current),next=point(s,s.current+1);
  if([current,next].some(station=>rings(station,s.time).some(ring=>arcs(ring).some(arc=>collides(s.player,arc))))){s.outcome='lost';s.misses++;s.events.push({type:'miss',x:s.player.x,y:s.player.y});break;}
  if(f.elapsed>=f.duration-1e-7){s.current++;s.jumps++;s.score+=20;s.player={x:next.x,y:next.y+BALL};next.activeAt=s.time;s.flight=null;extend(s);s.events.push({type:'land',x:s.player.x,y:s.player.y});}
 }return s.events;}
 function safeJump(s){if(s.outcome!=='playing'||s.flight)return false;const copy={...s,player:{...s.player},stations:s.stations.map(station=>({...station})),events:[]};jump(copy);for(let i=0;i<420&&copy.outcome==='playing'&&copy.flight;i++)step(copy,1/240);return copy.outcome==='playing'&&copy.current>s.current;}
 function continueRun(s){if(s.outcome!=='lost'||s.score<75)return false;s.score-=75;s.outcome='playing';s.flight=null;const station=point(s,s.current);station.activeAt=s.time;s.player={x:station.x,y:station.y+BALL};s.events=[];return true;}
 const api={TAU,BALL,G,HEIGHT,WIDTH,create,point,rings,arcs,collides,jump,step,safeJump,continueRun};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.HoopHopperModel=api;
})(typeof window!=='undefined'?window:globalThis);
