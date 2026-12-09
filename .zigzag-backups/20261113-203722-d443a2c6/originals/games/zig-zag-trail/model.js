/* World geometry is independent of viewport size. Shared by gameplay and tests. */
(function(root){
  'use strict';
  const levels=[
    {name:'Cloud Garden',turns:8,width:106,speed:78,sky:['#5fbfcf','#d6f6e5'],top:'#91e6c2',side:'#328b92',edge:'#e9ffb4',accent:'#fff199'},
    {name:'Coral Coast',turns:12,width:94,speed:88,sky:['#ed9f98','#ffe9b2'],top:'#9ce9e5',side:'#338da6',edge:'#e7ffff',accent:'#fff0a6'},
    {name:'Twilight Peaks',turns:16,width:82,speed:98,sky:['#6c65a7','#edb7b2'],top:'#bfb5f5',side:'#655395',edge:'#f3d4ff',accent:'#fff09f'},
    {name:'Starlight Summit',turns:20,width:74,speed:108,sky:['#111e50','#6573a8'],top:'#83c9ed',side:'#385c92',edge:'#bcf8ff',accent:'#ffea8b'}
  ];
  function pathFor(level){const points=[{x:0,y:0}];for(let i=0;i<=level.turns;i++){const last=points.at(-1),length=190+((i*47+level.turns*11)%90);points.push({x:last.x+(i%2===0?length:0),y:last.y+(i%2===1?length:0)});}return points;}
  function distance(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);}
  function create(index){const level=levels[index];return {index,level,path:pathFor(level),segment:0,x:0,y:0,axis:0,checkpoint:0,collected:new Set(),correct:0,misses:0,gems:0,fall:0,finished:false};}
  function remaining(s){const next=s.path[s.segment+1];return s.segment%2===0?next.x-s.x:next.y-s.y;}
  function canTurn(s){return s.segment<s.level.turns && Math.hypot(s.x-s.path[s.segment+1].x,s.y-s.path[s.segment+1].y)<=s.level.width*.59;}
  function turn(s){if(s.finished)return false;if(canTurn(s)&&s.axis===s.segment%2){const next=s.path[s.segment+1];s.x=next.x;s.y=next.y;s.segment++;s.axis=s.segment%2;s.correct++;if(!s.collected.has(s.segment)){s.collected.add(s.segment);s.gems++;}if(s.segment%4===0)s.checkpoint=s.segment;return true;}s.axis=1-s.axis;s.misses++;return false;}
  function step(s,dt){if(s.finished)return 'finished';s.x+=s.axis===0?s.level.speed*dt:0;s.y+=s.axis===1?s.level.speed*dt:0;
    const a=s.path[s.segment],b=s.path[s.segment+1];
    // A corner pad gives a forgiving window; only the current leg counts as road.
    if(distance(s,a,b)>s.level.width*.5-9){s.misses++;return 'fall';}
    if(s.segment===s.level.turns&&remaining(s)<20){s.finished=true;return 'finish';}return 'roll';}
  function retry(s){s.segment=s.checkpoint;s.x=s.path[s.segment].x;s.y=s.path[s.segment].y;s.axis=s.segment%2;s.fall=0;s.finished=false;}
  const api={levels,pathFor,distance,create,remaining,canTurn,turn,step,retry};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ZigZagModel=api;
})(typeof window!=='undefined'?window:globalThis);
