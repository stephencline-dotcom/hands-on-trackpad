(()=>{'use strict';const C=window.ClickSpeedCore;
function circle(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function rounded(c,x,y,w,h,r,color){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
function target(c,t,time,reduced){c.save();c.translate(t.x,t.y);c.shadowColor='#8b3d733d';c.shadowBlur=12;c.shadowOffsetY=6;circle(c,0,0,t.r+5,'#fff9e8');c.shadowColor='transparent';for(const [size,color]of [[1,'#f35b62'],[.8,'#fffdf0'],[.6,'#ec4f66'],[.4,'#fffdf0'],[.2,'#ffcf56']])circle(c,0,0,t.r*size,color);c.strokeStyle='#b92f59';c.lineWidth=2;c.beginPath();c.arc(0,0,t.r,0,Math.PI*2);c.stroke();c.globalAlpha*=.7;c.fillStyle='white';c.beginPath();c.ellipse(-t.r*.3,-t.r*.42,t.r*.24,t.r*.1,-.65,0,Math.PI*2);c.fill();if(t.pair){c.lineWidth=5;c.strokeStyle=t.primed?'#f4aa32':'#824d9a';c.beginPath();c.arc(0,0,t.r+8,.1,Math.PI*1.85);c.stroke();rounded(c,-23,t.r-15,46,26,10,t.primed?'#ffe097':'#f0defa');c.fillStyle='#654277';c.textAlign='center';c.font='bold 16px sans-serif';c.fillText(t.primed?'↖ 2':'×2',0,t.r+4);}c.restore();}
function draw(c,w,h,s,time,reduced){const W=s.width;c.save();c.scale(w/W,h/C.H);
 const bg=c.createLinearGradient(0,0,0,720);bg.addColorStop(0,'#ffe7ab');bg.addColorStop(.55,'#fff4d4');bg.addColorStop(1,'#f5d8bf');c.fillStyle=bg;c.fillRect(0,0,W,720);
 c.save();c.globalAlpha=.2;c.fillStyle='#fff';for(let i=-3;i<18;i++){c.beginPath();c.moveTo(W/2,315);c.lineTo(i*W/12,-20);c.lineTo((i+.55)*W/12,-20);c.closePath();c.fill();}c.restore();
 // Carnival bunting and a low stage keep targets clear and easy to see.
 c.strokeStyle='#bf8280';c.lineWidth=3;c.beginPath();c.moveTo(0,22);c.quadraticCurveTo(W/2,100,W,22);c.stroke();for(let i=0;i<Math.ceil(W/70);i++){const x=i*70+28,y=22+Math.sin(x/W*Math.PI)*33;c.fillStyle=['#ef6e7c','#63baac','#9d8aca','#efba50'][i%4];c.beginPath();c.moveTo(x-22,y);c.lineTo(x+22,y+3);c.lineTo(x+4,y+38);c.closePath();c.fill();}
 rounded(c,24,98,W-48,541,30,'#ffffff38');c.strokeStyle='#e0b790';c.lineWidth=2;c.setLineDash([3,10]);c.strokeRect(42,114,W-84,508);c.setLineDash([]);
 c.fillStyle='#805962';c.textAlign='center';c.font='bold 24px sans-serif';c.fillText(C.rounds[s.round].title,W/2,90);
 if(C.falling(s)){c.save();c.fillStyle='#ffffffaa';for(const x of [W*.18,W*.5,W*.82]){c.beginPath();c.ellipse(x,130,65,21,0,0,Math.PI*2);c.fill();}c.restore();c.save();c.beginPath();c.rect(42,114,W-84,511);c.clip();}
 for(const t of s.targets)if(C.present(s,t)){c.save();c.globalAlpha=C.opacity(s,t);target(c,{...t,primed:t.primedUntil>s.time},time,reduced);c.restore();}
 if(C.falling(s))c.restore();
 for(const f of s.fx){c.save();c.globalAlpha=f.life;c.strokeStyle=f.kind==='miss'?'#d64c65':'#e7a42b';c.lineWidth=5;c.beginPath();c.arc(f.x,f.y,f.r*(1+(1-f.life)*.5),0,Math.PI*2);c.stroke();c.font='bold 28px sans-serif';c.fillStyle=f.kind==='miss'?'#bf254e':'#267e78';const label=f.kind==='remind'?(s.targets.find(t=>t.id===f.targetId)?.primedUntil>s.time?'Click again!':'Double-click!'):(f.points>0?'+':'−')+Math.abs(f.points);c.fillText(label,Math.max(85,Math.min(W-85,f.x)),Math.max(145,Math.min(610,f.y-30-(1-f.life)*45)));c.restore();}
 rounded(c,Math.max(20,W/2-240),661,Math.min(480,W-40),36,18,'#fff8e9');c.fillStyle='#8b6a64';c.font='bold 17px sans-serif';c.fillText(C.falling(s)?'Catch every target before it falls away!':'Bullseye +50 · Edge +10 · Miss −5',W/2,685);
 c.restore();}
window.ClickSpeedArt=Object.freeze({draw,target});})();
