'use strict';
function makePoster(d,theme,square,artist,style='voyage',nick=''){
 const canvas=document.createElement('canvas'),w=1080,h=square?1080:1440;
 canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d');
 const palettes=[
  ['#132448','#97669c','#ffe3a4','#ea9683','#484474','#101d39','#ffcc88','#fff1db'],
  ['#0b3c49','#399e97','#f6edac','#86ceab','#176979','#032d39','#90ebce','#fbf7dc'],
  ['#762e45','#f68a67','#ffebae','#ffbb84','#aa4451','#401d38','#ffbe8e','#fff5df'],
  ['#11131a','#252938','#f5d796','#c89d5c','#1a1d28','#0c0e14','#f3c677','#f8f4ea']
 ];
 const [sky,haze,light,mid,deep,ink,accent,paper]=palettes[theme]||palettes[0];
 let seed=(d.seed||0)+43;
 const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 const owner=String(nick||'').trim().slice(0,12);
 const footerNote=(d.demo?'体验数据 · ':d.partial?'仅已获取部分 · ':'')+'基于歌单的趣味解读';
 const host=(typeof location!=='undefined'?location.hostname:'').toLowerCase();
 const isCustomPublic=host&&!['localhost','127.0.0.1','::1'].includes(host)&&!/\.(ngrok-free\.(dev|app)|trycloudflare\.com)$/.test(host);
 const brandLabel=isCustomPublic?'SongPort · '+host:'SongPort · 歌单港';
 function grad(y,b,colors){const g=c.createLinearGradient(0,y,0,b);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
 function rect(x,y,a,b,color){c.fillStyle=color;c.fillRect(x,y,a,b)}
 function roundRect(x,y,rw,rh,r,fill,stroke,lw=2){
  c.beginPath();c.roundRect(x,y,rw,rh,r);
  if(fill){c.fillStyle=fill;c.fill()}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=lw;c.stroke()}
 }
 function circle(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()}
 function path(points,color){c.beginPath();points.forEach(([x,y])=>c.lineTo(x,y));c.closePath();c.fillStyle=color;c.fill()}
 function line(x,y,a,b,color,size=2){c.strokeStyle=color;c.lineWidth=size;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()}
 function text(t,x,y,size,color,weight=500,max=945,align='left'){
  c.fillStyle=color;c.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
  c.textAlign=align;
  let out=String(t??'');
  if(c.measureText(out).width>max){let s=Array.from(out);while(s.length&&c.measureText(s.join('')+'…').width>max)s.pop();out=s.join('')+'…'}
  c.fillText(out,x,y);
  c.textAlign='left';
 }
 function chips(list,x,y,bg,fg,border=null,size=24,gap=14){
  if(!list||!list.length)return;
  c.font='600 '+size+'px "PingFang SC","Microsoft YaHei",sans-serif';
  let cx=x;
  for(const raw of list.slice(0,3)){
   const label=String(raw);
   const tw=c.measureText(label).width;
   const pw=tw+36,ph=size+22;
   if(cx+pw>w-56)break;
   roundRect(cx,y,pw,ph,ph/2,bg,border,2);
   c.fillStyle=fg;c.fillText(label,cx+18,y+ph/2+size*.35);
   cx+=pw+gap;
  }
 }
 function fmtMin(sec){if(!sec)return '—';const v=Math.round(sec);return Math.floor(v/60)+':'+String(v%60).padStart(2,'0')}
 function langBar(x,y,bw,bh,shares,labelColor,showLegend=true){
  if(!shares||!shares.length)return;
  const cols=[accent,light,mid,haze,paper];
  c.save();c.beginPath();c.roundRect(x,y,bw,bh,bh/2);c.clip();
  let ox=x;
  shares.forEach((s,i)=>{
   const sw=Math.max(i===shares.length-1?x+bw-ox:0,Math.round(bw*(s.pct/100)));
   if(sw>0){rect(ox,y,sw,bh,cols[i%cols.length]);ox+=sw}
  });
  c.restore();
  if(showLegend){
   let lx=x;
   shares.slice(0,4).forEach((s,i)=>{
    const item=s.label+' '+s.pct+'%';
    c.font='500 22px "PingFang SC","Microsoft YaHei",sans-serif';
    const tw=c.measureText(item).width;
    if(lx+tw+34>x+bw+8)return;
    circle(lx+7,y+bh+22,6,cols[i%cols.length]);
    text(item,lx+20,y+bh+30,22,labelColor,500,260);
    lx+=tw+40;
   });
  }
 }
 function radar(cx,cy,radius,axes,gridColor,fillColor,strokeColor,labelColor){
  if(!axes||axes.length<3)return;
  const n=axes.length;
  const pt=(i,r)=>[cx+Math.cos(-Math.PI/2+i*2*Math.PI/n)*r,cy+Math.sin(-Math.PI/2+i*2*Math.PI/n)*r];
  for(const lvl of [.33,.66,1]){
   c.beginPath();
   for(let i=0;i<n;i++){const [px,py]=pt(i,radius*lvl);i?c.lineTo(px,py):c.moveTo(px,py)}
   c.closePath();c.strokeStyle=gridColor;c.lineWidth=lvl===1?2.5:1.5;c.stroke();
  }
  for(let i=0;i<n;i++){const [px,py]=pt(i,radius);line(cx,cy,px,py,gridColor,1.5)}
  c.beginPath();
  axes.forEach((a,i)=>{const [px,py]=pt(i,radius*Math.max(.14,a.value/100));i?c.lineTo(px,py):c.moveTo(px,py)});
  c.closePath();c.fillStyle=fillColor;c.fill();c.strokeStyle=strokeColor;c.lineWidth=4;c.stroke();
  axes.forEach((a,i)=>{
   const [px,py]=pt(i,radius*Math.max(.14,a.value/100));
   circle(px,py,7,strokeColor);
   const [lx,ly]=pt(i,radius+34);
   const align=Math.abs(lx-cx)<18?'center':lx>cx?'left':'right';
   text(a.label+' '+a.value,lx,ly+8,23,labelColor,600,180,align);
  });
 }
 function grain(count,alpha='0c'){
  for(let i=0;i<count;i++)rect(rnd()*w,rnd()*h,1.8,1.8,rnd()>.5?'#ffffff'+alpha:'#000000'+alpha);
 }
 function kpis(y,accentCol,labelCol){
  if(d.duet){
   text(artist&&d.artists.length?'共同偏爱  /  '+d.artists[0].name:d.a.n+' 首 × '+d.b.n+' 首  /  我们的歌单交集',66,y+44,31,labelCol,500,948);
   [d.score===null?'—':d.score+'%',d.songs.length,d.artists.length].forEach((v,i)=>{
    const x=66+i*327;text(String(v),x,y+142,74,accentCol,700,306);
    text(['歌单契合度','首共同歌曲','位共同艺人'][i],x,y+192,27,labelCol);
   });
  }else{
   const detail=artist&&d.artists.length?'偏爱艺人  /  '+d.artists[0].name:
    d.n<8?'这份小小的歌单，刚好装下今天':d.top?'最常出现的艺人，参与了其中 '+d.top+' 首歌':'从一份歌单，出发去听世界';
   text(detail,66,y+44,31,labelCol,500,948);
   [d.n,d.artists.length,d.pct+'%'].forEach((v,i)=>{
    const x=66+i*327;text(String(v),x,y+142,74,accentCol,700,306);
    text(['首不同曲目','位署名艺人','合作曲目占比'][i],x,y+192,27,labelCol);
   });
  }
 }
 if(style==='vinyl'){
  rect(0,0,w,h,grad(0,h,[sky,deep,ink]));
  const pad=54,cw=w-pad*2,ch=h-pad*2;
  const tearY=h-(square?312:350);
  roundRect(pad,pad,cw,ch,34,ink,accent+'48',2);
  // Subtle glow in card header
  const glow=c.createRadialGradient(w-250,square?240:300,30,w-250,square?240:300,360);
  glow.addColorStop(0,accent+'28');glow.addColorStop(1,ink+'00');
  c.save();c.beginPath();c.roundRect(pad,pad,cw,ch,34);c.clip();rect(pad,pad,cw,ch,glow);c.restore();
  // Header
  text(owner?(d.duet?owner+' · 双人契合档案':owner+' · 黑胶品味票根'):(d.duet?'SONGPORT  /  双人契合档案':'SONGPORT  /  黑胶品味票根'),pad+44,pad+66,24,accent,650,640);
  text('N° '+String(d.seed).padStart(3,'0'),w-pad-44,pad+66,24,paper,600,240,'right');
  line(pad+44,pad+92,w-pad-44,pad+92,paper+'30',1.5);
  // Hero right visual: Vinyl disc (solo) or Dual overlapping rings (duet)
  const vy=square?290:360;
  if(d.duet){
   const vr=square?92:118;
   const shift=d.score===null?70:Math.max(24,Math.round(vr*(1.35-d.score/115)));
   const cx=w-pad-210;
   c.save();c.globalAlpha=.88;
   circle(cx-shift/2,vy,vr,mid+'55');c.strokeStyle=paper+'80';c.lineWidth=3;c.stroke();
   circle(cx+shift/2,vy,vr,accent+'55');c.strokeStyle=accent;c.lineWidth=3;c.stroke();
   c.restore();
   text(d.score===null?'—':d.score+'%',cx,vy+24,square?58:68,paper,800,190,'center');
   text('契合度',cx,vy+(square?58:66),21,light,500,140,'center');
  }else{
   const vx=w-pad-185,vr=square?126:162;
   circle(vx,vy,vr,'#090b10');
   for(let i=0;i<16;i++){c.beginPath();c.arc(vx,vy,vr*(.42+i*.034),0,Math.PI*2);c.strokeStyle=paper+(i%3===0?'26':'12');c.lineWidth=1.5;c.stroke()}
   circle(vx,vy,vr*.38,accent);circle(vx,vy,vr*.12,ink);
   text('LP',vx,vy+vr*.27,20,ink,800,90,'center');
   // Stylized tonearm
   line(vx+vr*.82,vy-vr*.9,vx+vr*.52,vy+vr*.25,paper+'b0',5);
   circle(vx+vr*.82,vy-vr*.9,14,paper+'d0');
  }
  // Left title & tags
  const titleMax=square?540:510;
  text(d.label,pad+44,square?245:292,square?74:86,paper,800,titleMax);
  text(d.line,pad+46,square?306:364,square?28:32,paper+'d8',500,titleMax);
  chips(d.tags,pad+46,square?340:406,accent+'28',light,accent+'80',square?21:23,12);
  // Middle insight zone
  if(d.duet){
   const by=square?495:645;
   text('重合度拆解　·　'+(d.sharedLang||'歌单交集'),pad+44,by-38,25,paper+'d0',600,860);
   [['曲目重合',d.music||0,accent],['艺人重合',d.people||0,light]].forEach(([lbl,val,col],i)=>{
    const ry=by+i*(square?76:98);
    text(lbl,pad+44,ry+8,26,paper,600,260);
    text(val+'%',w-pad-44,ry+8,26,col,700,140,'right');
    roundRect(pad+44,ry+24,cw-88,20,10,paper+'1a');
    roundRect(pad+44,ry+24,Math.max(12,Math.round((cw-88)*val/100)),20,10,col);
   });
   if(!square){
    text('「'+d.label+'」 · '+d.a.n+' 首 × '+d.b.n+' 首',pad+44,tearY-72,26,paper+'aa',500,cw-88);
   }
  }else if(!square){
   radar(pad+242,795,126,d.axes,paper+'2b',accent+'38',accent,paper+'ec');
   // Right summary column beside radar
   const rx=pad+555,rw=cw-599;
   text('语言风味',rx,650,24,accent,700,rw);
   langBar(rx,674,rw,18,d.lang?.shares,paper+'cc',false);
   (d.lang?.shares||[]).slice(0,4).forEach((s,i)=>{
    text(s.label,rx,732+i*38,24,paper+'dc',500,160);
    text(s.pct+'%',rx+rw,732+i*38,24,light,700,120,'right');
   });
   line(rx,890,rx+rw,890,paper+'28',1.5);
   text('平均曲长',rx,932,21,paper+'99',500,rw);
   text(d.timed?fmtMin(d.avgSeconds)+(d.paceLabel?' · '+d.paceLabel:''):'暂无时长',rx,966,24,paper,650,rw);
  }else{
   text('五维特征',pad+44,478,24,accent,700,260);
   const bw=(cw-88-32)/2;
   (d.axes||[]).slice(0,4).forEach((a,i)=>{
    const col=i%2,row=Math.floor(i/2);
    const ax=pad+44+col*(bw+32),ay=512+row*76;
    text(a.label,ax,ay+12,23,paper,600,200);
    text(String(a.value),ax+bw,ay+12,23,accent,700,90,'right');
    roundRect(ax,ay+26,bw,14,7,paper+'1a');
    roundRect(ax,ay+26,Math.max(10,Math.round(bw*a.value/100)),14,7,i%2?light:accent);
   });
   langBar(pad+44,686,cw-88,16,d.lang?.shares,paper+'c0',true);
  }
  // Perforated ticket tear line
  c.save();c.setLineDash([12,10]);line(pad+28,tearY,w-pad-28,tearY,paper+'48',2.5);c.restore();
  circle(pad,tearY,22,deep);circle(w-pad,tearY,22,deep);
  // Ticket stub KPIs
  const stubY=tearY+(square?32:44);
  if(d.duet){
   text(artist&&d.artists.length?'共同偏爱  /  '+d.artists[0].name:d.a.n+' 首 × '+d.b.n+' 首  /  我们的歌单交集',pad+44,stubY+18,26,paper+'dd',500,cw-88);
   [d.score===null?'—':d.score+'%',d.songs.length,d.artists.length].forEach((v,i)=>{
    const x=pad+44+i*306;text(String(v),x,stubY+96,62,accent,800,280);
    text(['歌单契合度','首共同歌曲','位共同艺人'][i],x,stubY+136,24,paper+'cc');
   });
  }else{
   text(artist&&d.artists.length?'偏爱艺人  /  '+d.artists[0].name:(d.insight||'基于歌单元数据'),pad+44,stubY+18,25,paper+'dd',500,cw-88);
   [d.n,d.artists.length,d.pct+'%'].forEach((v,i)=>{
    const x=pad+44+i*306;text(String(v),x,stubY+96,62,accent,800,280);
    text(['首不同曲目','位署名艺人','合作曲目占比'][i],x,stubY+136,24,paper+'cc');
   });
  }
  // Subtle barcode + footer
  let bx=pad+44;
  for(let i=0;i<26;i++){const sw=i%5===0?6:i%2===0?3:2;rect(bx,h-pad-58,sw,28,paper+'55');bx+=sw+5}
  text(brandLabel,w-pad-44,h-pad-36,24,paper,700,320,'right');
  text(footerNote,w-pad-44,h-pad-10,19,paper+'88',400,420,'right');
  grain(12000,'08');
  return canvas;
 }
 if(style==='receipt'){
  const bg=paper,fg=ink,subInk=ink+'b8',rule=ink+'26',hi=theme===1?'#0e6c67':theme===2?'#b53b52':theme===3?'#8f6524':'#3e3b6e';
  rect(0,0,w,h,bg);
  rect(0,0,w,16,hi);
  // Header
  text(owner?(d.duet?owner+' · DUET ARCHIVE':owner+' · TASTE ARCHIVE'):(d.duet?'SONGPORT DUET ARCHIVE':'SONGPORT TASTE ARCHIVE'),68,88,24,hi,750,700);
  text('N° '+String(d.seed).padStart(3,'0'),w-68,88,24,subInk,650,220,'right');
  line(68,112,w-68,112,fg,3);
  line(68,120,w-68,120,rule,1.5);
  // Title
  text(d.label,62,square?230:266,square?92:108,fg,850,956);
  text(d.line,68,square?294:338,square?34:36,subInk,500,944);
  chips(d.tags,68,square?330:382,hi+'16',hi,hi+'70',square?22:24,12);
  const midY=square?420:476;
  line(68,midY,w-68,midY,rule,2);
  if(d.duet){
   text('契合度报告',68,midY+52,24,hi,700,300);
   text(d.sharedLang||'歌单交集',w-68,midY+52,24,subInk,600,400,'right');
   const gaugeY=midY+(square?118:148);
   text(d.score===null?'—':d.score+'%',68,gaugeY,square?92:114,hi,850,400);
   text(d.score===null?'有效样本不足 8 首，仅展示交集':'由曲目重合(60%)与艺人重合(40%)加权得出',square?360:420,gaugeY-18,24,subInk,500,590);
   [['曲目重合',d.music||0],['艺人重合',d.people||0]].forEach(([lbl,val],i)=>{
    const ry=gaugeY+(square?48:70)+i*(square?72:92);
    text(lbl,68,ry+12,26,fg,650,260);
    text(val+'%',w-68,ry+12,26,hi,750,140,'right');
    roundRect(68,ry+28,w-136,18,9,ink+'14');
    roundRect(68,ry+28,Math.max(12,Math.round((w-136)*val/100)),18,9,i?mid:hi);
   });
   if(!square){
    const infoY=midY+452;
    line(68,infoY,w-68,infoY,rule,2);
    text('A 歌单去重曲目　'+d.a.n+' 首　·　'+d.a.artists.length+' 位艺人',68,infoY+56,26,fg,550,944);
    text('B 歌单去重曲目　'+d.b.n+' 首　·　'+d.b.artists.length+' 位艺人',68,infoY+104,26,fg,550,944);
   }
  }else{
   text('五维品味指数',68,midY+50,24,hi,700,300);
   text(d.timed?'均长 '+fmtMin(d.avgSeconds)+(d.paceLabel?' · '+d.paceLabel:''):'基于歌单元数据',w-68,midY+50,23,subInk,550,520,'right');
   const gapY=square?64:72;
   (d.axes||[]).forEach((a,i)=>{
    const ry=midY+(square?96:106)+i*gapY;
    text(a.label,68,ry+10,27,fg,650,200);
    roundRect(220,ry-10,w-380,22,11,ink+'12');
    roundRect(220,ry-10,Math.max(14,Math.round((w-380)*a.value/100)),22,11,i===0?hi:i===1?sky:i===2?deep:i===3?mid:haze);
    text(String(a.value),w-68,ry+10,27,hi,750,80,'right');
   });
   if(!square){
    const langY=midY+462;
    line(68,langY,w-68,langY,rule,2);
    text('语种分布',68,langY+44,24,hi,700,240);
    langBar(68,langY+66,w-136,20,d.lang?.shares,subInk,true);
    if(d.topAlbum&&d.topAlbum.n>=2){
     text('高频专辑：'+d.topAlbum.name+'（'+d.topAlbum.n+' 首）',68,langY+154,23,subInk,500,944);
    }
   }
  }
  const footY=h-(square?290:298);
  line(68,footY,w-68,footY,fg,2.5);
  kpis(footY+8,hi,fg);
  line(68,h-92,w-68,h-92,rule,2);
  text(brandLabel,68,h-36,28,fg,750,420);
  text(footerNote,w-68,h-36,24,subInk,500,520,'right');
  grain(10000,'06');
  return canvas;
 }
 // Default signature style: voyage (星港插画)
 const horizon=square?570:815,cx=690+Math.round(rnd()*64),cy=horizon-92;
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
 function sail(x,y,scale){
  c.save();c.translate(x,y);c.scale(scale,Math.abs(scale));if(square)c.scale(.74,.74);
  line(0,-142,0,0,ink,4);path([[-5,-137],[-75,-9],[-5,-9]],paper);
  path([[6,-112],[6,-9],[51,-9]],accent);path([[-85,0],[74,0],[49,22],[-56,22]],ink);
  for(let i=0;i<7;i++)line(-45+rnd()*30,30+i*6,48-rnd()*25,30+i*6,ink+'aa',3);
  c.restore();
 }
 sail(boatX,boatY,1);
 if(d.duet)sail(boatX+215,boatY-29,-.76);
 const y=h-325;
 rect(0,y-115,w,155,grad(y-115,y+40,[ink+'00',ink]));
 rect(0,y+40,w,h-y-40,ink);
 grain(26000,'0d');
 text(owner?(d.duet?owner+' 的双人歌单档案':owner+' · 音乐品味档案'):(d.duet?'SONGPORT   /   双人歌单档案':'SONGPORT   /   音乐品味档案'),66,84,29,paper,650,740);
 text('N° '+String(d.seed).padStart(3,'0'),874,84,29,accent,600);
 line(66,115,1014,115,paper+'50');
 text(d.label,58,square?239:282,square?99:119,paper,800);
 text(d.line,68,square?307:367,40,paper,500);
 chips(d.tags,68,square?336:402,paper+'22',paper,paper+'50',square?22:25,12);
 if(!square){
  for(let i=0;i<72;i++){const a=4+rnd()*32*(.35+.65*Math.sin(i*.18)**2);line(72+i*6,498-a,72+i*6,498+a,accent,3)}
  if(d.duet){
   const bw=420,by=y-56;
   text('曲目重合 '+(d.music||0)+'%',66,by-12,21,paper+'d0',600,240);
   roundRect(66,by,bw,12,6,paper+'28');roundRect(66,by,Math.max(8,Math.round(bw*(d.music||0)/100)),12,6,accent);
   text('艺人重合 '+(d.people||0)+'%',594,by-12,21,paper+'d0',600,240);
   roundRect(594,by,bw,12,6,paper+'28');roundRect(594,by,Math.max(8,Math.round(bw*(d.people||0)/100)),12,6,light);
  }else if(d.lang?.shares?.length){
   langBar(66,y-58,948,14,d.lang.shares,paper+'cc',true);
  }
 }
 kpis(y,accent,paper);
 line(66,h-88,1014,h-88,paper+'50');
 text(brandLabel,66,h-33,29,paper,650,440);
 text(footerNote,540,h-33,25,paper,400,480);
 return canvas
}
