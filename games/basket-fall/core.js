((g)=>{'use strict';
const R=18,W=900,H=540,polyCache=new WeakMap();
function polygon(b){const local=b.shape==='circle'?Array.from({length:24},(_,i)=>[Math.cos(i*Math.PI/12)*b.w/2,Math.sin(i*Math.PI/12)*b.h/2]):b.shape==='triangle'?[[-b.w/2,b.h/2],[b.w/2,b.h/2],[-b.w/2,-b.h/2]]:[[-b.w/2,-b.h/2],[b.w/2,-b.h/2],[b.w/2,b.h/2],[-b.w/2,b.h/2]],c=Math.cos(b.a),s=Math.sin(b.a);return local.map(([x,y])=>({x:b.x+(b.mirror?-x:x)*c-y*s,y:b.y+(b.mirror?-x:x)*s+y*c}));}
function inside(p,poly){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(((a.y>p.y)!==(b.y>p.y))&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes;}return yes;}
function create(level){const state={blocks:JSON.parse(JSON.stringify(level.blocks)),spawn:{...level.spawn},basket:{...level.basket},ball:{x:level.spawn.x,y:level.spawn.y,vx:0,vy:0,angle:0},visited:[],phase:'plan',time:0,acc:0,hits:0,trail:[],sceneTime:0,basketHome:{...level.basket},basketMotion:level.basketMotion?{...level.basketMotion}:null,floorLimit:level.floorLimit||level.basket.y-45};for(const b of state.blocks)if(b.motion){b.homeX=b.homeX??b.x;b.homeY=b.homeY??b.y;}updateMotion(state);return state;}
function release(s){if(s.phase!=='plan')return false;s.phase='fall';s.time=0;return true;}
function retry(s){s.ball={x:s.spawn.x,y:s.spawn.y,vx:0,vy:0,angle:0};s.phase='plan';s.visited=[];s.missReason=null;s.time=0;s.acc=0;s.lastHit=undefined;s.trail=[];s.sceneTime=0;for(const b of s.blocks){b.broken=false;delete b.brokenAt;}updateMotion(s);}
function move(s,id,x,y){if(s.phase!=='plan')return false;const b=s.blocks.find(b=>b.id===id);if(!b||b.fixed||!Number.isFinite(x)||!Number.isFinite(y))return false;const margin=Math.hypot(b.w,b.h)/2+6;b.x=Math.max(margin,Math.min(W-margin,x));b.y=Math.max(150,Math.min(s.floorLimit,y));polyCache.delete(b);return true;}

function updateMotion(s){for(const b of s.blocks)if(b.motion){const m=b.motion,offset=Math.sin(s.sceneTime*Math.PI*2/m.period+(m.phase||0))*m.amplitude;b.x=b.homeX+(m.axis==='x'?offset:0);b.y=b.homeY+(m.axis==='y'?offset:0);polyCache.delete(b);}if(s.basketMotion){const m=s.basketMotion;s.basket.x=s.basketHome.x+Math.sin(s.sceneTime*Math.PI*2/m.period+(m.phase||0))*m.amplitude;}}
function animate(s,dt){if(s.phase==='plan'&&Number.isFinite(dt)&&dt>0){s.sceneTime+=Math.min(dt,.05);updateMotion(s);}}

function collide(ball,b){let poly=polyCache.get(b);if(!poly){poly=polygon(b);polyCache.set(b,poly);}let best=Infinity,qx=0,qy=0;for(let i=0;i<poly.length;i++){const a=poly[i],z=poly[(i+1)%poly.length],dx=z.x-a.x,dy=z.y-a.y,t=Math.max(0,Math.min(1,((ball.x-a.x)*dx+(ball.y-a.y)*dy)/(dx*dx+dy*dy))),x=a.x+t*dx,y=a.y+t*dy,d=(ball.x-x)**2+(ball.y-y)**2;if(d<best){best=d;qx=x;qy=y;}}
 const within=inside(ball,poly),d=Math.sqrt(best);if(!within&&d>=R)return false;let nx,ny;if(d>.0001){nx=(ball.x-qx)/d;ny=(ball.y-qy)/d;if(within){nx=-nx;ny=-ny;}}else{nx=0;ny=-1;}const depth=within?R+d:R-d;ball.x+=nx*(depth+.05);ball.y+=ny*(depth+.05);const dot=ball.vx*nx+ball.vy*ny;if(dot<0){const restitution=1+(b.bounce??.3);ball.vx-=restitution*dot*nx;ball.vy-=restitution*dot*ny;const tangent=ball.vx*(-ny)+ball.vy*nx;ball.vx-=(-ny)*tangent*.018;ball.vy-=nx*tangent*.018;}return true;
}
function step(s,dt){const events=[];if(s.phase!=='fall'||!Number.isFinite(dt)||dt<=0)return events;s.acc+=Math.min(dt,.1);while(s.acc>=1/120&&s.phase==='fall'){const h=1/120;s.acc-=h;s.time+=h;s.sceneTime+=h;updateMotion(s);const ball=s.ball,oldY=ball.y;ball.vy+=740*h;ball.vx*=.9995;ball.x+=ball.vx*h;ball.y+=ball.vy*h;ball.angle+=ball.vx*h/R;
 for(let n=0;n<2;n++)for(const b of s.blocks)if(!b.broken&&collide(ball,b)&&n===0){if(b.breakable){b.broken=true;b.brokenAt=s.sceneTime;events.push({kind:'crumble'});}if(!s.visited.includes(b.id))s.visited.push(b.id);s.hits++;if(s.time-(s.lastHit||-1)>.1){events.push({kind:'bounce'});s.lastHit=s.time;}}
 if(ball.vy>0&&oldY<=s.basket.y&&ball.y>=s.basket.y&&Math.abs(ball.x-s.basket.x)<=29){s.phase='won';events.push({kind:'win'});break;}
 // Rounded rim ends stop sideways entry from counting as a basket.
 for(const side of [-1,1]){const dx=ball.x-(s.basket.x+side*48),dy=ball.y-s.basket.y,d=Math.hypot(dx,dy);if(d<R+5&&d>.001){const nx=dx/d,ny=dy/d;ball.x+=nx*(R+5-d);ball.y+=ny*(R+5-d);const dot=ball.vx*nx+ball.vy*ny;if(dot<0){ball.vx-=1.5*dot*nx;ball.vy-=1.5*dot*ny;}}}
 if(ball.y>H+60||ball.x<-90||ball.x>W+90||s.time>10){s.phase='miss';events.push({kind:'miss'});}
 }return events;}
g.BasketFallCore=Object.freeze({R,W,H,polygon,inside,create,release,retry,move,step,animate});
})(typeof window!=='undefined'?window:globalThis);
