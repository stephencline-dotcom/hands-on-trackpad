/* Santa's climb: fixed-step collision checks in world coordinates, independent of screen size. */
((g)=>{'use strict';
 const WALL=155,LANE=96,RADIUS=34,HALF=27,FLIP=.26;
 function rng(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
 function speed(s){const n=Math.min(14,Math.floor(s.time/5));return (s.gentle?215:275)+n*(s.gentle?20:26);}
 function create(seed=1,gentle=true,startDistance=0){const s={seed:seed>>>0||1,gentle:!!gentle,distance:Math.max(0,startDistance),time:0,score:0,presents:0,x:-LANE,side:-1,from:-LANE,flipAge:FLIP,rows:[],nextZ:Math.max(0,startDistance)+780,nextId:0,ended:false,hit:null};fill(s);return s;}
 function difficulty(height){return height<2200?0:height<6500?1:height<12500?2:3;}
 function fill(s){while(s.nextZ<s.distance+1750){const n=s.nextId++,stage=difficulty(s.nextZ),side=rng(s)<.5?-1:1;
  const blade=stage===1?n%5===3:stage===2?n%4===1:stage===3?[1,3,4].includes(n%6):false;
  const kind=blade?'saw':'ice',mount=blade&&((stage===2&&n%8===1)||(stage===3&&n%6!==3))?'wall':'center',style=n%12,depth=kind==='ice'?(style%4===0?76:40+(style%3)*15):0;
  s.rows.push({id:n,z:s.nextZ,side,kind,mount,stage,style,depth,half:kind==='saw'?29:26,gift:kind==='ice'&&n%3!==2,collected:false});
  const spacing=s.gentle?[380,340,315,295][stage]:[320,305,295,285][stage],extra=[90,70,55,40][stage];s.nextZ+=spacing+rng(s)*extra;
 }}
 function flip(s){if(s.ended)return false;s.from=s.x;s.side=-s.side;s.flipAge=0;return true;}
 function obstacleX(s,r){return r.kind==='saw'?(r.mount==='wall'?r.side*(WALL-24):Math.sin(s.time*1.7+r.id)*24):r.side*(WALL-r.depth/2);}
 // One position for painting and collecting: gift is 105 world units ABOVE its ledge.
 function giftPosition(s,r){return {x:-r.side*LANE,y:-(r.z-s.distance)-105};}
 function pose(s){const air=s.flipAge<FLIP,phase=s.time*25;return {air,stride:air?0:Math.sin(phase),bob:air?0:Math.abs(Math.cos(phase))*2.5};}
 // Boot soles stay on the wall during the planted part of each alternating step.
 function legPose(s,leg){const p=pose(s),phase=s.time*25,lift=p.air?10:Math.max(0,Math.sin(phase)*leg)*13;return {x:leg*7+(p.air?leg*10:Math.cos(phase)*leg*15),y:59+p.bob-lift};}
 function touchesGift(s,r){const p=giftPosition(s,r),bob=pose(s).bob;
  // Transform the gift into the SAME sideways coordinate system as the painted Santa.
  const dx=-p.y,dy=(p.x-(s.x-s.side*bob))*s.side;
  const torso=Math.abs(dx)<27&&dy+15>-2&&dy-15<24;
  const nearX=Math.max(-14,Math.min(14,-dx)),nearY=Math.max(-15,Math.min(15,-18-dy));
  return torso||Math.hypot(dx+nearX,dy+nearY+18)<13;
 }
 function step(s,dt){const events=[];if(s.ended||!Number.isFinite(dt)||dt<=0)return events;let remaining=Math.min(.1,dt);while(remaining>1e-8&&!s.ended){const h=Math.min(1/120,remaining);remaining-=h;s.time+=h;s.distance+=speed(s)*h;s.score=Math.floor(s.distance/12);s.flipAge=Math.min(FLIP,s.flipAge+h);const u=s.flipAge/FLIP,blend=u*u*(3-2*u);s.x=s.from+(s.side*LANE-s.from)*blend;
 for(const r of s.rows){const z=r.z-s.distance;if(Math.abs(z)<HALF+r.half){const x=obstacleX(s,r);const hit=r.kind==='saw'?Math.hypot((s.x-x)/(RADIUS+27),z/(HALF+27))<1:Math.abs(s.x-x)<RADIUS+r.depth/2;if(hit){s.ended=true;s.hit=r.id;events.push({kind:'hit'});break;}}
 if(r.gift&&!r.collected&&touchesGift(s,r)){r.collected=true;s.presents++;events.push({kind:'gift',side:-r.side});}}
 s.rows=s.rows.filter(r=>r.z>s.distance-400);fill(s);}
 return events;}
 function stretch(s){return 1+Math.floor(s.time/5);}
 g.SantaGravityCore=Object.freeze({create,step,flip,speed,stretch,obstacleX,giftPosition,touchesGift,pose,legPose,difficulty,WALL,LANE,RADIUS,HALF,FLIP});
})(typeof window!=='undefined'?window:globalThis);
