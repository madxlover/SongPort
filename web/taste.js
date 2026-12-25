'use strict';
// Local-only playlist taste facts & explainable Harbor Taste Card.
// Pure metadata statistics; never infers listening counts, eras, genres or personality diagnoses.
const SongTaste=(()=>{
 const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
 const splitRaw=s=>String(s||'').normalize('NFKC').split(/\s+\/\s+|、|,\s+|\s+&\s+|\s+x\s+|\s+×\s+/i).map(v=>v.trim()).filter(Boolean);

 function extractArtists(track){
  const names=splitRaw(track.artist);
  let hasFeat=false;
  String(track.title||'').replace(/\s*[(（【\[](?:feat\.?|ft\.?|featuring)\s+([^()（）【】\[\]]+)[)）】\]]/gi,(_,inner)=>{
   hasFeat=true;
   names.push(...splitRaw(inner));
   return '';
  });
  const seen=new Map();
  for(const n of names){
   const k=norm(n);
   if(k&&!seen.has(k))seen.set(k,n);
  }
  return {list:[...seen.entries()],collab:seen.size>1||hasFeat};
 }

 const versionRules=[
  ['live','Live / 现场',/\blive\b|\bunplugged\b|现场|演唱会|音乐节/i],
  ['remix','Remix / 混音',/\bremix\b|\bedit\b|\bmix\b|\bdj\b|混音|电音/i],
  ['remaster','Remaster / 重制',/\bremaster(?:ed)?\b|重制|重新录制/i],
  ['inst','伴奏 / 纯音乐',/\binstrumental\b|\binst\.?\b|伴奏|纯音乐/i],
  ['acoustic','Acoustic / 木吉他',/\bacoustic\b|不插电|木吉他/i],
  ['cover','Cover / 翻唱',/\bcover\b|翻唱/i]
 ];

 function formatTotal(seconds){
  if(!seconds||seconds<=0)return '—';
  const totalMin=Math.round(seconds/60);
  const h=Math.floor(totalMin/60),m=totalMin%60;
  return h>0?(h+' 小时 '+m+' 分'):(m+' 分钟');
 }

 function formatAvg(seconds){
  if(!seconds||seconds<=0)return '—';
  const s=Math.round(seconds);
  return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
 }

 function analyze(tracks,meta={}){
  const list=Array.isArray(tracks)?tracks.filter(t=>t&&t.title&&t.artist):[];
  const trackCount=list.length;
  const artistCounts=new Map(); // normKey -> {name, count}
  let collabCount=0,durationCount=0,totalSeconds=0;
  const versionMap=new Map(versionRules.map(([id,label])=>[id,{id,label,count:0}]));
  const versionTracks=new Set();

  for(let i=0;i<list.length;i++){
   const t=list[i];
   const {list:artists,collab}=extractArtists(t);
   if(collab)collabCount++;
   for(const [k,display] of artists){
    const cur=artistCounts.get(k);
    if(cur)cur.count++;
    else artistCounts.set(k,{name:display,count:1});
   }
   const sec=Number(t.seconds);
   if(Number.isFinite(sec)&&sec>0){durationCount++;totalSeconds+=sec}
   const hay=(t.title||'')+' '+(t.album||'');
   for(const [id,,re] of versionRules){
    if(re.test(hay)){
     versionMap.get(id).count++;
     versionTracks.add(i);
    }
   }
  }

  const topArtists=[...artistCounts.values()]
   .sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh-CN'))
   .slice(0,5)
   .map(a=>({...a,ratio:trackCount?a.count/trackCount:0}));

  const uniqueArtistCount=artistCounts.size;
  const diversity=trackCount?uniqueArtistCount/trackCount:0;
  const top1=topArtists[0]||null;
  const top3Sum=topArtists.slice(0,3).reduce((s,a)=>s+a.count,0);
  const top3Ratio=trackCount?top3Sum/trackCount:0;
  const collabRatio=trackCount?collabCount/trackCount:0;
  const avgSeconds=durationCount?totalSeconds/durationCount:0;
  const versions=[...versionMap.values()].filter(v=>v.count>0).sort((a,b)=>b.count-a.count);
  const liveCount=versionMap.get('live').count;
  const liveRatio=trackCount?liveCount/trackCount:0;
  const remixCount=versionMap.get('remix').count;
  const lowSample=trackCount<5;
  const preview=!!meta.preview;

  // Explainable Harbor Archetype & Tags (deterministic, strictly factual)
  let harbor;
  const tags=[];

  if(lowSample){
   harbor={
    id:'starter',
    port:'初泊小港',
    title:'样本记录中',
    tagline:'当前曲目较少，仅展示客观事实统计，不生成偏好标签。',
    reason:'当前仅有 '+trackCount+' 首曲目（少于 5 首），样本不足以归纳稳定的海港特征。导入更多歌曲后将自动解锁海港原型。'
   };
  }else if(liveRatio>=0.12&&liveCount>=2){
   harbor={
    id:'live',
    port:'声浪夜光港',
    title:'现场追光者',
    tagline:'偏爱带呼吸感与临场温度的演出现场。',
    reason:'在 '+trackCount+' 首曲目中，有 '+liveCount+' 首带有 Live / 现场 / 演唱会标注（占比 '+Math.round(liveRatio*100)+'%）。'
   };
  }else if((top1&&top1.ratio>=0.22)||top3Ratio>=0.45){
   harbor={
    id:'collector',
    port:'灯塔深水港',
    title:'港湾收藏家',
    tagline:'遇到喜欢的创作者，就会把整片海域慢慢收进岸边。',
    reason:top1
     ?'收藏最多的是「'+top1.name+'」（'+top1.count+' 首，占 '+Math.round(top1.ratio*100)+'%），前 3 位歌手合计占 '+Math.round(top3Ratio*100)+'%。'
     :'前 3 位歌手合计占 '+Math.round(top3Ratio*100)+'%。'
   };
  }else if(diversity>=0.72){
   harbor={
    id:'explorer',
    port:'开阔自由港',
    title:'远航探索者',
    tagline:'航线开阔，很少在单一岸口久留。',
    reason:trackCount+' 首歌曲横跨 '+uniqueArtistCount+' 位不同歌手（艺人覆盖度 '+Math.round(diversity*100)+'%），曲目分布高度分散。'
   };
  }else if(collabRatio>=0.25&&collabCount>=3){
   harbor={
    id:'collab',
    port:'群岛交汇港',
    title:'声线共振者',
    tagline:'钟爱不同创作者交汇碰撞出的合作火花。',
    reason:trackCount+' 首中有 '+collabCount+' 首由多位艺人合作或带有 feat. 标注（占比 '+Math.round(collabRatio*100)+'%）。'
   };
  }else if(durationCount>=Math.ceil(trackCount*0.5)&&avgSeconds>=270){
   harbor={
    id:'voyager',
    port:'午夜慢船港',
    title:'长曲漫游者',
    tagline:'留给每首歌更充裕的时间，偏爱缓缓铺陈的篇幅。',
    reason:'在 '+durationCount+' 首记录了时长的歌曲中，单曲均长达 '+formatAvg(avgSeconds)+'（高于 4:30）。'
   };
  }else{
   harbor={
    id:'balanced',
    port:'四季潮汐港',
    title:'平衡领航者',
    tagline:'既有固定回访的熟悉港湾，也不吝于探索新航线。',
    reason:trackCount+' 首歌曲包含 '+uniqueArtistCount+' 位不同歌手（覆盖度 '+Math.round(diversity*100)+'%），头部集中度与探索度保持均衡。'
   };
  }

  if(!lowSample){
   if(top1&&top1.count>=2){
    tags.push({
     id:'top-artist',
     name:'高频挚爱 · '+top1.name,
     reason:'在 '+trackCount+' 首曲目中，出现 '+top1.count+' 首来自「'+top1.name+'」（占 '+Math.round(top1.ratio*100)+'%），以收藏曲目数统计。'
    });
   }
   if(diversity>=0.72){
    tags.push({
     id:'wide-cast',
     name:'广域采风',
     reason:'平均每首几乎对应一位新歌手：'+trackCount+' 首覆盖 '+uniqueArtistCount+' 位不同艺人（覆盖度 '+Math.round(diversity*100)+'%）。'
    });
   }else if(top3Ratio>=0.45){
    tags.push({
     id:'deep-dive',
     name:'深度单曲库',
     reason:'前 3 位最常收藏歌手共占据 '+top3Sum+' / '+trackCount+' 首（'+Math.round(top3Ratio*100)+'%）。'
    });
   }
   if(collabCount>=2){
    tags.push({
     id:'collab',
     name:'合作控 · '+Math.round(collabRatio*100)+'%',
     reason:'识别到 '+collabCount+' 首包含多位歌手或 feat. 标注的合作曲目，占全部 '+trackCount+' 首的 '+Math.round(collabRatio*100)+'%。'
    });
   }
   if(liveCount>=2){
    tags.push({
     id:'live',
     name:'现场偏爱 · '+liveCount+' 首',
     reason:'曲名或专辑中共有 '+liveCount+' 首带有 Live / 现场 / 演唱会标注。'
    });
   }
   if(remixCount>=2){
    tags.push({
     id:'remix',
     name:'混音节拍 · '+remixCount+' 首',
     reason:'曲名或专辑中共有 '+remixCount+' 首带有 Remix / Mix / 混音标注。'
    });
   }
   if(durationCount>=Math.ceil(trackCount*0.5)){
    tags.push({
     id:'duration',
     name:avgSeconds>=270?'偏爱长篇幅':avgSeconds<=195?'利落短歌派':'标准单曲时长',
     reason:'基于 '+durationCount+' 首有时长数据的曲目计算：单曲均长 '+formatAvg(avgSeconds)+'，总时长约 '+formatTotal(totalSeconds)+'。'
    });
   }else{
    tags.push({
     id:'no-duration',
     name:'纯文本曲目清单',
     reason:'当前仅有 '+durationCount+' / '+trackCount+' 首包含时长字段，因此不统计总时长与均长。'
    });
   }
  }

  return {
   title:meta.title||'未命名歌单',
   preview,
   lowSample,
   trackCount,
   uniqueArtistCount,
   diversity,
   topArtists,
   collabCount,
   collabRatio,
   versions,
   versionTrackCount:versionTracks.size,
   durationCount,
   totalSeconds,
   avgSeconds,
   totalText:durationCount?formatTotal(totalSeconds):'缺少时长',
   avgText:durationCount?formatAvg(avgSeconds):'—',
   harbor,
   tags:tags.slice(0,5)
  };
 }

 function summaryText(report,opts={}){
  const lines=[
   '⚓ SongPort · 歌单港音乐品味卡',
   report.harbor.port+' · '+report.harbor.title,
   report.harbor.tagline
  ];
  if(opts.showTitle&&report.title)lines.push('歌单：'+report.title);
  lines.push(
   '样本统计：'+report.trackCount+' 首曲目 · '+report.uniqueArtistCount+' 位不同歌手 · 合作占比 '+Math.round(report.collabRatio*100)+'%'+(report.durationCount?' · 累计 '+report.totalText:'')
  );
  if(opts.showTopArtists&&report.topArtists.length){
   lines.push('最常收藏：'+report.topArtists.slice(0,3).map(a=>a.name+'('+a.count+'首)').join('、'));
  }
  lines.push('依据：'+report.harbor.reason);
  if(report.preview)lines.push('注：含预览清单，仅反映已获取的 '+report.trackCount+' 首样本。');
  lines.push('（仅基于歌单元数据本地计算，不代表播放次数）');
  return lines.join('\n');
 }

 return {analyze,summaryText,formatTotal,formatAvg};
})();
if(typeof module!=='undefined')module.exports=SongTaste;

// ===== Browser UI & Native Canvas Poster Generator (Strict CSP Safe) =====
if(typeof document!=='undefined')(()=>{
 const themes={
  sunset:{
   name:'日落青港',
   bgTop:'#e6f6ed',bgBot:'#c5ece4',
   card:'#ffffff',cardBorder:'#cde5de',
   text:'#133036',sub:'#476561',muted:'#6c8380',
   accent:'#097e68',accentSoft:'#dff4eb',
   discA:'#112e38',discB:'#2a5a64',sunTop:'#ffc276',sunBot:'#ff715b',
   hillA:'#78cebe',hillB:'#3ea4a2',hillC:'#147474',water:'#2ca89b',
   pillBg:'#eef8f4',pillText:'#076150'
  },
  mist:{
   name:'晨雾白港',
   bgTop:'#f8faf9',bgBot:'#eaf2ef',
   card:'#ffffff',cardBorder:'#dce6e2',
   text:'#182e32',sub:'#506765',muted:'#768b89',
   accent:'#0a7662',accentSoft:'#e8f4ef',
   discA:'#25454b',discB:'#406b72',sunTop:'#f6d59c',sunBot:'#e8a07a',
   hillA:'#a8d8cd',hillB:'#6db5ac',hillC:'#2e7f7b',water:'#5bb3aa',
   pillBg:'#f0f6f4',pillText:'#1b5c50'
  },
  night:{
   name:'午夜深海港',
   bgTop:'#0e242c',bgBot:'#183b46',
   card:'#14313b',cardBorder:'#25505e',
   text:'#eef7f5',sub:'#b3d1cc',muted:'#82a8a4',
   accent:'#4dd6b7',accentSoft:'#1d4854',
   discA:'#091820',discB:'#1f4653',sunTop:'#ffe49e',sunBot:'#f29c64',
   hillA:'#1d5662',hillB:'#15414d',hillC:'#0d2f39',water:'#216b75',
   pillBg:'#1c4552',pillText:'#7ce8cf'
  }
 };

 let curTheme='sunset',showTitle=false,showTopArtists=true,activeTagId=null,lastReport=null;

 function roundRect(ctx,x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();
 }

 function wrapText(ctx,text,x,y,maxW,lineH,maxLines){
  const chars=[...String(text||'')];
  let line='',lines=[];
  for(const ch of chars){
   if(ctx.measureText(line+ch).width>maxW&&line){
    lines.push(line);line=ch;
    if(lines.length>=maxLines)break;
   }else line+=ch;
  }
  if(line&&lines.length<maxLines)lines.push(line);
  lines.forEach((l,i)=>ctx.fillText(l,x,y+i*lineH));
  return lines.length;
 }

 function drawPoster(canvas,report){
  if(!canvas||!report)return;
  const W=1080,H=1920;
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');
  const th=themes[curTheme]||themes.sunset;
  const font='"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';

  // Background gradient
  const bg=ctx.createLinearGradient(0,0,W,H);
  bg.addColorStop(0,th.bgTop);bg.addColorStop(1,th.bgBot);
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);

  // Header brand
  ctx.fillStyle=th.accent;
  roundRect(ctx,76,74,64,64,18);ctx.fill();
  ctx.strokeStyle='#ffffff';ctx.lineWidth=5;ctx.lineCap='round';
  [[90,108,90,100],[100,118,100,92],[108,125,108,86],[117,118,117,94],[126,110,126,101]].forEach(([x1,y1,x2,y2])=>{
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  });
  ctx.fillStyle=th.text;ctx.font='700 40px Arial,'+font;ctx.fillText('SongPort · 歌单港',160,120);
  ctx.fillStyle=th.muted;ctx.font='600 24px '+font;ctx.fillText('HARBOR TASTE CARD',76,184);
  if(report.preview){
   ctx.fillStyle=th.pillBg;roundRect(ctx,710,82,294,48,24);ctx.fill();
   ctx.fillStyle=th.pillText;ctx.font='600 24px '+font;ctx.fillText('预览样本 · '+report.trackCount+' 首',748,115);
  }

  // Harbor Vinyl Artwork Box
  const artX=76,artY=220,artW=928,artH=470;
  ctx.save();
  roundRect(ctx,artX,artY,artW,artH,38);ctx.clip();
  const sky=ctx.createLinearGradient(artX,artY,artX+artW,artY+artH);
  sky.addColorStop(0,curTheme==='night'?'#122e39':'#ebf9f0');
  sky.addColorStop(1,curTheme==='night'?'#204b59':'#bfe9e0');
  ctx.fillStyle=sky;ctx.fillRect(artX,artY,artW,artH);

  // Vinyl Disc + Sun
  const cx=artX+640,cy=artY+250;
  const discGrad=ctx.createLinearGradient(cx-190,cy-190,cx+190,cy+190);
  discGrad.addColorStop(0,th.discA);discGrad.addColorStop(0.5,th.discB);discGrad.addColorStop(1,th.discA);
  ctx.fillStyle=discGrad;ctx.beginPath();ctx.arc(cx,cy,210,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='rgba(164,219,206,0.22)';ctx.lineWidth=2;
  for(let r=105;r<=195;r+=18){ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.stroke()}
  const sunGrad=ctx.createLinearGradient(cx,cy-82,cx,cy+82);
  sunGrad.addColorStop(0,th.sunTop);sunGrad.addColorStop(1,th.sunBot);
  ctx.fillStyle=sunGrad;ctx.beginPath();ctx.arc(cx,cy,82,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=th.discA;ctx.beginPath();ctx.arc(cx,cy,13,0,Math.PI*2);ctx.fill();

  // Layered Mountains
  ctx.fillStyle=th.hillA;
  ctx.beginPath();ctx.moveTo(artX,artY+365);ctx.lineTo(artX+260,artY+220);ctx.lineTo(artX+470,artY+315);ctx.lineTo(artX+740,artY+190);ctx.lineTo(artX+artW,artY+285);ctx.lineTo(artX+artW,artY+artH);ctx.lineTo(artX,artY+artH);ctx.closePath();ctx.fill();
  ctx.fillStyle=th.hillB;
  ctx.beginPath();ctx.moveTo(artX,artY+390);ctx.lineTo(artX+190,artY+300);ctx.lineTo(artX+430,artY+365);ctx.lineTo(artX+690,artY+275);ctx.lineTo(artX+artW,artY+350);ctx.lineTo(artX+artW,artY+artH);ctx.lineTo(artX,artY+artH);ctx.closePath();ctx.fill();
  ctx.fillStyle=th.water;ctx.fillRect(artX,artY+355,artW,120);
  // Water sun shimmer
  ctx.strokeStyle=th.sunTop;ctx.lineWidth=6;ctx.lineCap='round';
  [[595,375,86],[575,396,126],[600,418,76],[585,440,104]].forEach(([sx,sy,len])=>{
   ctx.beginPath();ctx.moveTo(artX+sx,artY+sy);ctx.lineTo(artX+sx+len,artY+sy);ctx.stroke();
  });
  // Sailboat
  const bx=artX+370,by=artY+372;
  ctx.fillStyle='#fffbe8';ctx.beginPath();ctx.moveTo(bx-4,by-78);ctx.lineTo(bx-50,by);ctx.lineTo(bx-4,by);ctx.closePath();ctx.fill();
  ctx.fillStyle='#ff8059';ctx.beginPath();ctx.moveTo(bx+5,by-62);ctx.lineTo(bx+40,by);ctx.lineTo(bx+5,by);ctx.closePath();ctx.fill();
  ctx.fillStyle=th.discA;ctx.beginPath();ctx.moveTo(bx-58,by+6);ctx.lineTo(bx+50,by+6);ctx.lineTo(bx+34,by+22);ctx.lineTo(bx-42,by+22);ctx.closePath();ctx.fill();

  // Harbor Port Pill inside artwork top-left
  ctx.fillStyle=curTheme==='night'?'rgba(14,36,44,0.82)':'rgba(255,255,255,0.88)';
  roundRect(ctx,artX+34,artY+34,310,58,29);ctx.fill();
  ctx.fillStyle=th.accent;ctx.font='700 28px '+font;ctx.fillText('⚓ '+report.harbor.port,artX+60,artY+73);
  ctx.restore();

  // Main Card Body
  ctx.fillStyle=th.card;ctx.strokeStyle=th.cardBorder;ctx.lineWidth=2;
  roundRect(ctx,76,724,928,1050,38);ctx.fill();ctx.stroke();

  let y=812;
  ctx.fillStyle=th.text;ctx.font='800 68px '+font;ctx.fillText(report.harbor.title,128,y);
  y+=54;
  ctx.fillStyle=th.sub;ctx.font='500 31px '+font;
  const tagLines=wrapText(ctx,report.harbor.tagline,128,y,820,44,2);
  y+=tagLines*44+18;

  if(showTitle&&report.title){
   ctx.fillStyle=th.muted;ctx.font='600 26px '+font;
   wrapText(ctx,'歌单：'+report.title,128,y,820,36,1);
   y+=46;
  }

  // 4 Fact Grid Cards
  const stats=[
   ['样本曲目',report.trackCount+' 首'],
   ['不同歌手',report.uniqueArtistCount+' 位'],
   ['合作曲目',Math.round(report.collabRatio*100)+'%'],
   ['累计时长',report.totalText]
  ];
  const cardW=396,cardH=134,gap=32;
  stats.forEach(([label,val],idx)=>{
   const col=idx%2,row=Math.floor(idx/2);
   const sx=128+col*(cardW+gap),sy=y+row*(cardH+22);
   ctx.fillStyle=th.pillBg;roundRect(ctx,sx,sy,cardW,cardH,22);ctx.fill();
   ctx.fillStyle=th.muted;ctx.font='600 24px '+font;ctx.fillText(label,sx+28,sy+48);
   ctx.fillStyle=th.text;ctx.font='700 44px Arial,'+font;ctx.fillText(val,sx+28,sy+104);
  });
  y+=cardH*2+56;

  // Top 3 Artists Bar (privacy toggleable)
  if(showTopArtists&&report.topArtists.length){
   ctx.fillStyle=th.muted;ctx.font='700 24px '+font;ctx.fillText('最常收藏歌手（按曲目数）',128,y);
   y+=38;
   const maxC=report.topArtists[0].count||1;
   report.topArtists.slice(0,3).forEach(a=>{
    ctx.fillStyle=th.text;ctx.font='600 28px '+font;
    const label=a.name.length>16?a.name.slice(0,15)+'…':a.name;
    ctx.fillText(label,128,y+24);
    ctx.fillStyle=th.muted;ctx.font='600 26px Arial,'+font;
    const cntText=a.count+' 首';
    ctx.fillText(cntText,952-ctx.measureText(cntText).width,y+24);
    ctx.fillStyle=th.pillBg;roundRect(ctx,128,y+38,824,14,7);ctx.fill();
    ctx.fillStyle=th.accent;roundRect(ctx,128,y+38,Math.max(24,Math.round(824*(a.count/maxC))),14,7);ctx.fill();
    y+=76;
   });
   y+=14;
  }

  // Tags Pills
  if(report.tags.length){
   let px=128;
   ctx.font='600 24px '+font;
   for(const t of report.tags.slice(0,3)){
    const tw=Math.min(360,ctx.measureText(t.name).width+42);
    if(px+tw>952)break;
    ctx.fillStyle=th.accentSoft;roundRect(ctx,px,y,tw,48,24);ctx.fill();
    ctx.fillStyle=th.pillText;ctx.fillText(t.name,px+21,y+33);
    px+=tw+14;
   }
   y+=74;
  }

  // Factual Reason Box
  ctx.fillStyle=th.pillBg;roundRect(ctx,128,Math.min(y,1592),824,126,20);ctx.fill();
  ctx.fillStyle=th.sub;ctx.font='500 24px '+font;
  wrapText(ctx,'统计依据：'+report.harbor.reason,154,Math.min(y,1592)+44,772,36,3);

  // Footer Disclaimer
  ctx.fillStyle=th.muted;ctx.font='500 23px '+font;
  ctx.fillText('仅基于歌单元数据本地计算 · 默认隐藏私人链接与账号信息',76,1842);
  ctx.fillStyle=th.accent;ctx.font='700 24px Arial,'+font;
  const footRight='SongPort · 歌单港';
  ctx.fillText(footRight,1004-ctx.measureText(footRight).width,1842);
 }

 window.renderTasteView=()=>{
  const sec=$('tasteView');if(!sec||!library.length)return;
  const sel=$('tasteSource');
  const prevVal=sel.value;
  sel.replaceChildren(...library.map((d,i)=>new Option(d.name+' · '+d.count+' 首',String(i))));
  if(library.length>1)sel.add(new Option('全部歌单合并（去重后）','-1'));
  if([...sel.options].some(o=>o.value===prevVal))sel.value=prevVal;
  else sel.selectedIndex=0;

  const idx=Number(sel.value);
  let tracks,title,preview;
  if(idx===-1){
   const parsed=SongEngine.analyze(library,$('rules').value);
   tracks=SongEngine.merge(parsed.groups,$('prefer').value,keep,picks);
   title='合并歌单（'+library.length+' 份）';
   preview=library.some(d=>d.status==='preview-only');
  }else{
   const d=library[idx]||library[0];
   tracks=d.tracks;title=d.name;preview=d.status==='preview-only';
  }

  const report=SongTaste.analyze(tracks,{title,preview});
  lastReport=report;

  // Render Harbor Header & Facts
  $('tastePortBadge').textContent='⚓ '+report.harbor.port;
  $('tasteTitle').textContent=report.harbor.title;
  $('tasteTagline').textContent=report.harbor.tagline;
  $('tasteReason').textContent='统计依据：'+report.harbor.reason;
  $('tastePreviewWarn').hidden=!report.preview;
  $('tastePreviewWarn').textContent='含预览清单：本次统计仅基于已获取的 '+report.trackCount+' 首公开样本，不代表完整歌单。';

  // Fact Metrics
  const grid=$('tasteMetrics');grid.replaceChildren();
  const facts=[
   ['样本曲目数',report.trackCount+' 首','按曲目条目计，非播放次数'],
   ['不同歌手数',report.uniqueArtistCount+' 位','艺人覆盖度 '+Math.round(report.diversity*100)+'%'],
   ['合作曲目占比',Math.round(report.collabRatio*100)+'%','共 '+report.collabCount+' 首多艺人/feat.'],
   ['有时长记录',report.totalText,report.durationCount?'均长 '+report.avgText+'（'+report.durationCount+' 首有记录）':'当前样本未包含时长字段']
  ];
  for(const [k,v,sub] of facts){
   const card=el('div','','taste-metric');
   card.append(el('small',k),el('strong',v,'num'),el('span',sub,'taste-metric-sub'));
   grid.append(card);
  }

  // Explainable Clickable Tags
  const tagBox=$('tasteTags');tagBox.replaceChildren();
  const explainBox=$('tasteExplain');
  if(!report.tags.length){
   tagBox.append(el('small','样本少于 5 首时仅展示基础事实，不生成额外标签。'));
   explainBox.hidden=true;
  }else{
   if(!report.tags.some(t=>t.id===activeTagId))activeTagId=report.tags[0].id;
   for(const t of report.tags){
    const b=btn(t.name,()=>{activeTagId=t.id;renderTasteExplain()},'filter-pill');
    b.dataset.tid=t.id;
    b.setAttribute('aria-pressed',String(activeTagId===t.id));
    tagBox.append(b);
   }
   renderTasteExplain();
  }

  // Top Artists Breakdown
  const artBox=$('tasteArtists');artBox.replaceChildren();
  const maxC=report.topArtists[0]?.count||1;
  if(!report.topArtists.length){
   artBox.append(el('small','暂无歌手统计数据'));
  }else{
   for(const a of report.topArtists){
    const row=el('div','','artist-bar-row');
    const head=el('div','','bar');
    head.append(el('strong',a.name),el('span',a.count+' 首 · '+Math.round(a.ratio*100)+'%','num'));
    const track=el('div','','artist-track');
    const fill=el('span');fill.style.width=Math.max(6,Math.round(a.count/maxC*100))+'%';
    track.append(fill);
    row.append(head,track);artBox.append(row);
   }
  }

  // Version Tags Breakdown
  const verBox=$('tasteVersions');verBox.replaceChildren();
  if(!report.versions.length){
   verBox.append(el('small','未检测到明显的 Live / Remix / 伴奏 / 重制等版本标注。'));
  }else{
   for(const v of report.versions){
    verBox.append(el('span',v.label+' · '+v.count+' 首','badge b-neutral'));
   }
  }

  drawPoster($('tasteCanvas'),report);
 };

 function renderTasteExplain(){
  const box=$('tasteExplain');
  if(!lastReport||!lastReport.tags.length){box.hidden=true;return}
  const t=lastReport.tags.find(x=>x.id===activeTagId)||lastReport.tags[0];
  for(const b of $('tasteTags').querySelectorAll('[data-tid]')){
   b.setAttribute('aria-pressed',String(b.dataset.tid===t.id));
  }
  box.hidden=false;
  box.textContent='标签依据 · '+t.name+'：'+t.reason;
 }

 // Wire controls
 $('tasteSource')?.addEventListener('change',()=>window.renderTasteView());
 for(const b of document.querySelectorAll('#tasteThemes [data-theme]')){
  b.onclick=()=>{
   curTheme=b.dataset.theme;
   document.querySelectorAll('#tasteThemes [data-theme]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.theme===curTheme)));
   if(lastReport)drawPoster($('tasteCanvas'),lastReport);
  };
 }
 $('optShowTitle')?.addEventListener('change',e=>{
  showTitle=e.target.checked;
  if(lastReport)drawPoster($('tasteCanvas'),lastReport);
 });
 $('optShowArtists')?.addEventListener('change',e=>{
  showTopArtists=e.target.checked;
  if(lastReport)drawPoster($('tasteCanvas'),lastReport);
 });
 $('btnSavePoster')?.addEventListener('click',()=>{
  const canvas=$('tasteCanvas');
  if(!canvas||!lastReport)return;
  canvas.toBlob(blob=>{
   if(!blob){notify('海报生成失败，请重试');return}
   const a=el('a');
   a.href=URL.createObjectURL(blob);
   a.download='SongPort-海港品味卡-'+lastReport.harbor.port+'.png';
   document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   notify('已保存高清竖版海报 PNG（1080×1920）');
  },'image/png');
 });
 $('btnCopyTaste')?.addEventListener('click',async()=>{
  if(!lastReport)return;
  const text=SongTaste.summaryText(lastReport,{showTitle,showTopArtists});
  try{await navigator.clipboard.writeText(text);notify('已复制品味卡文字摘要')}
  catch{modal('复制品味卡摘要',text)}
 });
})();
