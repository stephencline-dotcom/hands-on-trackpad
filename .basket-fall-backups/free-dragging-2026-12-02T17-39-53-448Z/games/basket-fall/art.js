((g)=>{'use strict';const C=g.BasketFallCore;
function box(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}}
function circle(c,x,y,r,fill){c.beginPath();c.arc(x,y,r,0,7);c.fillStyle=fill;c.fill();}
function transform(w,h){const scale=Math.min(w/C.W,h/C.H);return{scale,x:(w-C.W*scale)/2,y:(h-C.H*scale)/2};}
function railGeometry(b){if(b.fixed||!b.track?.points?.length)return null;const pts=b.track.points,first=pts[0],last=pts.at(-1),len=Math.hypot(last.x-first.x,last.y-first.y)||1,dx=(last.x-first.x)/len,dy=(last.y-first.y)/len,nx=-dy,ny=dx,ca=Math.cos(b.a),sa=Math.sin(b.a),pad=Math.abs(nx*ca+ny*sa)*b.w/2+Math.abs(-nx*sa+ny*ca)*b.h/2+18;return{pts,first,last,dx,dy,nx,ny,ox:nx*pad,oy:ny*pad};}
function trackHandle(b){const rail=railGeometry(b);return rail?{x:b.x+rail.ox,y:b.y+rail.oy}:null;}
function ball(c,x,y,a,r=18){c.save();c.translate(x,y);c.rotate(a);c.shadowColor='#8a4b3e55';c.shadowBlur=9;c.shadowOffsetY=4;const grad=c.createRadialGradient(-7,-8,1,0,0,r);grad.addColorStop(0,'#ffd16b');grad.addColorStop(.5,'#ff9c34');grad.addColorStop(1,'#da6027');circle(c,0,0,r,grad);c.shadowBlur=0;c.shadowOffsetY=0;c.strokeStyle='#843b26';c.lineWidth=1.8;c.beginPath();c.arc(0,0,r,0,7);c.moveTo(-r,0);c.lineTo(r,0);c.moveTo(0,-r);c.lineTo(0,r);c.stroke();for(const side of [-1,1]){c.beginPath();c.moveTo(side*10,-14);c.bezierCurveTo(side*-8,-6,side*-8,6,side*10,14);c.stroke();}circle(c,-7,-8,3,'#fff5c277');c.restore();}
function draw(c,w,h,s,ui){const clock=ui.clock||0,reduced=ui.reduced,t=transform(w,h),chapter=Math.floor((ui.index||0)/5),wall=['#b8f0e8','#d1d5ff','#ffe6ab','#bde5ff'][chapter];const bg=c.createLinearGradient(0,0,0,h);bg.addColorStop(0,wall);bg.addColorStop(.55,'#fff0c1');bg.addColorStop(1,'#f6bc78');c.fillStyle=bg;c.fillRect(0,0,w,h);
 // Full-size gym scenery fills the viewport around the puzzle.
 c.fillStyle='#ffffff33';for(let x=20;x<w;x+=95)c.fillRect(x,0,30,h*.35);c.strokeStyle='#dba17244';c.lineWidth=2;for(let y=h*.4;y<h;y+=40){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}c.save();c.translate(t.x,t.y);c.scale(t.scale,t.scale);
 c.globalAlpha=.55;c.strokeStyle='#fff9dc';c.lineWidth=5;c.beginPath();c.ellipse(450,C.H-35,365,42,0,0,7);c.stroke();c.beginPath();c.moveTo(450,C.H-50);c.lineTo(450,C.H);c.stroke();c.globalAlpha=1;
 // Bright bunting and two smiling score stars, away from the block controls.
 c.strokeStyle='#679b9c';c.lineWidth=2;c.beginPath();c.moveTo(235,24);c.quadraticCurveTo(450,58,665,24);c.stroke();const pennants=['#f475a5','#ffcc4b','#5dc9ca','#9681dc'];for(let i=0;i<10;i++){const x=245+i*43,y=27+13*Math.sin(i/9*Math.PI);c.fillStyle=pennants[i%4];c.beginPath();c.moveTo(x,y);c.lineTo(x+30,y+2);c.lineTo(x+12,y+27);c.closePath();c.fill();}
 for(const x of [80,820]){const sway=reduced?0:Math.sin(clock*1.5+x)*3;circle(c,x,85+sway,26,'#ffda55');circle(c,x-8,81+sway,2.5,'#8e6c42');circle(c,x+8,81+sway,2.5,'#8e6c42');c.strokeStyle='#8e6c42';c.lineWidth=2;c.beginPath();c.arc(x,87+sway,8,.15,Math.PI-.15);c.stroke();}
 // Blue release ledge stays large enough for a small hand to click.
 if(s.phase==='plan'){const pulse=ui.active&&!reduced?(Math.sin(clock*3)+1)*.5:0;c.save();c.shadowColor='#22becb';c.shadowBlur=8+pulse*12;box(c,s.spawn.x-49,s.spawn.y+21,98,15,7,'#31c5d0','#267b95');c.shadowBlur=0;c.fillStyle='#e3ffff';c.beginPath();c.moveTo(s.spawn.x-6,s.spawn.y+24);c.lineTo(s.spawn.x+7,s.spawn.y+28);c.lineTo(s.spawn.x-6,s.spawn.y+32);c.closePath();c.fill();c.restore();}
 // Visible guide rails show the legal slider stops, without highlighting answers.
 if(s.phase==='plan')for(const b of s.blocks){const rail=railGeometry(b);if(!rail)continue;const {pts,first,last,dx,dy,nx,ny,ox,oy}=rail,chosen=b.id===ui.selected;
 c.save();c.lineCap='round';c.beginPath();c.moveTo(first.x+ox,first.y+oy);c.lineTo(last.x+ox,last.y+oy);c.strokeStyle=chosen?'#fff2a3':'#fffdf4';c.lineWidth=9;c.stroke();c.strokeStyle=chosen?'#b58c27':'#4e96a3';c.lineWidth=2.5;c.setLineDash([6,5]);c.stroke();c.setLineDash([]);
 c.beginPath();c.moveTo(b.x,b.y);c.lineTo(b.x+ox,b.y+oy);c.strokeStyle='#3d819b66';c.lineWidth=2;c.stroke();
 for(const pt of pts){const current=pt.x===b.x&&pt.y===b.y;circle(c,pt.x+ox,pt.y+oy,current?6.5:5.5,current?'#368aa7':'#fffdf5');c.strokeStyle='#49879a';c.lineWidth=1.8;c.beginPath();c.arc(pt.x+ox,pt.y+oy,current?6.5:5.5,0,7);c.stroke();}
 c.strokeStyle='#4e96a3';c.lineWidth=2;for(const [pt,d] of [[first,-1],[last,1]]){const x=pt.x+ox+d*10*dx,y=pt.y+oy+d*10*dy;c.beginPath();c.moveTo(x-d*5*dx+4*nx,y-d*5*dy+4*ny);c.lineTo(x,y);c.lineTo(x-d*5*dx-4*nx,y-d*5*dy-4*ny);c.stroke();}c.restore();}
 for(const b of s.blocks){c.save();c.translate(b.x,b.y);c.rotate(b.a);c.shadowColor='#6e685b55';c.shadowBlur=10;c.shadowOffsetY=7;const grad=c.createLinearGradient(0,-b.h/2,0,b.h/2);grad.addColorStop(0,b.fixed?'#e988ac':'#65bcc4');grad.addColorStop(1,b.fixed?'#b54f81':'#286b86');c.fillStyle=grad;c.strokeStyle=b.fixed?'#963b71':'#24566d';c.lineWidth=3;
 if(b.shape==='triangle'){if(b.mirror)c.scale(-1,1);c.beginPath();c.moveTo(-b.w/2,b.h/2);c.lineTo(b.w/2,b.h/2);c.lineTo(-b.w/2,-b.h/2);c.closePath();c.fill();c.stroke();}else box(c,-b.w/2,-b.h/2,b.w,b.h,6,grad,c.strokeStyle);c.shadowBlur=0;c.shadowOffsetY=0;
 c.strokeStyle='#d4ffff88';c.lineWidth=2;c.beginPath();c.moveTo(-b.w/2+7,b.shape==='triangle'?b.h/2-6:-b.h/2+6);c.lineTo(b.w/2-7,b.shape==='triangle'?b.h/2-6:-b.h/2+6);c.stroke();
 if(b.fixed){box(c,-7,-4,14,12,3,'#fff1c4');c.strokeStyle='#fff1c4';c.beginPath();c.arc(0,-4,5,Math.PI,0);c.stroke();}else{for(const x of [-8,0,8])circle(c,x,b.shape==='triangle'?b.h/2-10:0,2.1,'#d9ffff');}
 if(b.id===ui.selected){c.strokeStyle='#ffe05b';c.lineWidth=4;c.setLineDash([7,5]);c.beginPath();c.roundRect(-b.w/2-6,-b.h/2-6,b.w+12,b.h+12,8);c.stroke();c.setLineDash([]);}c.restore();}
 if(s.phase==='plan')for(const b of s.blocks){const p=trackHandle(b);if(!p)continue;circle(c,p.x,p.y,11,'#fffdf5');circle(c,p.x,p.y,8,b.id===ui.selected?'#e6b83f':'#3789a3');circle(c,p.x-2.5,p.y,1.4,'#fff');circle(c,p.x+2.5,p.y,1.4,'#fff');}
 const bx=s.basket.x,by=s.basket.y;
 // Hanging net, rim, backboard and a soft shadow give the hoop depth.
 c.fillStyle='#a36b4c22';c.beginPath();c.ellipse(bx+14,by+58,65,11,0,0,7);c.fill();box(c,bx-64,by-34,128,13,6,'#fcf6dd','#d2b985');box(c,bx-25,by-32,50,8,3,'#eea787');
 c.strokeStyle='#fffdf5';c.lineWidth=3;for(let i=0;i<=8;i++){const x=bx-47+i*11.75;c.beginPath();c.moveTo(x,by+3);c.quadraticCurveTo(bx+(x-bx)*.9,by+25,bx+(x-bx)*.65,by+43);c.stroke();}for(let i=0;i<4;i++){c.beginPath();c.ellipse(bx,by+10+i*10,46-i*5,6,0,0,Math.PI);c.stroke();}
 const b=s.ball;ball(c,s.phase==='won'?bx:b.x,s.phase==='won'?by+24:b.y,b.angle);
 c.strokeStyle='#d94b7c';c.lineWidth=8;c.beginPath();c.ellipse(bx,by,49,10,0,0,7);c.stroke();c.strokeStyle='#ffb5cf';c.lineWidth=2;c.beginPath();c.ellipse(bx,by-2,47,8,0,Math.PI,Math.PI*2);c.stroke();
 if(s.phase==='won'){for(let i=0;i<18;i++){const a=i*2.4+clock*.8,r=35+(i%5)*13;circle(c,bx+Math.cos(a)*r,by-25+Math.sin(a)*r*.6,3+(i%2),pennants[i%4]);}}
 c.restore();}
g.BasketFallArt=Object.freeze({draw,transform,trackHandle});
})(typeof window!=='undefined'?window:globalThis);
