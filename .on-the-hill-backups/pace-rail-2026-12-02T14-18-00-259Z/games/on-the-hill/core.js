/* Original two-sided downhill runner. All distances are in rail-local units. */
((g)=>{'use strict';
 const LANE=34,FLIP=.16,PLAYER=11,BLOCK=15;
 function create(seed=1,gentle=true,startDistance=0){startDistance=Number.isFinite(startDistance)?Math.max(0,startDistance):0;const s={seed:seed>>>0||1,gentle:!!gentle,distance:startDistance,time:0,score:0,side:-1,from:-1,to:-1,flipAge:FLIP,lateral:-1,rows:[],nextZ:startDistance+420,nextId:0,ended:false,hit:null};fill(s);return s;}
 function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
 function speed(s){return s.gentle?Math.min(175,100+s.distance/300):Math.min(270,145+s.distance/230);}
 function fill(s){while(s.nextZ<s.distance+1500){const side=random(s)<.5?-1:1;s.rows.push({id:s.nextId++,z:s.nextZ,side,ringSide:-side,collected:false,passed:false});s.nextZ+=(s.gentle?205:180)+random(s)*(s.gentle?100:80);}}
 function flip(s){if(s.ended||s.flipAge<FLIP)return false;s.from=s.side;s.side=-s.side;s.to=s.side;s.flipAge=0;return true;}
 function step(s,dt){const events=[];if(s.ended||!Number.isFinite(dt)||dt<=0)return events;dt=Math.min(dt,.05);s.time+=dt;s.distance+=speed(s)*dt;s.flipAge=Math.min(FLIP,s.flipAge+dt);const u=s.flipAge/FLIP;s.lateral=s.from+(s.to-s.from)*(u*u*(3-2*u));
  for(const r of s.rows){const z=r.z-s.distance;
   if(Math.abs(z)<PLAYER+BLOCK&&Math.abs(s.lateral*LANE-r.side*LANE)<PLAYER+BLOCK){s.ended=true;s.hit=r.id;events.push({kind:'hit',row:r.id});break;}
   if(!r.collected&&Math.abs(z)<PLAYER+13&&Math.abs(s.lateral*LANE-r.ringSide*LANE)<PLAYER+13){r.collected=true;s.score++;events.push({kind:'ring',side:r.ringSide});}
   if(z < -45)r.passed=true;
  }
  s.rows=s.rows.filter(r=>r.z>s.distance-300);fill(s);return events;
 }
 function stretch(s){return 1+Math.floor(s.distance/1800);}
 g.OnTheHillCore=Object.freeze({create,step,flip,speed,stretch,LANE,FLIP,PLAYER,BLOCK});
})(typeof window!=='undefined'?window:globalThis);
