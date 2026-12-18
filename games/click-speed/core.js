(()=>{'use strict';const H=720;
const rounds=[
 {title:'One big target',mode:'center',n:1,icon:'🎯'},
 {title:'Three in a row',mode:'row',n:3,icon:'➜'},
 {title:'The target pyramid',mode:'triangle',n:6,icon:'△'},
 {title:'Find the corners',mode:'corners',n:4,icon:'✣'},
 {title:'Catch 3 falling targets',mode:'fall3',n:3,icon:'⬇'},
 {title:'Catch 7 falling targets',mode:'fall7',n:7,icon:'⬇'},
 {title:'Bouncing targets',mode:'bounce',n:7,icon:'↔'},
 {title:'Fading targets',mode:'fade',n:8,icon:'✨'},
 {title:'One at a time',mode:'one',n:10,icon:'🎯'},
 {title:'Double-click layers',mode:'doubleStack',n:6,icon:'🫧'},
 {title:'Around they go',mode:'orbit',n:8,icon:'◌'},
 {title:'The moving wave',mode:'wave',n:15,cols:5,icon:'〰'},
 {title:'The big target wall',mode:'wall',n:36,cols:6,icon:'▦'},
 {title:'The final mix',mode:'mix',n:12,icon:'🏆'}
];
function rnd(s){s.seed=(Math.imul(1664525,s.seed)+1013904223)>>>0;return s.seed/4294967296;}
function setup(s,index){s.round=Math.max(0,Math.min(s.limit-1,index));s.roundStartScore=s.score;s.roundSeed=s.seed;s.failed=false;s.escapedTarget=null;s.time=0;s.hits=0;s.roundPoints=0;s.roundBonus=0;s.roundMisses=0;s.roundPenalty=0;s.finished=false;s.ended=false;s.targets=[];s.fx=[];const d=rounds[s.round],W=s.width,base=s.gentle?62:52;
 for(let i=0;i<d.n;i++){
  let x=W/2,y=350,r=base;const col=d.cols||4,rows=Math.ceil(d.n/col);
  if(['wall','wave'].includes(d.mode)){r=Math.min(base,(W-160)/(col*2+1),470/(rows*2+1));x=90+(i%col+.5)*(W-180)/col;y=130+(Math.floor(i/col)+.5)*470/rows;}
  if(d.mode==='row'){x=W*(i+1)/4;y=350;r=Math.min(base,W/9);}
  if(d.mode==='center')r=s.gentle?88:76;
  if(d.mode==='triangle'){const row=i<1?0:i<3?1:2,col=i-(row===0?0:row===1?1:3);x=W/2+(col-row/2)*Math.min(150,(W-160)/3);y=190+row*150;r=Math.min(base,60);}
  if(d.mode==='corners'){x=i%2?W-110:110;y=i<2?165:560;r=Math.min(base,65);}
  if(['fade','one','bounce','mix'].includes(d.mode)){
   let best=null;for(let k=0;k<100;k++){const p={x:95+rnd(s)*(W-190),y:155+rnd(s)*420};const dist=Math.min(...s.targets.map(t=>Math.hypot(t.x-p.x,t.y-p.y)),Infinity);if(!best||dist>best.dist)best={...p,dist};if(dist>r*2+18)break;}x=best.x;y=best.y;if(d.mode==='mix')r=i%3===0?40:52;
  }
  if(d.mode==='doubleStack'){x=W/2+Math.cos(i*.95)*100;y=350+Math.sin(i*.95)*85;r=base+5;}
  if(d.mode==='fall3'||d.mode==='fall7'){const lane=(d.n===3?[0,2,1]:[0,3,6,2,5,1,4])[i];r=Math.min(base,d.n===3?70:48);x=90+(lane+.5)*(W-180)/d.n;y=110-r;}
  if(d.mode==='orbit'){const angle=i*Math.PI*2/d.n;x=W/2+Math.cos(angle)*Math.min(W*.33,300);y=350+Math.sin(angle)*210;r=43;}
  const speed=(s.gentle?65:110)*(d.mode==='mix'?1.25:1),a=rnd(s)*Math.PI*2;
  s.targets.push({id:i,x,y,r,homeX:x,homeY:y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,angle:i*Math.PI*2/d.n,alive:true,primedUntil:0,primeX:0,primeY:0,remindAt:0,prompted:false,pair:d.mode==='doubleStack'||d.mode==='mix'&&i%3===0,spawnAt:i*(d.n===3?.65:.45),fallSpeed:(s.gentle?105:140)*(d.n===7?1.15:1),fade:d.mode==='fade'||d.mode==='mix'&&i%3===1});
 }
 return s;
}
function create(seed=7,gentle=true,width=1100,limit=14){const s={seed:seed>>>0,gentle,width:Math.max(600,width),limit:Math.max(1,Math.min(14,Math.round(limit)||14)),round:0,score:0,hits:0,time:0,totalTime:0,targets:[],fx:[],finished:false,ended:false};return setup(s,0);}
function bonus(s){return Math.max(0,100-Math.floor(s.time*(s.gentle?5:8)));}
function falling(s){return ['fall3','fall7'].includes(rounds[s.round].mode);}
function present(s,t){return t.alive&&(!falling(s)||(s.time>=t.spawnAt&&t.y+t.r>=114&&t.y-t.r<=625))&&(rounds[s.round].mode!=='one'||t===s.targets.find(x=>x.alive));}
function opacity(s,t){if(!t.fade)return 1;const cycle=s.gentle?5:3.8,raw=.5+.5*Math.cos((s.time/cycle+t.id*.13)*Math.PI*2);return Math.max(0,Math.min(1,(raw-.25)/.6));}
function available(s,t){return present(s,t)&&opacity(s,t)>.22;}
function pointsAt(distance,radius){const zone=Math.min(4,Math.floor(Math.max(0,distance/radius)*5));return 50-zone*10;}
function hit(s,x,y){if(s.finished||s.ended||s.failed||falling(s)&&(y<114||y>625)||x<0||x>s.width||y<0||y>H)return null;for(let i=s.targets.length-1;i>=0;i--){const t=s.targets[i],distance=Math.hypot(t.x-x,t.y-y);if(!available(s,t)||distance>t.r)continue;
 if(t.pair&&(!(t.primedUntil>s.time)||Math.hypot(t.primeX-x,t.primeY-y)>Math.max(18,t.r*.6))){t.primedUntil=s.time+(s.gentle?.8:.6);t.primeX=x;t.primeY=y;t.remindAt=s.time+(s.gentle?.45:.35);t.prompted=false;s.fx=s.fx.filter(f=>f.targetId!==t.id);return {kind:'prime',x:t.x,y:t.y,points:0,bonus:0,finished:false,ended:false};}
 s.fx=s.fx.filter(f=>f.targetId!==t.id);t.alive=false;t.primedUntil=0;t.remindAt=0;s.hits++;const points=pointsAt(distance,t.r);s.score+=points;s.roundPoints+=points;s.finished=s.hits===rounds[s.round].n;s.roundBonus=s.finished?bonus(s):0;s.score+=s.roundBonus;s.ended=s.finished&&s.round===s.limit-1;const event={kind:'hit',x:t.x,y:t.y,points,bonus:s.roundBonus,finished:s.finished,ended:s.ended};s.fx.push({...event,r:t.r,life:1});return event;}s.score-=5;s.roundMisses++;s.roundPenalty+=5;const miss={kind:'miss',x,y,points:-5,bonus:0,finished:false,ended:false};s.fx.push({...miss,r:18,life:1});return miss;}
function step(s,dt){dt=Math.min(.05,Math.max(0,dt));s.fx.forEach(f=>f.life-=dt*.7);s.fx=s.fx.filter(f=>f.life>0);if(s.finished||s.ended||s.failed)return;s.time+=dt;s.totalTime+=dt;const d=rounds[s.round];for(const t of s.targets){if(!t.alive)continue;if(falling(s)){if(s.time<t.spawnAt)continue;t.y+=t.fallSpeed*dt;if(t.y-t.r>625){s.failed=true;s.escapedTarget=t.id;return;}continue;}if(t.pair&&t.remindAt&&s.time>=t.remindAt&&!t.prompted){t.prompted=true;s.fx.push({kind:'remind',targetId:t.id,x:t.x,y:t.y,r:t.r,life:1,points:0});}if(d.mode==='bounce'||d.mode==='mix'){t.x+=t.vx*dt;t.y+=t.vy*dt;if(t.x<t.r+24||t.x>s.width-t.r-24){t.x=Math.max(t.r+24,Math.min(s.width-t.r-24,t.x));t.vx*=-1;}if(t.y<t.r+105||t.y>625-t.r){t.y=Math.max(t.r+105,Math.min(625-t.r,t.y));t.vy*=-1;}}else if(d.mode==='orbit'){const a=t.angle+s.time*(s.gentle?.22:.36);t.x=s.width/2+Math.cos(a)*Math.min(s.width*.33,300);t.y=350+Math.sin(a)*210;}else if(d.mode==='wave'){t.x=t.homeX+Math.sin(s.time*(s.gentle?.65:1)+t.id*.4)*22;t.y=t.homeY+Math.cos(s.time*.7+t.id*.4)*13;}}

}
function resize(s,width){width=Math.max(600,width);const ratio=width/s.width;for(const t of s.targets){t.x*=ratio;t.homeX*=ratio;t.r=Math.min(t.r,(width-80)/12);}s.width=width;}
function retry(s){if(!s.failed||!falling(s))return false;s.score=s.roundStartScore;s.seed=s.roundSeed;setup(s,s.round);return true;}
function next(s){if(!s.finished||s.ended||s.failed)return false;setup(s,s.round+1);return true;}
window.ClickSpeedCore=Object.freeze({H,rounds,create,setup,hit,step,bonus,available,present,opacity,pointsAt,resize,next,retry,falling});})();
