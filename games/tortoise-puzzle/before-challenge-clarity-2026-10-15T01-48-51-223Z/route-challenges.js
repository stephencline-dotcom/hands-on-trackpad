/* Medium/Long extensions. All movement uses the existing paused game clock. */
(function(root){
'use strict';
const P=root.TortoisePuzzles,L=root.TortoiseLateChallenges,smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const setLength=P.setJourneyLength;
P.setJourneyLength=function(value){const length=setLength(value);if(length==='short')return length;
 P.bank=P.bank.map(row=>row.map(p=>{p=JSON.parse(JSON.stringify(p));const v=p.version-1,stop=p.sourceStop;
 if(stop===10&&length==='medium'||stop===12&&length==='long'){
  const original=p.stations[0];p.title='The runaway supply cart';p.goalText='Hold the cart still, load the right rock, then send it to the gate.';p.support=length==='long'?'solve':'practice';p.links=[];
  p.stations=[{...original,kind:'cart',x:410,width:400,inputs:[],outputs:[],unlock:null,cartStart:240+v*12,cartEnd:665,cartMass:v%3===0?1:2,rockLeft:v%2===0}];
 }
 if(stop===16){p.title='Mend the river raft';p.goalText='Open the river gate, repair the leak, then help Tortoise sail.';for(const s of p.stations)if(s.kind==='raft'){s.leaky=true;s.plugX=165+(v%3)*34;s.plugY=265+(v%2)*28;s.leakSide=v%2?1:-1;}}
 // Later counterweights are collected from a supply ledge across the scene.
 if(stop>=3)for(const s of p.stations)if(s.kind==='gate'&&!s.reuseRock){s.deliveryX=140+v*18;s.deliveryY=265+(v%2)*35;}
 return p;}));return length;
};
const create=P.create,action=P.action,step=P.step,hint=P.hint;
P.create=function(p){const st=create(p);for(const s of st.stations){s.braked=false;s.loaded=false;s.patchProgress=0;s.plugged=false;s.cartClock=0;s.failureProgress=0;s.cartGate=0;}return st;};
function fail(st,s,message){st.status='failed';st.attempts++;st.message=message;s.cartEscaped=s.kind==='cart';s.leakFailed=!!s.leaky;return false;}
P.action=function(st,i,part){const s=st.stations[i];if(!s||st.status!=='playing')return false;
 if(s.leaky&&part==='plug'&&!s.plugged&&!s.prepared){s.plugged=true;s.patchProgress=0;st.moves++;st.message='The plug fits! Watch the water stop before untying the rope.';return true;}
 if(s.leaky&&part==='sail'&&(!s.plugged||s.patchProgress<1))return fail(st,s,'The raft is still leaking. Fit the wooden plug and let it settle before sailing.');
 if(s.kind!=='cart')return action(st,i,part);
 if(s.ready||s.prepared)return false;
 if(part==='brake'&&!s.braked&&!s.loaded){s.braked=true;st.message='The wheel is held. Which rock is heavy enough for the gate?';}
 else if((part==='small'||part==='large')&&!s.loaded){
  if(!s.braked)return fail(st,s,'The cart rolled away! Put the wooden stopper against its wheel before loading the rock.');
  if((part==='small'?1:2)<s.cartMass)return fail(st,s,'That rock is too light for this gate. Look at the weight marks beside the gate.');
  s.loaded=true;s.cargo=part;st.message='The rock is aboard. Lift the wooden stopper to send the cart down the track.';
 }else if(part==='release'&&s.braked){if(!s.loaded){st.message='Load a rock before releasing the cart.';return false;}s.prepared=true;s.phase='moving';s.progress=0;s.braked=false;st.message='Follow the cart! The rock will press the gate pad.';}
 else return false;
 st.moves++;return true;
};
P.step=function(st,dt){dt=Math.max(0,Math.min(dt,.05));
 if(st.status==='playing')for(const s of st.stations){if(s.leaky&&s.plugged)s.patchProgress=Math.min(1,s.patchProgress+dt/.8);if(s.kind==='cart'&&s.phase==='moving')s.progress-=dt/1.05-dt/4.8;}
 else if(st.status==='failed')for(const s of st.stations)if(s.cartEscaped||s.leakFailed)s.failureProgress=Math.min(1,s.failureProgress+dt/1.5);
 step(st,dt);
};
P.hint=function(st){const c=st.stations.findIndex(s=>s.kind==='cart'&&!s.ready);if(c>=0){const s=st.stations[c];if(s.prepared)return null;return{index:c,part:!s.braked?'brake':!s.loaded?(s.cartMass===1?'small':'large'):'release',text:!s.braked?'Move the wooden stopper against the cart wheel before loading it.':!s.loaded?'Move a rock from the supply ledge into the cart. Match the gate’s weight marks.':'The cart is loaded. Click the stopper to release it down the track.'};}
 const river=st.stations.findIndex(s=>s.riverGate&&!s.prepared);if(river>=0)return hint(st);
 const leak=st.stations.findIndex(s=>s.leaky&&!s.plugged);if(leak>=0)return{index:leak,part:'plug',text:'Water is leaking through the raft! Move the wooden plug into the dark hole before sailing.'};return hint(st);
};
const oldPoint=L.point,oldCustom=L.isCustom,oldRender=L.render;
L.isCustom=s=>s.kind==='cart'||s.leaky||oldCustom(s);
L.point=function(s,part){if(s.deliveryX&&/^weight/.test(part))return{x:s.deliveryX+(part==='weight'?0:(Number(part.slice(6))-1)*58),y:s.deliveryY,to:{x:s.x+s.width*.62,y:370}};
 if(s.leaky&&part==='plug')return{x:s.plugX,y:s.plugY,to:{x:s.x+s.leakSide*18,y:415}};
 if(s.kind==='cart'){const rockX=s.rockLeft?120:845;return{brake:{x:140,y:350,to:{x:s.cartStart-25,y:374}},small:{x:rockX,y:250,to:{x:s.cartStart,y:335}},large:{x:rockX+68,y:250,to:{x:s.cartStart,y:335}},release:{x:s.cartStart-25,y:374}}[part]||null;}return oldPoint(s,part);};
L.render=function(s,i,button,rock,plank,gate){if(s.kind!=='cart')return oldRender(s,i,button,rock,plank,gate);
 const t=s.progress,roll=s.cartEscaped?smooth(s.failureProgress):smooth(t/.62),cx=s.cartStart+(s.cartEnd-s.cartStart)*roll,cy=350+24*roll,gateOpen=smooth((t-.79)/.21),endRock=smooth((t-.62)/.17),rockX=cx+endRock*80,rockY=cy-34+endRock*20-Math.sin(endRock*Math.PI)*35;
 const stop=(x,y)=>`<path d="M${x-22},${y+14}h42l-5,-27h-12Z" fill="#d7a052" stroke="#805831" stroke-width="4"/><path d="M${x-10},${y+7}h20" stroke="#ffe4a3" stroke-width="3"/>`;
 const drag=(part,shape,label,tx,ty,w=72,h=62)=>`<rect class="drop-target" data-drop="${i}:${part}" x="${tx}" y="${ty}" width="${w}" height="${h}" rx="10"/>`+button(s,i,part,shape,label,'draggable');
 let a=`<path d="M${s.cartStart-65},380L${s.cartEnd+90},404" stroke="#775337" stroke-width="10"/><path d="M${s.cartStart-65},374L${s.cartEnd+90},398" stroke="#e2c58c" stroke-width="5"/>`;
 for(let n=0;n<12;n++)a+=`<path d="M${s.cartStart-45+n*41},375l-4,19" stroke="#826143" stroke-width="7"/>`;
 a+=gate(770,gateOpen)+`<path d="M745,385V205H800V${315-110*gateOpen}" fill="none" stroke="#dfc596" stroke-width="5"/><ellipse cx="745" cy="385" rx="34" ry="12" fill="${gateOpen>.9?'#a3d976':'#ffd15d'}" stroke="#805b36" stroke-width="4"/>`;
 a+=`<g transform="translate(${cx},${cy})"><ellipse cy="41" rx="62" ry="7" fill="#594831" opacity=".18"/>${[-35,35].map(wx=>`<g transform="translate(${wx},27) rotate(${(cx-s.cartStart)*2})"><circle r="18" fill="#ad7946" stroke="#5f4931" stroke-width="5"/><path d="M-13,0h26M0,-13v26M-9,-9l18,18M-9,9l18,-18" stroke="#efd49c" stroke-width="3"/><circle r="5" fill="#65472c"/></g>`).join('')}${plank(-57,0,114)}<path d="M-52,-25v25M52,-25v25" stroke="#835b36" stroke-width="7"/><path d="M-52,-18h104" stroke="#d6a867" stroke-width="13"/></g>`;
 if(s.loaded)a+=`<g transform="translate(${rockX},${rockY}) rotate(${endRock*300}) scale(${s.cargo==='large'?1.2:.8})">${rock(0,0)}</g>`;
 const rx=s.rockLeft?120:845;
 a+=plank(Math.min(rx,rx+68)-40,276,148)+`<path d="M${rx-30},299v35M${rx+90},299v35" stroke="#997047" stroke-width="6"/>`;
 if(!s.loaded&&!s.prepared){for(const [part,px,scale]of [['small',rx,.8],['large',rx+68,1.2]])a+=drag(part,`<g transform="translate(${px},250) scale(${scale})">${rock(0,0)}</g>`,'Load the '+part+' rock into the cart',s.cartStart-47,300,94,63);}
 if(!s.prepared){if(!s.braked)a+=drag('brake',stop(140,350),'Move the wooden stopper against the cart wheel',s.cartStart-50,353,52,44);else a+=s.loaded?button(s,i,'release',stop(s.cartStart-25,374),'Lift the stopper to send the loaded cart'):stop(s.cartStart-25,374);}
 a+=Array.from({length:s.cartMass},(_,n)=>`<circle cx="${790+n*19}" cy="265" r="7" fill="#ffdd7a" stroke="#84643c" stroke-width="2"/>`).join('');
 a+=`<text x="510" y="469" class="station-label" text-anchor="middle">THE SUPPLY CART</text>`;
 return `<g data-machine="${i}">${a}</g>`;
};
root.TortoiseRouteChallenges={raftArt(s,i,button,plank){if(!s.leaky)return '';const b=P.raftGeometry(s),hx=b.center+s.leakSide*18,hy=b.deck+17,patch=smooth(s.patchProgress),flow=1-patch;let a='';
 if(!s.plugged){a+=`<ellipse cx="${hx}" cy="${hy}" rx="12" ry="8" fill="#273b38" stroke="#b78449" stroke-width="4"/>`;a+=`<rect class="drop-target" data-drop="${i}:plug" x="${hx-23}" y="${hy-21}" width="46" height="42" rx="9"/>`+button(s,i,'plug',`<g transform="translate(${s.plugX},${s.plugY}) rotate(-18)">${plank(-21,-9,42)}<path d="M-12,-6l24,12M-12,6l24,-12" stroke="#8a633d" stroke-width="2"/></g>`,'Fit the wooden plug into the leaking raft','draggable');}
 else a+=`<g transform="translate(${hx},${hy-12*(1-patch)})">${plank(-20,-9,40)}</g>`;
 if(flow>.001){a+=`<path d="M${hx},${hy+3}q${18*s.leakSide},8 ${24*s.leakSide},29" fill="none" stroke="#b7f3ff" stroke-width="${4*flow}" opacity="${flow}"/>`;for(let n=0;n<5;n++){const f=(s.progress*3+(s.animationTime||0)*1.7+n/5)%1;a+=`<ellipse cx="${hx+s.leakSide*(18+f*15)}" cy="${hy+18+f*37}" rx="${3*(1-f)+1}" ry="4" fill="#d7faff" opacity="${flow*(1-f)}"/>`;}}
 return a;
}};
const clockStep=P.step;P.step=function(st,dt){if(st.status==='playing')for(const s of st.stations)if(s.leaky)s.animationTime=(s.animationTime||0)+Math.max(0,Math.min(.05,dt));clockStep(st,dt);};
})(window);
