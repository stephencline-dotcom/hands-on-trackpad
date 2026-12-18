/* Balance Ball: fixed-step simulation, independent of rendering and classroom state. */
(g=>{'use strict';
const H=720,GROUND=638,HEAD=118,R=36;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
function stage(s){return 1+Math.floor((s.headers??s.score)/8);}
function create(seed=1,gentle=true,width=1000,lives=3){const w=Math.max(500,Number(width)||1000),s={seed:seed>>>0||1,gentle:!!gentle,width:w,height:H,ground:GROUND,time:0,score:0,headers:0,lastAward:0,streak:0,bestStreak:0,lives:clamp(Math.round(lives)||3,1,10),maxLives:clamp(Math.round(lives)||3,1,10),ended:false,serve:1.5,flash:0,message:'Get under the ball!',messageTime:2,jumps:0,player:{x:w/2,y:GROUND,vx:0,vy:0,target:w/2,run:0},ball:{x:w/2,y:190,vx:0,vy:0,r:R,spin:0,angle:0},pop:0};return s;}
function resize(s,width){if(!Number.isFinite(width)||width<100)return;const w=Math.max(500,width),ratio=w/s.width;s.width=w;s.player.x=clamp(s.player.x*ratio,56,w-56);s.player.target=clamp(s.player.target*ratio,56,w-56);s.ball.x=clamp(s.ball.x*ratio,R+8,w-R-8);}
function aim(s,x){if(!s.ended&&Number.isFinite(x))s.player.target=clamp(x,56,s.width-56);}
function jump(s){if(s.ended||s.serve>0||s.player.y<s.ground-1)return false;s.player.vy=-590;s.jumps++;return true;}
function tell(s,text,time=1.6){s.message=text;s.messageTime=time;}
function miss(s,events){s.lives--;s.streak=0;s.flash=.5;s.ended=s.lives<=0;s.serve=s.ended?0:1.7;s.player.y=s.ground;s.player.vy=0;if(!s.ended)s.ball.x=clamp(s.player.x+(random(s)-.5)*100,R+10,s.width-R-10);tell(s,s.ended?'Great effort!':'Try the next ball!',2);events.push({kind:'miss',lives:s.lives});}
function tick(s,h,events){s.time+=h;s.flash=Math.max(0,s.flash-h);s.pop=Math.max(0,s.pop-h);s.messageTime=Math.max(0,s.messageTime-h);const p=s.player,b=s.ball,oldPX=p.x,oldPY=p.y,oldBX=b.x,oldBY=b.y;
const dx=p.target-p.x;p.x+=clamp(dx,-(s.gentle?1050:1200)*h,(s.gentle?1050:1200)*h);p.vx=(p.x-oldPX)/h;p.run+=Math.abs(p.vx)*h*.035;
p.vy+=1500*h;p.y=Math.min(s.ground,p.y+p.vy*h);if(p.y===s.ground)p.vy=0;
if(s.serve>0){s.serve=Math.max(0,s.serve-h);b.y=190+Math.sin(s.time*3)*8;b.vx=0;b.vy=0;if(s.serve===0){b.vx=(random(s)<.5?-1:1)*(s.gentle?80:120);b.vy=30;events.push({kind:'serve'});}return;}
const gravity=(s.gentle?560:650)+Math.min(160,(stage(s)-1)*18);b.vy+=gravity*h;b.x+=b.vx*h;b.y+=b.vy*h;b.angle+=b.vx*h*.018;
if(b.x<R+8){b.x=R+8;b.vx=Math.abs(b.vx);}else if(b.x>s.width-R-8){b.x=s.width-R-8;b.vx=-Math.abs(b.vx);}
if(b.y<R+25){b.y=R+25;b.vy=Math.abs(b.vy)*.6;}
const oldGap=oldBY+R-(oldPY-HEAD),newGap=b.y+R-(p.y-HEAD);
if(oldGap<=1&&newGap>=0&&b.vy-p.vy>0){const t=clamp(oldGap/(oldGap-newGap||-1),0,1),bx=oldBX+(b.x-oldBX)*t,px=oldPX+(p.x-oldPX)*t;if(Math.abs(bx-px)<(s.gentle?54:47)){
 const points=s.ground-p.y>1?2:1,previousStage=stage(s);s.score+=points;s.headers++;s.lastAward=points;s.streak++;s.bestStreak=Math.max(s.bestStreak,s.streak);b.y=p.y-HEAD-R-2;b.vy=-(s.gentle?565:610)-Math.min(70,(stage(s)-1)*8);const offset=clamp((bx-px)/40,-1,1);b.vx=clamp((random(s)-.5)*(s.gentle?180:230)+offset*150+p.vx*.08,-260,260);if(Math.abs(b.vx)<55)b.vx=(random(s)<.5?-1:1)*65;s.pop=.7;tell(s,stage(s)>previousStage?'Next challenge!':points===2?'Jumping header! +2':'Nice header! +1',1);events.push({kind:'header',score:s.score,points,x:b.x,y:b.y});return;
}}
if(b.y+R>=s.ground)miss(s,events);
}
function step(s,dt){const events=[];if(s.ended||!Number.isFinite(dt)||dt<=0)return events;let left=Math.min(.1,dt);while(left>1e-8&&!s.ended){const h=Math.min(1/120,left);left-=h;tick(s,h,events);}return events;}
function needsJump(s){return !s.ended&&s.serve===0&&s.player.y>=s.ground-1&&s.ball.vy>0&&s.ball.y>s.player.y-HEAD-(s.gentle?260:190)&&s.ball.y<s.ground-40;}
g.BalanceBallCore=Object.freeze({create,step,aim,jump,resize,stage,needsJump,H,GROUND,HEAD,R});
})(typeof window!=='undefined'?window:globalThis);
