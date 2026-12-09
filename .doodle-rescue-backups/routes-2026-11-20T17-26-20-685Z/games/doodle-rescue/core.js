/* Original Doodle Rescue physics. No assets or level data from Mighty Guy are used. */
(function(root){'use strict';const W=1200,H=700,R=18,COUNT=12;
const names=['Bubble Valley','Meadow Bridges','The Pencil Steps','Windmill Way','Cloud Canyon','Rainbow Stairway','The Wobbly Docks','Starry Rooftops','Crystal Chute','The Clockwork Path','Moonlit Bridges','Homeward Parade'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function level(index){index=clamp(index|0,0,COUNT-1);const chapter=Math.floor(index/4),mode=index%4===0?'glide':'platform';const l={index,name:names[index],chapter,mode,width:mode==='glide'?W:3000+chapter*280,height:mode==='glide'?3400+chapter*450:H,platforms:[],hazards:[],stars:[],checkpoints:[]};
if(mode==='glide'){for(let i=0;i<9+chapter*2;i++){const y=400+i*310,x=600+Math.sin(i*1.9)*235;l.hazards.push({kind:'cloud',x,y,r:65+chapter*4,drift:165+chapter*20,bob:14,rate:.55+chapter*.08,phase:i*1.17});l.stars.push({id:i,x:Math.max(180,Math.min(1020,x+(i%2?-205:205))),y:y+125});}l.friend={x:600,y:l.height-70};l.checkpoints=[{x:600,y:120},{x:600,y:Math.round(l.height*.49)}];return l;}
// Eight different arrangements; every route is verified by the physics test.
const variant=index%4-1,base=558;
let x=0,y=base;let id=0;l.platforms.push({id:id++,x:0,y,w:430,kind:'grass'});
const pattern=variant===0?[[70,-65,230],[90,55,240],[110,-85,245],[95,65,260]]:variant===1?[[75,-90,200],[90,-70,230],[70,105,245],[105,70,255]]:[[110,-45,230],[90,35,200],[105,-80,235],[100,90,270]];
x=430;let step=0;
while(x<l.width-350){const [gap,dy,w]=pattern[step%pattern.length];y=clamp(y+dy,360,575);const p={id:id++,x:x+gap,y,w:w+(step>0&&step%3===1?130:0),kind:step%3===1?'wood':step%3===2?'cloud':'grass'};l.platforms.push(p);if(step===2||step===5)l.checkpoints.push({x:p.x+45,y:p.y-R});if(step>0&&step%3===1)l.hazards.push({kind:'spike',x:p.x+p.w*.55,y:p.y-12,r:14,platform:p.id});if(chapter>0&&step%4===2)l.hazards.push({kind:'orb',x:p.x+w*.5,y:p.y-145,r:19,drift:40,phase:step});l.stars.push({id:step,x:p.x+45,y:p.y-90});x=p.x+p.w;step++;}
l.platforms.push({id:id++,x:x+70,y:base,w:W+400,kind:'grass'});l.width=x+500;l.friend={x:x+230,y:base-R};l.checkpoints.unshift({x:130,y:base-R});return l;}
function create(index=0,gentle=false){const l=level(index),p=l.checkpoints[0];return {level:l,index:l.index,gentle,player:{x:p.x,y:p.y,vx:0,vy:0,ground:l.mode==='platform',face:1,runPhase:0,runBlend:0,lean:0,jumps:0},checkpoint:0,hearts:5,hits:0,time:0,mode:'play',cameraX:0,cameraY:0,stars:[],effects:[],invulnerable:0,jumpBuffer:0,coyote:.12,jumpHeld:false,accumulator:0,finish:0};}
function jump(s){if(s.mode==='play'&&s.level.mode==='platform')s.jumpBuffer=.16;}
function hit(s){if(s.mode!=='play'||s.invulnerable>0)return false;s.hits++;s.hearts--;s.effects.push({kind:'ouch',x:s.player.x,y:s.player.y,t:0});if(s.hearts<=0){s.mode='lost';return true;}const cp=s.level.checkpoints[s.checkpoint];Object.assign(s.player,{x:cp.x,y:cp.y,vx:0,vy:0,ground:s.level.mode==='platform',jumps:0});s.invulnerable=s.gentle?2.5:1.7;s.jumpBuffer=0;s.coyote=.12;return true;}
function tick(s,dt,input,events){s.time+=dt;s.invulnerable=Math.max(0,s.invulnerable-dt);s.jumpBuffer=Math.max(0,s.jumpBuffer-dt);for(const e of s.effects)e.t+=dt;s.effects=s.effects.filter(e=>e.t<1);const p=s.player,l=s.level,speed=285;let ax=clamp(input.x||0,-1,1);if(Number.isFinite(input.targetX)){const dx=input.targetX-p.x;ax=Math.abs(dx)<4?0:clamp(dx/35,-1,1);}p.vx=ax*speed;if(ax)p.face=Math.sign(ax);
const oldY=p.y,oldX=p.x;
if(l.mode==='glide'){p.vy=(s.gentle?115:178+Math.floor(s.index/4)*8)*(1+clamp(input.y||0,-1,1)*.35);p.x=clamp(p.x+p.vx*dt,55,W-55);p.y+=p.vy*dt;if(s.checkpoint===0&&p.y>=l.checkpoints[1].y){s.checkpoint=1;events.push('checkpoint');}}
else{if(p.ground){s.coyote=.12;p.jumps=0;}else s.coyote=Math.max(0,s.coyote-dt);if(s.jumpBuffer>0&&(s.coyote>0||(p.jumps||0)<2)){p.jumps=(p.jumps||0)+1;p.vy=-565;p.ground=false;s.coyote=0;s.jumpBuffer=0;events.push('jump');s.effects.push({kind:'puff',x:p.x,y:p.y+R,t:0});}p.vy=Math.min(850,p.vy+1450*dt);p.x=clamp(p.x+p.vx*dt,R,l.width-R);p.y+=p.vy*dt;p.ground=false;for(const f of l.platforms){if(p.vy>=0&&oldY+R<=f.y+2&&p.y+R>=f.y&&p.x+R>f.x&&p.x-R<f.x+f.w){p.y=f.y-R;p.vy=0;p.ground=true;}}
for(let i=s.checkpoint+1;i<l.checkpoints.length;i++){const cp=l.checkpoints[i];if(p.ground&&Math.abs(p.x-cp.x)<90&&Math.abs(p.y-cp.y)<8){s.checkpoint=i;events.push('checkpoint');}}
if(p.y>H+70&&hit(s))events.push('hit');}
for(const h of l.hazards){const {x:hx,y:hy}=hazardPosition(h,s.time);const radius=h.kind==='spike'?R+9:R+h.r-5;const touches=h.kind==='cloud'?Math.hypot((p.x-hx)/(h.r+45),(p.y-41-hy)/(h.r*.86+54))<1:Math.hypot(p.x-hx,p.y-hy)<radius;if(touches&&hit(s)){events.push('hit');break;}}
for(const star of l.stars)if(!s.stars.includes(star.id)&&Math.hypot(p.x-star.x,p.y-star.y)<R+19){s.stars.push(star.id);events.push('star');s.effects.push({kind:'spark',x:star.x,y:star.y,t:0});}
// Distance-driven gait remains smooth at different frame rates and stops when motion stops.
const travel=Math.abs(p.x-oldX);p.runPhase=((p.runPhase||0)+travel*.075)%(Math.PI*2);const blend=1-Math.exp(-dt*14),running=p.ground?Math.min(1,Math.abs(p.vx)/speed):0;p.runBlend=(p.runBlend||0)+(running-(p.runBlend||0))*blend;p.lean=(p.lean||0)+(ax*.12-(p.lean||0))*blend;
// Continue following through the rescue instead of clamping early at the map edge.
const goalX=l.mode==='platform'?Math.max(0,p.x-310):0,goalY=l.mode==='glide'?Math.max(0,p.y-180):0,follow=1-Math.exp(-dt*12);
if(events.includes('hit')){s.cameraX=goalX;s.cameraY=goalY;}else{s.cameraX+=(goalX-s.cameraX)*follow;s.cameraY+=(goalY-s.cameraY)*follow;}
const f=l.friend;if(s.mode==='play'&&(l.mode==='glide'?p.y>=l.height-100:Math.abs(p.x-f.x)<50&&Math.abs(p.y-f.y)<55)){s.mode='won';s.finish=s.time;events.push('rescue');}
}
function step(s,dt,input={}){const events=[];if(s.mode!=='play'||!Number.isFinite(dt)||dt<=0)return events;s.accumulator+=Math.min(dt,.06);let n=0;while(s.accumulator>=1/120&&n++<8&&s.mode==='play'){tick(s,1/120,input,events);s.accumulator-=1/120;}return events;}
function hazardPosition(h,time){const phase=h.phase||0;return {x:h.x+(h.drift||0)*Math.sin(time*(h.rate||1.5)+phase),y:h.y+(h.bob||0)*Math.sin(time*.7+phase)};}
function progress(records){const entries=Object.entries(records).filter(([k,v])=>Number.isInteger(+k)&&+k>=0&&+k<COUNT&&Number.isInteger(v)&&v>=0&&v<=100);return {cleared:entries.length,hits:entries.reduce((n,[k,v])=>n+v,0),score:entries.length?entries.length*1000+Math.max(0,999-entries.reduce((n,[k,v])=>n+v,0)):0};}
const api=Object.freeze({W,H,R,COUNT,names,clamp,level,create,step,jump,hit,hazardPosition,progress});root.DoodleRescueCore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window==='undefined'?globalThis:window);
