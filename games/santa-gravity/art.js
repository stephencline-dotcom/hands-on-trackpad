/* Original crisp canvas artwork. No external pictures, fonts or tracking. */
((g)=>{'use strict';const C=g.SantaGravityCore;
function round(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}}
function circle(c,x,y,r,fill){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();}
function santa(c,x,y,side,t,air,pose){c.save();c.translate(x-side*(pose?.bob||0),y);c.transform(0,-1,side,0,0,0);const stride=pose?.stride??(air?0:Math.sin(t*25));
 function arm(back){c.save();c.translate(back?-11:12,0);c.rotate(air?(back?.7:-1.1):(back?1:-1)*stride*.75-.2);round(c,-5,0,11,15,5,back?'#b92744':'#e43750');c.translate(0,13);c.rotate(-.6-Math.max(0,stride*(back?-1:1))*.45);round(c,-5,-1,11,15,5,back?'#b92744':'#e43750');round(c,-6,10,13,7,3,'#fff9e8');circle(c,0,20,6,'#ffceb0');c.restore();}
 // Far arm and sack sit behind the coat. Opposite arms and legs swing together.
 arm(true);c.save();c.rotate(-.18+stride*.04);round(c,-29,-10,27,34,12,'#c4973d','#966c25');c.restore();
 for(const leg of [-1,1]){const foot=pose?.legs?.[leg===-1?0:1]||{x:leg*7,y:59},hip={x:leg*7,y:23},knee={x:(hip.x+foot.x)/2+10,y:(hip.y+foot.y)/2-2};c.lineCap='round';c.lineJoin='round';c.strokeStyle=leg<0?'#b62743':'#e83d53';c.lineWidth=11;c.beginPath();c.moveTo(hip.x,hip.y);c.lineTo(knee.x,knee.y);c.lineTo(foot.x,foot.y-7);c.stroke();round(c,foot.x-6,foot.y-5,21,5,2,'#243e52');round(c,foot.x-4,foot.y-8,11,4,2,'#fff8e5');}
 round(c,-19,-7,38,37,13,'#ea4053','#a62842');round(c,-19,15,38,7,2,'#304458');round(c,-5,14,11,10,2,'#ffdb6f');round(c,-2,17,5,4,1,'#304458');arm(false);
 circle(c,0,-16,20,'#fff6e7');circle(c,3,-20,16,'#ffd0ad');
 c.beginPath();c.moveTo(-17,-32);c.quadraticCurveTo(-8,-60,17,-39);c.lineTo(25,-28);c.quadraticCurveTo(3,-40,-17,-32);c.fillStyle='#ee4053';c.fill();circle(c,26,-29,7,'#fff9eb');round(c,-18,-35,38,9,4,'#fff9eb');
 c.beginPath();c.moveTo(-17,-18);c.quadraticCurveTo(-23,7,1,10);c.quadraticCurveTo(22,2,20,-18);c.quadraticCurveTo(8,-5,-17,-18);c.fillStyle='#fffdf1';c.fill();
 circle(c,10,-20,2,'#253d4e');circle(c,0,-20,2,'#253d4e');circle(c,7,-14,4,'#f39b8f');c.strokeStyle='#be6d64';c.lineWidth=1.5;c.beginPath();c.arc(7,-10,4,0,Math.PI);c.stroke();c.restore();}
function gift(c,x,y,id,t){c.save();c.translate(x,y);c.rotate(Math.sin(t*3+id)*.05);c.shadowColor='#ffe187';c.shadowBlur=16;round(c,-15,-13,30,27,4,id%2?'#eb6dac':'#f4c14d','#fff6d9');c.shadowBlur=0;round(c,-3,-13,6,27,1,'#fff8d8');round(c,-16,-4,32,5,1,'#fff8d8');c.strokeStyle='#fff8d8';c.lineWidth=3;c.beginPath();c.ellipse(-5,-17,6,3,.5,0,Math.PI*2);c.ellipse(5,-17,6,3,-.5,0,Math.PI*2);c.stroke();c.restore();}
function draw(c,w,h,s,t,reduced,particles){c.clearRect(0,0,w,h);const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#17365b');sky.addColorStop(.6,'#387899');sky.addColorStop(1,'#92d6dc');c.fillStyle=sky;c.fillRect(0,0,w,h);
 // Wide snowy landscape surrounds a tall, readable central climb.
 const scale=Math.min(h/760,w/460),cx=w/2,py=h*.64;
 for(let i=0;i<55;i++){const x=(i*127.19)%w,y=(i*91.7+s.distance*.08)%h;circle(c,x,y,i%4===0?2:1,'#e9fbff');}
 circle(c,w*.83,h*.13,Math.min(29,h*.06),'#fff1bb');
 for(let layer=0;layer<2;layer++){c.beginPath();c.moveTo(0,h);for(let x=0;x<=w+80;x+=80)c.lineTo(x,h*(.65+layer*.14)-Math.sin(x*.009+layer)*h*.07);c.lineTo(w,h);c.fillStyle=layer?'#a8dae0':'#6bacc0';c.fill();}
 for(let i=0;i<12;i++){let x=(i*w/11),y=h*.95,sz=h*(.10+(i%3)*.03);c.beginPath();c.moveTo(x,y-sz);c.lineTo(x-sz*.35,y);c.lineTo(x+sz*.35,y);c.closePath();c.fillStyle='#3e869a';c.fill();c.beginPath();c.moveTo(x,y-sz);c.lineTo(x-sz*.22,y-sz*.35);c.lineTo(x,y-sz*.43);c.lineTo(x+sz*.22,y-sz*.35);c.closePath();c.fillStyle='#edfaff';c.fill();}
 c.save();c.translate(cx,py);c.scale(scale,scale);
 const top=-py/scale,bottom=(h-py)/scale;
 const canyon=c.createLinearGradient(-155,0,155,0);canyon.addColorStop(0,'#214d70');canyon.addColorStop(.5,'#376d88');canyon.addColorStop(1,'#214d70');c.fillStyle=canyon;c.fillRect(-155,top,310,bottom-top);
 for(const side of [-1,1]){c.save();c.scale(side,1);c.fillStyle='#506c88';c.fillRect(155,top,60,bottom-top);c.fillStyle='#79c7df';c.fillRect(155,top,22,bottom-top);c.fillStyle='#e5fbff';c.fillRect(155,top,7,bottom-top);
 const offset=s.distance%95;for(let y=top-100+offset;y<bottom+100;y+=95){round(c,179,y,35,76,5,'#637e95');c.beginPath();c.moveTo(156,y+15);c.lineTo(144,y+27);c.lineTo(156,y+40);c.fillStyle='#e5fbff';c.fill();c.strokeStyle='#9be0ef';c.lineWidth=2;c.beginPath();c.moveTo(165,y);c.lineTo(173,y+64);c.stroke();}c.restore();}
 for(const r of s.rows){const y=-(r.z-s.distance);if(y<top-150||y>bottom+100)continue;
 if(r.kind==='ice'){const x=r.side<0?-155:155-r.depth;round(c,x,y-r.half,r.depth,r.half*2,5,['#8edbec','#b1e6ee','#6ec4e0'][r.style%3],'#defaff');c.fillStyle='#efffff';c.fillRect(x+2,y-r.half+2,r.depth-4,7);c.strokeStyle='#5daecb';c.lineWidth=2;c.beginPath();c.moveTo(x+12,y+14);c.lineTo(x+23,y-9);c.lineTo(x+33,y+4);c.stroke();}
 else{if(r.mount==='wall'){const hubX=r.side<0?-157:137;round(c,hubX,y-9,20,18,4,'#668ca5','#cef6ff');}c.save();c.translate(C.obstacleX(s,r),y);c.rotate(reduced?0:t*2.5);c.beginPath();for(let j=0;j<32;j++){const a=j*Math.PI/16,rad=j%2?23:32;c.lineTo(Math.cos(a)*rad,Math.sin(a)*rad);}c.closePath();c.fillStyle='#aab9c9';c.fill();c.strokeStyle='#edf6ff';c.lineWidth=2;c.stroke();circle(c,0,0,16,'#617b96');circle(c,0,0,6,'#e9f6ff');c.restore();}
 if(r.gift&&!r.collected){const p=C.giftPosition(s,r);gift(c,p.x,p.y,r.id,t);}}
 if(s.flipAge<C.FLIP){for(let j=4;j>0;j--)circle(c,s.x+(s.from-s.x)*j*.12,6,j*2,'#ffffff33');}
 if(s.ended){circle(c,s.x,0,48,'#ffd96766');c.strokeStyle='#fff1ac';c.lineWidth=3;c.beginPath();c.arc(s.x,0,44,0,Math.PI*2);c.stroke();}
 santa(c,s.x,0,s.side,t,s.flipAge<C.FLIP,{...C.pose(s),legs:[C.legPose(s,-1),C.legPose(s,1)]});
 for(const p of particles){c.globalAlpha=Math.max(0,p.life);circle(c,p.side*C.LANE+p.x,p.y,p.size,p.color);}c.globalAlpha=1;c.restore();}
 g.SantaGravityArt=Object.freeze({draw,santa,gift});
})(typeof window!=='undefined'?window:globalThis);
