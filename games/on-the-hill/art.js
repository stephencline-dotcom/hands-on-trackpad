((g)=>{'use strict';
const LANE=g.OnTheHillCore.LANE;
const colors=[['#cbb8f5','#f7e8fe','#9f7cce'],['#aadcea','#edfff3','#66abae'],['#ffd7bd','#fff2cf','#dfaa81'],['#c6eab7','#fff7cf','#83b3a1']];
function round(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}}
// Smooth bends keep one continuous rail. Distances and side offsets match the core.
function profile(index,z){switch(index){case 0:return 0;case 1:return 130*Math.sin(z/250);case 2:return -125*Math.sin(z/210);case 3:return 95*Math.sin(z/130);case 4:return 140*Math.sin(z/290)+22*Math.sin(z/90);case 5:return 115*Math.cos(z/180);case 6:return 70*Math.sin(z/110)+22*Math.sin(z/220);case 7:return 140*Math.tanh(1.7*Math.sin(z/300));case 8:return 135*Math.pow(Math.sin(z/290),3);case 9:return 100*Math.sin(z/210)+30*Math.sin(z/105);case 10:return 110*Math.sin(z/150)*Math.sin(z/430);default:return 125*Math.tanh(2*Math.sin(z/330))+25*Math.sin(z/110);}}
function route(time){const stage=Math.floor(Math.max(0,time)/10),index=stage%12,old=stage?((stage-1)%12):0,t=Math.min(1,Math.max(0,time-stage*10)/2.5),blend=t*t*(3-2*t);return z=>profile(old,z)*(1-blend)+profile(index,z)*blend;}
function polygon(c,points,fill,stroke){c.beginPath();points.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.closePath();c.fillStyle=fill;c.fill();c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}
function obstacle(c,kind){const ink='#494063',fill=['#9580ba','#ec9f75','#78b4ce','#bb86b6','#79b5a2','#b59a69','#8c9fce','#c985a5','#90ba73','#b8a071','#9a83bd','#76aeb2'][kind];
 c.lineWidth=2;c.strokeStyle=ink;c.fillStyle=fill;
 switch(kind){
 case 0:round(c,-15,-15,30,30,5,fill,ink);round(c,-9,-9,18,18,3,'#d6c4e9');break;
 case 1:polygon(c,[[-15,15],[0,-15],[15,15]],fill,ink);break;
 case 2:c.beginPath();c.arc(0,0,15,0,7);c.fill();c.stroke();break;
 case 3:polygon(c,[[0,-15],[15,0],[0,15],[-15,0]],fill,ink);break;
 case 4:polygon(c,Array.from({length:6},(_,i)=>[Math.cos(i*Math.PI/3)*15,Math.sin(i*Math.PI/3)*15]),fill,ink);break;
 case 5:round(c,-10,-15,20,30,9,fill,ink);break;
 case 6:polygon(c,[[-6,-15],[6,-15],[6,-6],[15,-6],[15,6],[6,6],[6,15],[-6,15],[-6,6],[-15,6],[-15,-6],[-6,-6]],fill,ink);break;
 case 7:polygon(c,Array.from({length:10},(_,i)=>{const a=i*Math.PI/5-Math.PI/2,r=i%2?8:15;return[Math.cos(a)*r,Math.sin(a)*r]}),fill,ink);break;
 case 8:round(c,-15,-15,12,30,5,fill,ink);round(c,3,-15,12,30,5,fill,ink);break;
 case 9:polygon(c,[[-15,-13],[0,-13],[15,0],[0,13],[-15,13],[-5,0]],fill,ink);break;
 case 10:polygon(c,Array.from({length:24},(_,i)=>{const a=i*Math.PI/12,r=i%3===1?11:15;return[Math.cos(a)*r,Math.sin(a)*r]}),fill,ink);break;
 default:round(c,-15,-15,30,30,12,fill,ink);round(c,-7,-6,14,21,6,'#51436b');
 }
 // A consistent bright warning stripe makes every new silhouette recognizable.
 c.strokeStyle='#fff1bb';c.lineWidth=3;c.beginPath();c.moveTo(-5,-5);c.lineTo(5,5);c.stroke();
}
function draw(c,w,h,s,clock,reduced,particles){const palette=colors[Math.floor((s.time||0)/30)%colors.length],grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,palette[0]);grad.addColorStop(1,palette[1]);c.fillStyle=grad;c.fillRect(0,0,w,h);
 c.save();c.globalAlpha=.3;for(let layer=0;layer<3;layer++){c.beginPath();c.moveTo(0,h);const base=h*(.62+layer*.12),amp=h*(.15-layer*.025);for(let x=-100;x<=w+100;x+=70)c.lineTo(x,base-Math.abs(Math.sin((x+s.distance*(.04+layer*.025))/310+layer))*amp);c.lineTo(w,h);c.closePath();c.fillStyle=layer%2?palette[2]:'#fff';c.fill();}c.restore();
 const angle=w<h*.8?1.12:.88,cx=w*.48,cy=h*.53,scale=Math.min(1.45,Math.max(1,h/480)),bend=route(s.time||0),origin=bend(s.distance),point=x=>bend(x+s.distance)-origin,slope=x=>(bend(x+s.distance+.5)-bend(x+s.distance-.5));
 function edge(x,n){const d=slope(x),len=Math.hypot(1,d);return[x-n*d/len,point(x)+n/len];}
 function place(x,n){c.translate(x,point(x));c.rotate(Math.atan(slope(x)));c.translate(0,n);}
 c.save();c.translate(cx,cy);c.rotate(angle);c.scale(scale,scale);
 c.beginPath();for(let x=-2500;x<=2500;x+=8){const p=edge(x,-13);if(x===-2500)c.moveTo(...p);else c.lineTo(...p);}for(let x=2500;x>=-2500;x-=8)c.lineTo(...edge(x,13));c.closePath();c.fillStyle='#51466f';c.fill();c.strokeStyle='#3c3458';c.lineWidth=1.5;c.stroke();
 c.strokeStyle='#cbbced80';c.lineWidth=2;for(let x=-1200-(s.distance%90);x<1600;x+=90){c.beginPath();for(let j=0;j<=24;j+=6){const p=edge(x+j,-8);if(!j)c.moveTo(...p);else c.lineTo(...p);}c.stroke();}
 for(const row of s.rows){const x=row.z-s.distance;if(x<-800||x>1400)continue;if(row.side!==null){c.save();place(x,row.side*LANE);obstacle(c,row.kind??0);c.restore();}
  if(!row.collected){c.save();place(x,row.ringSide*LANE);c.shadowColor='#fffbc3';c.shadowBlur=10;c.strokeStyle='#fffce4';c.lineWidth=5;c.beginPath();c.arc(0,0,12,0,Math.PI*2);c.stroke();c.shadowBlur=0;c.strokeStyle='#ffcb54';c.lineWidth=2;c.beginPath();c.arc(0,0,7.5,0,Math.PI*2);c.stroke();c.restore();}
 }
 c.save();place(0,s.lateral*LANE);const jump=s.flipAge<.16?Math.sin(s.flipAge/.16*Math.PI)*9:0;c.rotate((s.to>0?1:-1)*jump*.02);
 if(!reduced){c.globalAlpha=.25;for(let i=0;i<4;i++)round(c,-30-i*17,Math.sin(clock*7+i)*4,5,5,2,'#ffffff');c.globalAlpha=1;}
 c.shadowColor='#27a9a966';c.shadowBlur=14;round(c,-13,-13,26,26,7,s.ended?'#f4a7aa':'#6ce4da','#f3ffff');c.shadowBlur=0;round(c,-8,-9,13,4,2,'#d7fff5');c.fillStyle='#34596d';c.beginPath();c.arc(5,-2,2,0,7);c.fill();c.beginPath();c.arc(6,5,3,0,Math.PI);c.strokeStyle='#34596d';c.lineWidth=1.5;c.stroke();c.restore();c.restore();
 const playerAngle=angle+Math.atan(slope(0)),nx=-Math.sin(playerAngle),ny=Math.cos(playerAngle);
 for(const p of particles){c.globalAlpha=Math.max(0,p.life);c.fillStyle=p.color;c.beginPath();c.arc(cx+nx*p.side*LANE*scale+p.x,cy+ny*p.side*LANE*scale+p.y,p.size,0,7);c.fill();}c.globalAlpha=1;
 c.fillStyle='#ffffff77';for(let i=0;i<7;i++){const x=(i*211+91)%Math.max(1,w),y=35+(i*57)%Math.max(90,h*.3);c.beginPath();c.arc(x,y,2+(i%2),0,7);c.fill();}
}
g.OnTheHillArt=Object.freeze({draw,profile,route});
})(typeof window!=='undefined'?window:globalThis);
