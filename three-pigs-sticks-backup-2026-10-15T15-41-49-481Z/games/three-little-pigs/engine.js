/* Three Little Pigs, Chapter One. Pure rules shared by the game and checks. */
(function(root){
'use strict';
const slots=[
 {id:'wall-left',kind:'wall',x:493,y:354,w:78,h:168},
 {id:'wall-middle',kind:'wall',x:574,y:354,w:78,h:168},
 {id:'wall-right',kind:'wall',x:655,y:354,w:78,h:168},
 {id:'roof-left',kind:'roof',x:500,y:226,w:148,h:110},
 {id:'roof-right',kind:'roof',x:648,y:226,w:148,h:110},
 {id:'door',kind:'door',x:574,y:395,w:66,h:116}
];
const levels=[
 {title:'A wall of straw',intro:'Slide a straw bundle into a wall space.',need:['wall-left','wall-middle','wall-right'],built:[],guided:true},
 {title:'A roof for Pig',intro:'Add the roof and door. Then invite Pig inside.',need:['roof-left','roof-right','door'],built:['wall-left','wall-middle','wall-right'],guided:true},
 {title:'Build it yourself!',intro:'Build a whole straw house. Get Pig safely inside.',need:slots.map(s=>s.id),built:[],guided:false}
];
function create(level=0,variant=0){const definition=levels[level];if(!definition)throw Error('Unknown level');return {level,variant,placed:[...definition.built],phase:'build',pigInside:false,gateOpen:false};}
function allowed(s,kind){return kind==='wall'||['wall-left','wall-middle','wall-right'].every(id=>s.placed.includes(id));}
function place(s,id){const slot=slots.find(p=>p.id===id);if(s.phase!=='build'||!slot||s.placed.includes(id)||!levels[s.level].need.includes(id))return {ok:false,reason:'Choose an empty building space.'};if(!allowed(s,slot.kind))return {ok:false,reason:'Build all three wall sections first. They hold up the roof and door.'};s.placed.push(id);return {ok:true,complete:complete(s)};}
function complete(s){return levels[s.level].need.every(id=>s.placed.includes(id));}
function nextSlot(s){return slots.find(p=>levels[s.level].need.includes(p.id)&&!s.placed.includes(p.id)&&allowed(s,p.kind));}
function invite(s){if(s.phase!=='build'||!complete(s))return false;s.phase=s.level===0?'success':'boarding';return true;}
function board(s){if(s.phase!=='boarding')return false;s.pigInside=true;s.phase=s.level===1?'success':'ready';return true;}
function blow(s){if(s.phase!=='ready'||!s.pigInside)return false;s.phase='wolf';return true;}
function collapse(s){if(s.phase!=='wolf')return false;s.phase='escape';s.pigInside=false;return true;}
function openGate(s){if(s.phase!=='escape')return false;s.gateOpen=true;s.phase='running';return true;}
const api={slots,levels,create,allowed,place,complete,nextSlot,invite,board,blow,collapse,openGate};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PigsEngine=api;
})(typeof window!=='undefined'?window:globalThis);
