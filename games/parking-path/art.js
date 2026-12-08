(() => {
  'use strict';
  const {W, H, EDGE} = ParkingCore;
  const paints = {
    lime:   {body:'#b5d626', light:'#f6ff8b', dark:'#526a13', ink:'#d9f752', label:'lime'},
    aqua:   {body:'#22aaa9', light:'#89ffef', dark:'#13575e', ink:'#62f4e7', label:'teal'},
    coral:  {body:'#d65366', light:'#ffb5a2', dark:'#772b3f', ink:'#ff8c9a', label:'coral'},
    violet: {body:'#8a64cc', light:'#e3c5ff', dark:'#4a326f', ink:'#cea6ff', label:'purple'}
  };
  const symbols = ['●','◆','▲','■'];
  const scenery = document.createElement('canvas');
  scenery.width = W * 2;
  scenery.height = H * 2;
  const bg = scenery.getContext('2d');
  bg.scale(2, 2);

  function poly(c, points) {
    c.beginPath();
    points.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
    c.closePath();
  }
  function box(c,x,y,w,h,r,fill,stroke) {
    c.beginPath();
    c.roundRect(x,y,w,h,r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.stroke(); }
  }
  function shade(c,x1,y1,x2,y2,colors) {
    const g = c.createLinearGradient(x1,y1,x2,y2);
    colors.forEach(([stop,color]) => g.addColorStop(stop,color));
    return g;
  }

  function concrete(c,{x,y,w,h}) {
    const horiz = w >= h;
    const shadow = shade(c,x,y,x-17,y+39,[[0,'#10191aaa'],[1,'#151d2310']]);
    poly(c,[[x,y],[x+w,y],[x+w,y+h],[x+w-13,y+h+24],[x-16,y+h+24],[x-16,y+23]]);
    c.fillStyle = shadow;
    c.fill();
    box(c,x,y,w,h,2,shade(c,x,y,x,y+h,[[0,'#929991'],[.16,'#707771'],[.23,'#4d5554'],[1,'#313b3e']]),'#353e3e');
    c.fillStyle = '#bec2ac';
    c.fillRect(x+2,y+2,w-4,1);
    c.fillStyle = '#4c5655';
    c.fillRect(x+2,y+h-3,w-4,2);
    for(let i=14;i<(horiz?w:h)-6;i+=29){
      c.fillStyle = '#353d3d';
      if(horiz)c.fillRect(x+i,y+3,1,h-5);
      else c.fillRect(x+2,y+i,w-4,1);
    }
    for(const side of [0,1]){
      const xx=horiz?(side?x+w-10:x+3):x+3;
      const yy=horiz?y+3:(side?y+h-9:y+3);
      box(c,xx,yy,horiz?7:w-6,horiz?h-6:6,1,'#293336');
      c.fillStyle = '#e4bb53';
      if(horiz){c.fillRect(xx+1,yy+3,5,3);c.fillRect(xx+1,yy+h-14,5,3);}
      else {c.fillRect(xx+3,yy+1,3,4);c.fillRect(xx+w-14,yy+1,3,4);}
    }
  }

  function prepare(level, index) {
    const c = bg;
    c.fillStyle='#30383b';
    c.fillRect(0,0,W,H);
    box(c,EDGE,EDGE,W-2*EDGE,H-2*EDGE,4,shade(c,0,0,W,H,[[0,'#5f6667'],[.55,'#52595b'],[1,'#454f54']]));
    c.save();
    c.beginPath();c.rect(EDGE,EDGE,W-2*EDGE,H-2*EDGE);c.clip();
    let seed=653+index*133;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
    for(let i=0;i<6500;i++){
      const x=rand()*W,y=rand()*H;
      c.fillStyle=i%2?'#111c211c':'#fbfcdf15';
      c.fillRect(x,y,rand()*2+.35,rand()*1.1+.25);
    }
    for(const x of [16,W-18]){
      c.fillStyle='#f9dfa442';c.fillRect(x,29,1.2,H-58);
      for(let y=34;y<H-30;y+=62){
        c.fillStyle='#141f2277';c.fillRect(x-4,y,6,9);
        c.fillStyle='#73807f';c.fillRect(x-3,y+1,3,1);
        c.fillRect(x-3,y+4,3,1);c.fillRect(x-3,y+7,3,1);
      }
    }
    c.strokeStyle='#323b3b50';c.lineWidth=1;
    for(let i=0;i<10;i++){
      const x=rand()*W,y=rand()*H;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*23,y+3);c.lineTo(x+rand()*35,y+9);c.stroke();
    }
    level.walls.forEach(w=>concrete(c,w));
    c.restore();
    for(let i=0;i<H;i+=19){
      c.fillStyle=i%2?'#6e7370':'#4c5659';c.fillRect(1,i,8,18);c.fillRect(W-9,i,8,18);
    }
    c.fillStyle='#c5c4a955';
    c.fillRect(9,0,1,H);c.fillRect(W-10,0,1,H);
  }

  function bay(c,car,parked) {
    const {x,y,a}=car.bay,p=paints[car.color];
    c.save();c.translate(x,y);c.rotate(a);
    if(parked){
      c.lineWidth=2;
      box(c,-29,-20,58,40,8,p.ink+'38',p.ink+'90');
      c.shadowColor=p.ink;
      c.shadowBlur=16;
      c.lineWidth=2.6;
      box(c,-26,-17,52,34,6,p.body+'80',p.light);
      c.restore();
      return;
    }
    c.lineWidth=1.7;
    box(c,-26,-17,52,34,6,'#17262a37',p.ink);
    c.lineWidth=1;
    c.strokeStyle=p.ink;
    c.globalAlpha=.62;
    c.beginPath();c.moveTo(-7,0);c.lineTo(8,0);c.moveTo(2,-6);c.lineTo(8,0);c.lineTo(2,6);c.stroke();
    c.globalAlpha=1;
    c.fillStyle=p.ink;
    c.font='9px system-ui';c.textAlign='center';c.textBaseline='middle';
    c.fillText(symbols[car.style],-17,0);
    c.restore();
  }

  function parkedMark(c,car) {
    const {x,y,a}=car.bay,p=paints[car.color];
    c.save();
    c.translate(x+Math.cos(a)*24,y+Math.sin(a)*24);
    c.beginPath();
    c.arc(0,0,7,0,Math.PI*2);
    c.fillStyle=p.light;c.fill();
    c.strokeStyle=p.dark;c.lineWidth=1.7;c.lineCap='round';c.lineJoin='round';
    c.beginPath();c.moveTo(-3,0);c.lineTo(-.7,2.3);c.lineTo(3.4,-2.1);c.stroke();
    c.restore();
  }

  function vehicle(c,car,pose) {
    const p=paints[car.color];
    const {x,y,a}=pose,l=car.length/2,b=car.width/2;
    c.save();c.translate(x,y);
    const shadow=shade(c,0,0,-30,48,[[0,'#0c1419a8'],[1,'#19252a05']]);
    poly(c,[[-b,-l*.55],[b,-l*.55],[b-19,46],[-b-28,43]]);
    c.fillStyle=shadow;c.fill();
    c.rotate(a);
    for(const xx of [-l*.71,l*.43])for(const yy of [-b-1,b-2]){
      box(c,xx,yy,5,3,1,'#192124');
    }
    const body=shade(c,0,-b,0,b,[[0,p.dark],[.23,p.light],[.42,p.body],[.86,p.body],[1,p.dark]]);
    poly(c,[[-l,-b+2],[-l+3,-b],[l-4,-b],[l,-b+4],[l,b-4],[l-4,b],[-l+3,b],[-l,b-2]]);
    c.fillStyle=body;c.fill();c.strokeStyle='#243234';c.lineWidth=1;c.stroke();
    const roof=car.style===2?5:car.style===1?-2:0;
    const glass=shade(c,0,-b,0,b,[[0,'#a9d0d3'],[.28,'#446367'],[.82,'#26383f'],[1,'#14272d']]);
    poly(c,[[-7,-b+2],[8,-b+2],[10,-b+4],[10,b-4],[8,b-2],[-7,b-2],[-10,b-4],[-10,-b+4]]);
    c.fillStyle=glass;c.fill();
    box(c,-5+roof,-b+3.4,9,b*2-6.8,2,p.body,p.light);
    if(car.style===2)box(c,-l+1,-b+3,8,b*2-6,1,'#4b5558',p.dark);
    if(car.style===3){c.fillStyle=p.light;c.fillRect(10,-1,l-10,2);}
    c.fillStyle='#ffffcd';c.fillRect(l-3,-b+2,2.1,3);c.fillRect(l-3,b-5,2.1,3);
    c.fillStyle='#ff554d';c.fillRect(-l+1,-b+2,1.6,3);c.fillRect(-l+1,b-5,1.6,3);
    c.fillStyle='#fbffec';c.font='6px system-ui';c.textAlign='center';c.textBaseline='middle';
    c.fillText(symbols[car.style],roof-.5,0);
    c.restore();
  }

  function trace(c,path,color,remaining) {
    if(!path?.samples || path.samples.length<2)return;
    c.beginPath();
    for(let i=0;i<path.samples.length;i++){
      const p=path.samples[i];if(i)c.lineTo(p.x,p.y);else c.moveTo(p.x,p.y);
    }
    c.lineCap='round';c.lineJoin='round';
    c.globalAlpha=remaining?.48:1;
    c.lineWidth=5;c.strokeStyle='#202c31';c.stroke();
    c.lineWidth=2.65;c.strokeStyle=color;c.stroke();
    c.globalAlpha=1;
  }
  function burst(c,{point,age},reduced) {
    const n = Math.min(1,age/.62);
    const reach = reduced ? 22 : 9+48*n;
    c.save();c.translate(point.x,point.y);
    c.globalAlpha=(1-n)*.92;
    c.lineWidth=2;c.strokeStyle='#ffd490';
    c.beginPath();c.arc(0,0,reach*.62,0,Math.PI*2);c.stroke();
    for(let i=0;i<17;i++){
      const a=i*2.3999,r=reach*(.42+(i%5)*.14);
      c.fillStyle=i%2?'#fff0aa':'#ff8f58';
      c.fillRect(Math.cos(a)*r,Math.sin(a)*r,2+i%4,2+i%3);
    }
    c.restore();
  }
  function draw(c,level,paths,positions,run,blast,paused,reduced) {
    c.drawImage(scenery,0,0,W,H);
    level.cars.forEach((car,i)=>bay(c,car,run?.parked[i]));
    paths.forEach((p,i)=>trace(c,p,paints[level.cars[i].color].ink,!!run));
    level.cars.forEach((car,i)=>vehicle(c,car,positions?.[i]??car.start));
    level.cars.forEach((car,i)=>{if(run?.parked[i])parkedMark(c,car);});
    if(blast)burst(c,blast,reduced);
    if(paused){
      c.fillStyle='#14232898';c.fillRect(0,0,W,H);
      c.fillStyle='#e8eee8';c.font='800 28px system-ui';c.textAlign='center';c.fillText('Paused',W/2,H/2);
    }
  }
  window.ParkingArt={prepare,draw,paints};
})();
