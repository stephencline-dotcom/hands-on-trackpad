/* Santa's climb: fixed-step collision checks in world coordinates, independent of screen size. */
((g)=>{'use strict';
 const WALL=155,LANE=132,RADIUS=18,HALF=40,FLIP=.26;
 function rng(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
 function speed(s){const n=Math.min(14,Math.floor(s.time/10));return (s.gentle?215:275)+n*(s.gentle?18:23);}
 function create(seed=1,gentle=true,startDistance=0){const s={seed:seed>>>0||1,gentle:!!gentle,distance:Math.max(0,startDistance),time:0,score:0,presents:0,x:-LANE,side:-1,from:-LANE,flipAge:FLIP,rows:[],nextZ:Math.max(0,startDistance)+780,nextId:0,ended:false,hit:null};fill(s);return s;}
 function fill(s){while(s.nextZ<s.distance+1750){const n=s.nextId++,side=rng(s)<.5?-1:1,late=s.nextZ>2200,kind=late&&n%5===3?'saw':'ice',style=n%12,depth=kind==='ice'?(style%4===0?76:40+(style%3)*15):0;const r={id:n,z:s.nextZ,side,kind,style,depth,half:kind==='saw'?29:26,gift:kind==='ice'&&n%3!==2,collected:false};s.rows.push(r);const base=s.gentle?380:320; s.nextZ+=Math.max(s.gentle?300:285,base-Math.floor(s.time/10)*6)+rng(s)*90;}}
 function flip(s){if(s.ended)return false;s.from=s.x;s.side=-s.side;s.flipAge=0;return true;}
 function obstacleX(s,r){return r.kind==='saw'?Math.sin(s.time*1.7+r.id)*38:r.side*(WALL-r.depth/2);}
 // One position for painting and collecting: gift is 105 world units ABOVE its ledge.
 function giftPosition(s,r){return {x:-r.side*LANE,y:-(r.z-s.distance)-105};}
 function pose(s){const air=s.flipAge<FLIP,phase=s.time*25;return {air,stride:air?0:Math.sin(phase),bob:air?0:Math.abs(Math.cos(phase))*2.5};}
 function touchesGift(s,r){const p=giftPosition(s,r),bob=pose(s).bob,dx=p.x-s.x,dy=p.y+bob;
  // Solid torso and face only, never the glow or the empty space around swinging limbs.
  const torso=Math.abs(dx)<28&&dy+14>-2&&dy-13<24;
  const nearX=Math.max(-15,Math.min(15,-dx)),nearY=Math.max(-13,Math.min(14,-18-dy));
  const head=Math.hypot(dx+nearX,dy+nearY+18)<13;
  return torso||head;
 }
 function step(s,dt){const events=[];if(s.ended||!Number.isFinite(dt)||dt<=0)return events;let remaining=Math.min(.1,dt);while(remaining>1e-8&&!s.ended){const h=Math.min(1/120,remaining);remaining-=h;s.time+=h;s.distance+=speed(s)*h;s.score=Math.floor(s.distance/12);s.flipAge=Math.min(FLIP,s.flipAge+h);const u=s.flipAge/FLIP,blend=u*u*(3-2*u);s.x=s.from+(s.side*LANE-s.from)*blend;
 for(const r of s.rows){const z=r.z-s.distance;if(Math.abs(z)<HALF+r.half){const x=obstacleX(s,r);const hit=r.kind==='saw'?Math.hypot((s.x-x)/(RADIUS+27),z/(HALF+27))<1:Math.abs(s.x-x)<RADIUS+r.depth/2;if(hit){s.ended=true;s.hit=r.id;events.push({kind:'hit'});break;}}
 if(r.gift&&!r.collected&&touchesGift(s,r)){r.collected=true;s.presents++;events.push({kind:'gift',side:-r.side});}}
 s.rows=s.rows.filter(r=>r.z>s.distance-400);fill(s);}
 return events;}
 function stretch(s){return 1+Math.floor(s.time/10);}
 g.SantaGravityCore=Object.freeze({create,step,flip,speed,stretch,obstacleX,giftPosition,touchesGift,pose,WALL,LANE,RADIUS,HALF,FLIP});
})(typeof window!=='undefined'?window:globalThis);
