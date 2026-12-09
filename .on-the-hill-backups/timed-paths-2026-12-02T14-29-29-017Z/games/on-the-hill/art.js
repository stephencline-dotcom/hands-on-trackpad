((g)=>{'use strict';
const LANE=g.OnTheHillCore.LANE;
const colors=[['#cbb8f5','#f7e8fe','#9f7cce','#715f9c'],['#aadcea','#edfff3','#66abae','#457f97'],['#ffd7bd','#fff2cf','#dfaa81','#b47c89']];
function round(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}}
function draw(c,w,h,s,clock,reduced,particles){const palette=colors[Math.floor((s.distance||0)/2700)%colors.length],grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,palette[0]);grad.addColorStop(1,palette[1]);c.fillStyle=grad;c.fillRect(0,0,w,h);
 c.save();c.globalAlpha=.3;for(let layer=0;layer<3;layer++){c.beginPath();c.moveTo(0,h);const base=h*(.62+layer*.12),amp=h*(.15-layer*.025);for(let x=-100;x<=w+100;x+=70){const y=base-Math.abs(Math.sin((x+s.distance*(.04+layer*.025))/310+layer))*amp;c.lineTo(x,y);}c.lineTo(w,h);c.closePath();c.fillStyle=layer%2?palette[2]:'#fff';c.fill();}c.restore();
 const angle=w<h*.8?1.12:.88,tx=Math.cos(angle),ty=Math.sin(angle),nx=-ty,ny=tx,cx=w*.48,cy=h*.53,scale=Math.min(1.45,Math.max(1,h/480));
 c.save();c.translate(cx,cy);c.rotate(angle);c.scale(scale,scale);
 // Rail runs off both edges; small stitched markers slide under the character.
 const railGrad=c.createLinearGradient(0,-14,0,14);railGrad.addColorStop(0,'#4e436f');railGrad.addColorStop(.45,'#514971');railGrad.addColorStop(1,'#322e53');round(c,-2500,-13,5000,26,10,railGrad);
 c.strokeStyle='#cbbced66';c.lineWidth=2;for(let t=-1200;t<1600;t+=90){const x=t-(s.distance%90);c.beginPath();c.moveTo(x,-8);c.lineTo(x+26,-8);c.stroke();}
 for(const row of s.rows){const x=row.z-s.distance;if(x<-800||x>1400)continue;
  const y=row.side*LANE;c.save();c.translate(x,y);round(c,-15,-15,30,30,5,'#746294','#413458');round(c,-9,-9,18,18,3,'#a38cb9');c.fillStyle='#ffe7a5';c.beginPath();c.moveTo(-9,-12);c.lineTo(-2,-12);c.lineTo(11,1);c.lineTo(11,8);c.closePath();c.fill();c.restore();
  if(!row.collected){const ry=row.ringSide*LANE;c.save();c.shadowColor='#fffbc3';c.shadowBlur=10;c.strokeStyle='#fffce4';c.lineWidth=5;c.beginPath();c.arc(x,ry,12,0,Math.PI*2);c.stroke();c.shadowBlur=0;c.strokeStyle='#ffcb54';c.lineWidth=2;c.beginPath();c.arc(x,ry,7.5,0,Math.PI*2);c.stroke();c.restore();}
 }
 const y=s.lateral*LANE,jump=s.flipAge<.16?Math.sin(s.flipAge/.16*Math.PI)*9:0;
 c.save();c.translate(0,y);c.rotate((s.to>0?1:-1)*jump*.02);
 if(!reduced){c.globalAlpha=.25;for(let i=0;i<4;i++){round(c,-30-i*17,y*.02+Math.sin(clock*7+i)*4,5,5,2,'#ffffff');}c.globalAlpha=1;}
 c.shadowColor='#27a9a966';c.shadowBlur=14;c.shadowOffsetY=0;round(c,-13,-13,26,26,7,s.ended?'#f4a7aa':'#6ce4da','#f3ffff');c.shadowBlur=0;c.shadowOffsetY=0;
 round(c,-8,-9,13,4,2,'#d7fff5');c.fillStyle='#34596d';c.beginPath();c.arc(5,-2,2,0,Math.PI*2);c.fill();c.beginPath();c.arc(6,5,3,0,Math.PI);c.strokeStyle='#34596d';c.lineWidth=1.5;c.stroke();c.restore();c.restore();
 for(const p of particles){c.globalAlpha=Math.max(0,p.life);c.fillStyle=p.color;c.beginPath();c.arc(cx+nx*p.side*LANE*scale+p.x,cy+ny*p.side*LANE*scale+p.y,p.size,0,7);c.fill();}c.globalAlpha=1;
 // Ambient stars and cloud puffs stay outside the central action.
 c.fillStyle='#ffffff77';for(let i=0;i<7;i++){const x=(i*211+91)%Math.max(1,w),y=35+(i*57)%(Math.max(90,h*.3));c.beginPath();c.arc(x,y,2+(i%2),0,7);c.fill();}
}
g.OnTheHillArt=Object.freeze({draw});
})(typeof window!=='undefined'?window:globalThis);
