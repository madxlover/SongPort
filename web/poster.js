'use strict';
function makePoster(d,theme,square,artist){
 const canvas=document.createElement('canvas'),w=1080,h=square?1080:1440;
 canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d');
 const [sky,haze,light,mid,deep,ink,accent,paper]=[
 ['#132448','#97669c','#ffe3a4','#ea9683','#484474','#101d39','#ffcc88','#fff1db'],
 ['#0b3c49','#399e97','#f6edac','#86ceab','#176979','#032d39','#90ebce','#fbf7dc'],
 ['#762e45','#f68a67','#ffebae','#ffbb84','#aa4451','#401d38','#ffbe8e','#fff5df']
 ][theme];
 let seed=d.seed+43;
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 function grad(y,b,colors){const g=c.createLinearGradient(0,y,0,b);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
 function rect(x,y,a,b,color){c.fillStyle=color;c.fillRect(x,y,a,b)}
 function circle(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()}
 function path(points,color){c.beginPath();points.forEach(([x,y])=>c.lineTo(x,y));c.closePath();c.fillStyle=color;c.fill()}
 function line(x,y,a,b,color,size=2){c.strokeStyle=color;c.lineWidth=size;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()}
 function text(t,x,y,size,color,weight=500,max=945){
  c.fillStyle=color;c.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
  if(c.measureText(t).width>max){let s=Array.from(t);while(s.length&&c.measureText(s.join('')+'…').width>max)s.pop();t=s.join('')+'…'}
  c.fillText(t,x,y)
 }
 const horizon=square?570:815, cx=690+Math.round(rnd()*64),cy=horizon-92;
 rect(0,0,w,h,grad(0,horizon,[sky,haze,mid]));
 for(let i=0;i<285;i++){
  const x=rnd()*w,y=rnd()*(horizon-60);
  circle(x,y,rnd()*1.9,paper+'87');
  if(i%21===0){line(x-6,y,x+6,y,paper+'a0');line(x,y-8,x,y+8,paper+'a0')}
 }
 const radius=square?158:224;
 const glow=c.createRadialGradient(cx,cy,radius*.6,cx,cy,radius*1.65);
 glow.addColorStop(0,light+'aa');glow.addColorStop(1,light+'00');
 circle(cx,cy,radius*1.65,glow);
 circle(cx,cy,radius,grad(cy-radius,cy+radius,[paper,light,mid]));
 for(let i=0;i<21;i++){
  c.beginPath();c.arc(cx,cy,radius*(.39+i*.027),0,Math.PI*2);c.strokeStyle=haze+'55';c.lineWidth=i%4===0?2:1;c.stroke()
 }
 circle(cx,cy,radius*.33,mid);circle(cx,cy,11,sky);
 for(let j=0;j<3;j++){
  const pts=[[0,horizon+6]];
  for(let x=0;x<=1080;x+=12){
   const y=horizon-(1-Math.min(1,Math.sin(x/1080*Math.PI)*1.06))*(180-38*j)
      -(43-j*13)*(1+Math.sin(x/54+j*2)+rnd()*.3)-12*Math.sin(x/140);
   pts.push([x,y])
  }
  pts.push([1080,horizon+15]);path(pts,[haze,deep,ink][j])
 }
 rect(0,horizon,w,h-horizon,grad(horizon,h-240,[haze,deep,ink,ink]));
 for(let i=0;i<900;i++){
  const dy=Math.pow(rnd(),2)*(h-horizon-220),x=rnd()*w;
  if(dy>h-horizon-340)continue;
  const lit=Math.abs(x-cx)<30+dy*.42+rnd()*48;
  line(x,horizon+dy,x+rnd()*65,horizon+dy,lit?light+'a0':paper+'22',1+rnd()*3)
 }
 const boatX=307+(d.seed%140),boatY=horizon+(square?71:108);
 c.save();c.translate(boatX,boatY);if(square)c.scale(.74,.74);
 line(0,-142,0,0,ink,4);path([[-5,-137],[-75,-9],[-5,-9]],paper);
 path([[6,-112],[6,-9],[51,-9]],accent);path([[-85,0],[74,0],[49,22],[-56,22]],ink);
 for(let i=0;i<7;i++)line(-45+rnd()*30,30+i*6,48-rnd()*25,30+i*6,ink+'aa',3);
 c.restore();
 const y=h-325;
 rect(0,y-80,w,120,grad(y-80,y+40,[ink+'00',ink]));
 rect(0,y+40,w,h-y-40,ink);
 for(let i=0;i<34000;i++)rect(rnd()*w,rnd()*h,1.8,1.8,rnd()>.5?'#ffffff0d':'#0000000b');
 text('SONGPORT   /   音乐品味档案',66,84,29,paper,650);
 text('N° '+String(d.seed).padStart(3,'0'),874,84,29,accent,600);
 line(66,115,1014,115,paper+'50');
 text(d.label,58,square?239:282,square?99:119,paper,800);
 text(d.line,68,square?307:367,40,paper,500);
 if(!square){
  for(let i=0;i<72;i++){const a=4+rnd()*32*(.35+.65*Math.sin(i*.18)**2);line(72+i*6,460-a,72+i*6,460+a,accent,3)}
 }
 const detail=artist&&d.artists.length?'偏爱艺人  /  '+d.artists[0].name:
  d.n<8?'这份小小的歌单，刚好装下今天':d.top?'最常出现的艺人，参与了其中 '+d.top+' 首歌':'从一份歌单，出发去听世界';
 text(detail,66,y+48,33,paper,500);
 [d.n,d.artists.length,d.pct+'%'].forEach((v,i)=>{
  const x=66+i*327;text(String(v),x,y+150,74,accent,700);
  text(['首不同曲目','位署名艺人','合作曲目占比'][i],x,y+202,29,paper);
 });
 line(66,h-88,1014,h-88,paper+'50');
 text('SongPort  歌单港',66,h-33,29,paper,650);
 text((d.demo?'体验数据 · ':d.partial?'仅已获取部分 · ':'')+'基于歌单的趣味解读',540,h-33,25,paper,400,480);
 return canvas
}
