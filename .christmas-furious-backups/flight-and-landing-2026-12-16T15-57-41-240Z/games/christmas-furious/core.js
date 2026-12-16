/* Original sleigh-flight simulation. Rendering and contacts use the same train positions. */
((g)=>{'use strict';
 const W=1200,H=680,LEAD=440,LEVELS=Object.freeze([
 {name:'First flight',speed:150,duration:34,gap:400,spacing:760,theme:0},
 {name:'Snowy village',speed:175,duration:40,gap:355,spacing:730,theme:1},
 {name:'Candy skies',speed:195,duration:44,gap:315,spacing:700,theme:2},
 {name:'Mountain mail',speed:215,duration:48,gap:285,spacing:675,theme:3},
 {name:'Aurora avenue',speed:235,duration:52,gap:260,spacing:650,theme:4},
 {name:'North Pole express',speed:255,duration:56,gap:250,spacing:625,theme:5}]);
 function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
 function speed(s){return LEVELS[s.level-1].speed*(s.gentle?.88:1);}
 function create(seed=1,gentle=true,level=1){level=Math.max(1,Math.min(6,Math.floor(Number(level)||1)));const s={seed:seed>>>0||1,level,gentle:!!gentle,time:0,distance:0,y:340,vy:0,lift:false,held:0,health:5,invulnerable:0,ended:false,won:false,gates:[],gifts:[],history:[{t:-6,y:340},{t:0,y:340}],length:0};const cfg=LEVELS[level-1];s.length=speed(s)*cfg.duration;let z=1500,prev=340,id=0;while(z<s.length-450){const progress=(z-1500)/Math.max(1,s.length-1950),swing=[45,110,145,170,180,190][level-1],center=Math.max(175,Math.min(505,340+Math.sin(id*(1.1+level*.12)+level*.4)*swing)),gap=cfg.gap+(gentle?32:0),move=level>=4&&id%3===1?14:0;
  const gate={id,z,center,gap,move,phase:id*.8,width:level>=5&&id%4===2?126:100,style:(id+level)%4};s.gates.push(gate);
  // A visible curved ribbon of gifts links each passage to the next.
  for(let j=0;j<5;j++){const u=(j+1)/6,xx=z-310+j*66,yy=prev+(center-prev)*(u*u*(3-2*u));s.gifts.push({id:id*5+j,z:xx,y:yy,collected:false,color:(id+j)%5});}
  prev=center;z+=cfg.spacing+(gentle?60:0)+(random(s)-.5)*45;id++;
 }return s;}
 function center(s,r){return r.center+(r.move?Math.sin(s.time*.9+r.phase)*r.move:0);}
 function obstacles(s,r){const cy=center(s,r),top=cy-r.gap/2,bot=cy+r.gap/2,stack=s.level>=3&&r.style===2?220:118,boxes=[];
  if(s.level>1||r.id%2===0)boxes.push({x:r.z-s.distance-r.width/2,y:top-stack,w:r.width,h:stack});
  if(s.level>1||r.id%2===1)boxes.push({x:r.z-s.distance-r.width/2,y:bot,w:r.width,h:stack});return boxes;
 }
 function sample(s,t){const h=s.history;if(t<=h[0].t)return h[0].y;for(let i=h.length-1;i>0;i--)if(h[i-1].t<=t){const a=h[i-1],b=h[i];return a.y+(b.y-a.y)*(t-a.t)/Math.max(.00001,b.t-a.t);}return s.y;}
 function train(s){const v=speed(s),out=[{kind:'sleigh',x:150,y:sample(s,s.time-(LEAD-150)/v),rx:65,ry:34}];for(let i=0;i<4;i++){const x=245+i*65;out.push({kind:'deer',x,y:sample(s,s.time-(LEAD-x)/v),rx:22,ry:26,index:i});}return out;}
 function touchesRect(a,x,y,w,h){const px=Math.max(x,Math.min(x+w,a.x)),py=Math.max(y,Math.min(y+h,a.y));return ((a.x-px)/a.rx)**2+((a.y-py)/a.ry)**2<=1;}
 function touchesGift(a,x,y){return Math.abs(a.x-x)<a.rx+12&&Math.abs(a.y-y)<a.ry+13;}
 function setLift(s,on){if(!s.ended)s.lift=!!on;}
 function step(s,dt){const events=[];if(s.ended||!Number.isFinite(dt)||dt<=0)return events;let remain=Math.min(.1,dt);while(remain>1e-8&&!s.ended){const h=Math.min(1/120,remain);remain-=h;s.time+=h;s.distance+=speed(s)*h;s.invulnerable=Math.max(0,s.invulnerable-h);const accel=s.lift?-400:310;s.vy=Math.max(-185,Math.min(175,s.vy+accel*h));s.y+=s.vy*h;if(s.y<80){s.y=80;s.vy=Math.max(0,s.vy);}if(s.y>600){s.y=600;s.vy=Math.min(0,s.vy);}s.history.push({t:s.time,y:s.y});while(s.history.length>2&&s.history[1].t<s.time-5)s.history.shift();const actors=train(s);
  if(s.invulnerable===0){let hit=false;for(const r of s.gates){const x=r.z-s.distance;if(x<-120||x>LEAD+120)continue;if(obstacles(s,r).some(b=>actors.some(a=>touchesRect(a,b.x,b.y,b.w,b.h)))){hit=true;break;}}
   if(hit){s.health--;const lost=Math.min(s.held,2+Math.floor((s.level-1)/2));s.held-=lost;s.invulnerable=1.65;events.push({kind:'hit',lost,x:150,y:actors[0].y});if(s.health<=0){s.ended=true;s.lift=false;events.push({kind:'over'});}}
  }
  if(!s.ended)for(const p of s.gifts){const x=p.z-s.distance;if(!p.collected&&x>-40&&x<LEAD+80&&actors.some(a=>touchesGift(a,x,p.y))){p.collected=true;s.held++;events.push({kind:'gift',x,y:p.y});}}
  if(!s.ended&&s.distance>=s.length){s.ended=true;s.won=true;s.lift=false;events.push({kind:'win'});}
 }return events;}
 g.ChristmasFuriousCore=Object.freeze({W,H,LEAD,LEVELS,create,speed,center,obstacles,train,sample,setLift,step,touchesRect,touchesGift});
})(typeof window!=='undefined'?window:globalThis);
