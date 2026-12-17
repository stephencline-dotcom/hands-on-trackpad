/* Original sleigh-flight simulation. Rendering and contacts use the same train positions. */
((g)=>{'use strict';
 const W=1200,H=680,LEAD=580,LANDING_APPROACH=2.4,LANDING_SETTLE=.6,LEVELS=Object.freeze([
 {name:'First flight',speed:150,duration:34,gap:340,spacing:760,theme:0},
 {name:'Snowy village',speed:175,duration:40,gap:295,spacing:730,theme:1},
 {name:'Candy skies',speed:195,duration:44,gap:260,spacing:700,theme:2},
 {name:'Mountain mail',speed:215,duration:48,gap:235,spacing:675,theme:3},
 {name:'Aurora avenue',speed:235,duration:52,gap:215,spacing:650,theme:4},
 {name:'North Pole express',speed:255,duration:56,gap:205,spacing:625,theme:5}]);
 function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
 function speed(s){return LEVELS[s.level-1].speed*(s.gentle?.88:1);}
 function create(seed=1,gentle=true,level=1){level=Math.max(1,Math.min(6,Math.floor(Number(level)||1)));const s={seed:seed>>>0||1,level,gentle:!!gentle,time:0,distance:0,y:340,vy:0,lift:false,held:0,health:5,invulnerable:0,phase:'flight',landing:null,sleighAngle:0,sleigh:{x:150,y:340,vx:0,vy:0,angle:0},team:Array.from({length:4},(_,i)=>({x:265+i*105,y:340,vx:0,vy:0,angle:0})),ended:false,won:false,gates:[],gifts:[],history:[{t:-6,y:340},{t:0,y:340}],length:0};const cfg=LEVELS[level-1];s.length=speed(s)*cfg.duration;let z=1500,prev=340,id=0;while(z<s.length-1100){const width=routeWidth(s),gap=Math.min(cfg.gap+(gentle?24:0),width-18),slack=Math.max(0,(width-gap)/2-6),center=routeCenter(s,z)+Math.sin(id*1.3)*slack*.3,move=level>=4&&id%3===1?Math.min(14,slack*.5):0;
  s.gates.push({id,z,center,gap,move,phase:id*.8,width:level>=5&&id%4===2?188:152,style:(id+level)%4});
  z+=cfg.spacing+(gentle?60:0)+(level>=3?140:0)+(random(s)-.5)*45;id++;
 }
 // The present ribbon shows the route through every downhill and uphill stretch.
 for(let x=1100,giftId=0;x<s.length-350;x+=112,giftId++)s.gifts.push({id:giftId,z:x,y:routeCenter(s,x)+Math.sin(x*.012)*5,collected:false,color:giftId%5});
 s.finishAt=Math.min(s.length,Math.max(s.gifts.at(-1)?.z||s.length-700,...s.gates.map(r=>r.z+r.width/2))-50);return s;}
 // A continuous safe air passage rises AND descends, taking the scenery and presents with it.
 const GROUND_STEP=12,terrainCache=new WeakMap();
 function routeEnvelope(s,x){const ease=u=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u);};return ease((x-900)/700)*ease((s.length-200-x)/1000);}
 function routeWidth(s){return [400,290,270,255,245,235][s.level-1]+(s.gentle?24:0);}
 function routeCenter(s,x){const period=[2900,3600,3900,4100,4300,4500][s.level-1],amplitude=[85,145,155,160,165,165][s.level-1];return 340+Math.sin((x-1000)*Math.PI*2/period)*amplitude*routeEnvelope(s,x);}
 function surfaceRaw(s,x,upper){if(upper)return -140;const envelope=routeEnvelope(s,x),middle=routeCenter(s,x),half=routeWidth(s)/2,floor=650+envelope*(middle+half-650),u=Math.max(0,Math.min(1,(x-(s.length-1600))/550)),apron=u*u*(3-2*u);return floor+(650-floor)*apron;}
 function surfaceHeight(s,x,upper){if(x%GROUND_STEP!==0)return surfaceRaw(s,x,upper);const key=s.level+':'+s.gentle+':'+s.length;let entry=terrainCache.get(s);if(!entry||entry.key!==key){entry={key,floor:new Map(),ceiling:new Map()};terrainCache.set(s,entry);}const map=upper?entry.ceiling:entry.floor;if(!map.has(x))map.set(x,surfaceRaw(s,x,upper));return map.get(x);}
 function terrainHeight(s,x){return surfaceHeight(s,x,false);}
 function ceilingHeight(s,x){return -140;}
 function terrainOffset(s,x){return 340-routeCenter(s,x);}
 function giftPosition(s,p){return {x:p.z-s.distance,y:Math.max(ceilingHeight(s,p.z)+55,Math.min(p.y,terrainHeight(s,p.z)-65))};}
 function touchesSurface(s,a,upper){const surface=upper?ceilingHeight:terrainHeight,left=s.distance+a.x-a.rx-20,right=s.distance+a.x+a.rx+20,angle=a.angle||0,co=Math.cos(angle),si=Math.sin(angle);if(upper?a.y<=surface(s,s.distance+a.x):a.y>=surface(s,s.distance+a.x))return true;const point=wx=>{const dx=wx-s.distance-a.x,dy=surface(s,wx)-a.y;return {x:(dx*co+dy*si)/a.rx,y:(-dx*si+dy*co)/a.ry};};let wx=Math.floor(left/GROUND_STEP)*GROUND_STEP,p=point(wx);for(wx+=GROUND_STEP;wx<=right+GROUND_STEP;wx+=GROUND_STEP){const q=point(wx),dx=q.x-p.x,dy=q.y-p.y,t=Math.max(0,Math.min(1,-(p.x*dx+p.y*dy)/(dx*dx+dy*dy||1)));if((p.x+t*dx)**2+(p.y+t*dy)**2<=1)return true;p=q;}return false;}
 function touchesTerrain(s,a){return touchesSurface(s,a,false);}
 function touchesCeiling(s,a){return false;}
 function center(s,r){const value=r.center+(r.move?Math.sin(s.time*.9+r.phase)*r.move:0),top=ceilingHeight(s,r.z)+r.gap/2+6,bottom=terrainHeight(s,r.z)-r.gap/2-6;return Math.max(top,Math.min(bottom,value));}
 function obstacles(s,r){const cy=center(s,r),top=cy-r.gap/2,bot=cy+r.gap/2,stack=s.level>=3&&r.style===2?300:180,boxes=[];
  if(s.level>1||r.id%2===0)boxes.push({x:r.z-s.distance-r.width/2,y:top-stack,w:r.width,h:stack});
  if(s.level>1||r.id%2===1)boxes.push({x:r.z-s.distance-r.width/2,y:bot,w:r.width,h:stack});return boxes;
 }
 function sample(s,t){const h=s.history;if(t<=h[0].t)return h[0].y;for(let i=h.length-1;i>0;i--)if(h[i-1].t<=t){const a=h[i-1],b=h[i];return a.y+(b.y-a.y)*(t-a.t)/Math.max(.00001,b.t-a.t);}return s.y;}
 const smooth=u=>u*u*(3-2*u),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 // The front reindeer leads. Each soft link transmits its turn backward to Santa.
 function flowTeam(s,h){const lead=s.team[3];lead.x=LEAD;lead.y=s.y;lead.vx=0;lead.vy=s.vy;lead.angle+=(clamp(Math.atan2(s.vy,speed(s))*.42,-.3,.3)-lead.angle)*(1-Math.exp(-10*h));let prev=lead;
  for(let link=0;link<4;link++){const node=link===3?s.sleigh:s.team[2-link],spacing=link===3?115:105,targetY=prev.y+Math.sin(s.time*3.6-link*.95)*10;
   node.vy=clamp(node.vy+((targetY-node.y)*110+(prev.vy*.1-node.vy)*18)*h,-260,260);node.y+=node.vy*h;if(node.y<75){node.y=75;node.vy=Math.max(0,node.vy);}if(node.y>600){node.y=600;node.vy=Math.min(0,node.vy);}
   const dy=node.y-prev.y,targetX=prev.x-Math.sqrt(spacing*spacing-Math.min(dy*dy,spacing*spacing*.4));node.vx+=((targetX-node.x)*90-node.vx*18)*h;node.x+=node.vx*h;
   const bend=Math.atan2(prev.y-node.y,Math.max(30,prev.x-node.x)),targetAngle=clamp(bend*.6+Math.atan2(node.vy,speed(s))*.17,-.48,.48);node.angle+=(targetAngle-node.angle)*(1-Math.exp(-11*h));prev=node;
  }s.sleighAngle=s.sleigh.angle;
 }
 function flightTrain(s){const a=s.sleigh,out=[{kind:'sleigh',x:a.x,y:a.y,vy:a.vy,rx:65,ry:34,angle:a.angle,gallop:1}];for(let i=0;i<s.team.length;i++){const a=s.team[i];out.push({kind:'deer',x:a.x,y:a.y,vy:a.vy,rx:22,ry:26,index:i,angle:a.angle,gallop:1});}return out;}
 function harness(s){return train(s).map((a,i)=>{const x=i?14:43,y=i?-8:-11,co=Math.cos(a.angle),si=Math.sin(a.angle);return {x:a.x+x*co-y*si,y:a.y+x*si+y*co};});}
 function train(s){if(!s.landing)return flightTrain(s);const l=s.landing,u=clamp(l.age/LANDING_APPROACH,0,1),v=clamp((l.age-LANDING_APPROACH)/LANDING_SETTLE,0,1),ease=smooth(u),slide=45*(1-(1-v)**3),shift=330*ease+slide;
  return l.from.map(a=>{const ground=a.kind==='sleigh'?616:623,coast=clamp(a.vy??l.vy,-70,70)*LANDING_APPROACH*u*(1-u)**2,y=clamp(a.y+(ground-a.y)*ease+coast,45,ground);return {...a,x:a.x+shift,y,angle:a.angle*(1-ease),gallop:l.age<LANDING_APPROACH?1:1-smooth(v)};});
 }
 function touchesRect(a,x,y,w,h){if(w<=0||h<=0)return false;if(a.x>=x&&a.x<=x+w&&a.y>=y&&a.y<=y+h)return true;const angle=a.angle||0,co=Math.cos(angle),si=Math.sin(angle),points=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([px,py])=>{const dx=px-a.x,dy=py-a.y;return {x:(dx*co+dy*si)/a.rx,y:(-dx*si+dy*co)/a.ry};});for(let i=0;i<4;i++){const p=points[i],q=points[(i+1)%4];if(p.x*p.x+p.y*p.y<=1)return true;const dx=q.x-p.x,dy=q.y-p.y,t=clamp(-(p.x*dx+p.y*dy)/(dx*dx+dy*dy||1),0,1);if((p.x+t*dx)**2+(p.y+t*dy)**2<=1)return true;}return false;}
 function touchesGift(a,x,y){return touchesRect(a,x-12,y-12,24,25);}
 function beginLanding(s){s.landing={age:0,from:flightTrain(s),vy:s.sleigh.vy};s.phase='landing';s.lift=false;s.invulnerable=0;}
 function landingStep(s,h,events){const l=s.landing,before=l.age;l.age=Math.min(LANDING_APPROACH+LANDING_SETTLE,l.age+h);s.time+=h;s.distance+=speed(s)*h*(1-clamp(l.age/LANDING_APPROACH,0,1))**2*.55;if(before<LANDING_APPROACH&&l.age>=LANDING_APPROACH){s.phase='landed';events.push({kind:'land',x:train(s)[0].x,y:650});}if(l.age>=LANDING_APPROACH+LANDING_SETTLE){s.phase='complete';s.ended=true;s.won=true;s.lift=false;s.vy=0;s.y=616;events.push({kind:'win'});}}
 function setLift(s,on){if(!s.ended&&s.phase==='flight')s.lift=!!on;}
 function step(s,dt){const events=[];if(s.ended||!Number.isFinite(dt)||dt<=0)return events;let remain=Math.min(.1,dt);while(remain>1e-8&&!s.ended){const h=Math.min(1/120,remain);remain-=h;if(s.phase!=='flight'){landingStep(s,h,events);continue;}s.time+=h;s.distance+=speed(s)*h;s.invulnerable=Math.max(0,s.invulnerable-h);const accel=s.lift?-400:310;s.vy=Math.max(-185,Math.min(175,s.vy+accel*h));s.y+=s.vy*h;if(s.y<80){s.y=80;s.vy=Math.max(0,s.vy);}if(s.y>600){s.y=600;s.vy=Math.min(0,s.vy);}s.history.push({t:s.time,y:s.y});while(s.history.length>2&&s.history[1].t<s.time-5)s.history.shift();flowTeam(s,h);const actors=train(s);
  if(s.invulnerable===0){let hit=actors.some(a=>touchesTerrain(s,a));if(!hit)for(const r of s.gates){const x=r.z-s.distance;if(x<-120||x>LEAD+120)continue;if(obstacles(s,r).some(b=>actors.some(a=>touchesRect(a,b.x,b.y,b.w,b.h)))){hit=true;break;}}
   if(hit){s.health--;const lost=Math.min(s.held,2+Math.floor((s.level-1)/2));s.held-=lost;s.invulnerable=1.65;events.push({kind:'hit',lost,x:actors[0].x,y:actors[0].y});if(s.health<=0){s.ended=true;s.lift=false;events.push({kind:'over'});}}
  }
  if(!s.ended)for(const p of s.gifts){const x=p.z-s.distance;if(!p.collected&&x>-40&&x<LEAD+80&&actors.some(a=>touchesGift(a,x,giftPosition(s,p).y))){p.collected=true;s.held++;events.push({kind:'gift',x,y:giftPosition(s,p).y});}}
  const rear=actors[0].x-actors[0].rx-20,contentCleared=s.distance>s.length-1080&&s.gates.every(r=>r.z-s.distance+r.width/2<rear)&&s.gifts.every(p=>p.collected||p.z-s.distance<rear-12);if(!s.ended&&(s.distance>=s.finishAt||contentCleared)){beginLanding(s);events.push({kind:'approach'});}
 }return events;}
 g.ChristmasFuriousCore=Object.freeze({W,H,LEAD,LANDING_APPROACH,LANDING_SETTLE,LEVELS,GROUND_STEP,routeCenter,routeWidth,ceilingHeight,terrainHeight,terrainOffset,touchesTerrain,touchesCeiling,giftPosition,create,speed,center,obstacles,train,flightTrain,harness,sample,setLift,step,touchesRect,touchesGift});
})(typeof window!=='undefined'?window:globalThis);
