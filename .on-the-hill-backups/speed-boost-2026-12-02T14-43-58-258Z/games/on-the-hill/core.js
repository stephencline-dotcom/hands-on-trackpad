/* Two-sided runner: track distances, timed pace and twelve course patterns. */
((g)=>{'use strict';
 const LANE=27,FLIP=.16,PLAYER=11,BLOCK=15;
 const patterns=[[-1,-1,1,1,-1,1],[-1,1,-1,1,-1,1],[-1,-1,1,1,-1,-1],[-1,-1,-1,1,1,1],[-1,1,1,-1,1,1],[-1,-1,1,-1,-1,1],[-1,1,-1,-1,1,-1],[-1,1,1,1,-1,1],[-1,-1,1,-1,1,1],[-1,1,-1,1,1,-1],[-1,-1,-1,1,-1,1],[-1,1,1,-1,-1,1]];
 const rhythms=[[1.1,1.1,1.1,1.1,1.1,1.1],[1,1,1.3,1,1,1.3],[.95,1.4,.95,1.4,.95,1.4],[.95,.95,1.5,.95,.95,1.5],[1.4,.95,.95,1.4,.95,.95],[1.25,1,.95,1.25,1,.95],[.9,1.1,1.5,.9,1.1,1.5],[1.5,.9,1,.95,1.3,.95],[1.1,.9,1.4,.95,1.3,1],[1.3,.95,1.3,.95,1.3,.95],[.9,.95,1,1.45,1.1,1.3],[1.4,.95,1.15,.95,1.4,1.15]];
 function create(seed=1,gentle=true,startDistance=0){startDistance=Number.isFinite(startDistance)?Math.max(0,startDistance):0;const s={seed:seed>>>0||1,gentle:!!gentle,distance:startDistance,time:0,score:0,side:-1,from:-1,to:-1,flipAge:FLIP,lateral:-1,rows:[],nextZ:startDistance+420,nextId:0,patternSide:1,challengeCount:0,ended:false,hit:null};fill(s);return s;}
 function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
 function paceStage(s){return Math.floor((s.time+1e-8)/10);}
 function speed(s){return s.gentle?Math.min(356,140+paceStage(s)*24):Math.min(430,180+paceStage(s)*28);}
 // Leave the opening roomy. Later, occasional short bursts have a long recovery gap.
 function fill(s){while(s.nextZ<s.distance+1500){const group=Math.floor(s.nextId/6)%12,slot=s.nextId%6;if(slot===0)s.patternSide=random(s)<.5?-1:1;
  if(s.time>=20&&s.nextId%12===8){
   const z=s.nextZ,side=random(s)<.5?-1:1,gap=s.gentle?158:145,trap=s.challengeCount++%2===0;
   for(let i=0;i<3;i++){const obstacleSide=trap?(i===1?null:side):(i%2?-side:side);s.rows.push({id:s.nextId++,z:z+i*gap,side:obstacleSide,ringSide:trap&&i===1?side:-obstacleSide,kind:group,challenge:trap?'sandwich':'quick-switch',collected:false,passed:false});}
   s.nextZ=z+2*gap+(s.gentle?370:340);continue;
  }
  const side=patterns[group][slot]*s.patternSide;s.rows.push({id:s.nextId++,z:s.nextZ,side,ringSide:-side,kind:group,collected:false,passed:false});s.nextZ+=(s.gentle?230:210)*rhythms[group][slot]+random(s)*20;
 }}
 function flip(s){if(s.ended||s.flipAge<FLIP)return false;s.from=s.side;s.side=-s.side;s.to=s.side;s.flipAge=0;return true;}
 function step(s,dt){const events=[];if(s.ended||!Number.isFinite(dt)||dt<=0)return events;dt=Math.min(dt,.05);s.distance+=speed(s)*dt;s.time+=dt;s.flipAge=Math.min(FLIP,s.flipAge+dt);const u=s.flipAge/FLIP;s.lateral=s.from+(s.to-s.from)*(u*u*(3-2*u));
  for(const r of s.rows){const z=r.z-s.distance;
   if(r.side!==null&&Math.abs(z)<PLAYER+BLOCK&&Math.abs(s.lateral*LANE-r.side*LANE)<PLAYER+BLOCK){s.ended=true;s.hit=r.id;events.push({kind:'hit',row:r.id});break;}
   if(!r.collected&&Math.abs(z)<PLAYER+13&&Math.abs(s.lateral*LANE-r.ringSide*LANE)<PLAYER+13){r.collected=true;s.score++;events.push({kind:'ring',side:r.ringSide});}
   if(z < -45)r.passed=true;
  }
  s.rows=s.rows.filter(r=>r.z>s.distance-300);fill(s);return events;
 }
 function stretch(s){return 1+Math.floor(s.distance/1800);}
 g.OnTheHillCore=Object.freeze({create,step,flip,speed,paceStage,stretch,LANE,FLIP,PLAYER,BLOCK});
})(typeof window!=='undefined'?window:globalThis);
