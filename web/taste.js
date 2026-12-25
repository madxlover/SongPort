'use strict';
// Local-only playlist taste facts, explainable Harbor Taste Card & Dual-Harbor Overlap Card.
// Pure metadata statistics; never infers listening counts, eras, genres or personality diagnoses.
const SongTaste=(()=>{
 const engine=typeof SongEngine!=='undefined'?SongEngine:(typeof require!=='undefined'?require('../mini/engine.js'):null);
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

 function artistMapOf(tracks){
  const map=new Map();
  for(const t of tracks||[]){
   if(!t||!t.title||!t.artist)continue;
   for(const [k,display] of extractArtists(t).list){
    const cur=map.get(k);
    if(cur)cur.count++;
    else map.set(k,{name:display,count:1});
   }
  }
  return map;
 }

 function analyze(tracks,meta={}){
  const list=Array.isArray(tracks)?tracks.filter(t=>t&&t.title&&t.artist):[];
  const trackCount=list.length;
  const artistCounts=new Map();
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

 // Dual-Harbor Overlap Analytics (strictly consistent with SongEngine.compare)
 function compareTaste(listA,listB,opts={}){
  const rule=opts.rule||'smart';
  const aObj={name:listA.name||'歌单 A',tracks:listA.tracks||[],status:listA.status};
  const bObj={name:listB.name||'歌单 B',tracks:listB.tracks||[],status:listB.status};
  const {groups}=engine.analyze([aObj,bObj],rule);
  const sets=engine.compare(groups,0,1);
  const sharedTracks=sets.both,onlyA=sets.left,onlyB=sets.right;
  const sharedCount=sharedTracks.length,onlyACount=onlyA.length,onlyBCount=onlyB.length;
  const countA=sharedCount+onlyACount,countB=sharedCount+onlyBCount;
  const unionCount=sharedCount+onlyACount+onlyBCount;
  const minSide=Math.min(countA,countB);
  const jaccard=unionCount?sharedCount/unionCount:0;
  const containment=minSide?sharedCount/minSide:0;

  const mapA=artistMapOf(aObj.tracks),mapB=artistMapOf(bObj.tracks);
  const sharedArtists=[];
  const uniqueArtistsA=[],uniqueArtistsB=[];
  for(const [k,vA] of mapA.entries()){
   if(mapB.has(k)){
    const vB=mapB.get(k);
    sharedArtists.push({name:vA.name,countA:vA.count,countB:vB.count,total:vA.count+vB.count});
   }else uniqueArtistsA.push(vA);
  }
  for(const [k,vB] of mapB.entries()){
   if(!mapA.has(k))uniqueArtistsB.push(vB);
  }
  sharedArtists.sort((x,y)=>y.total-x.total||x.name.localeCompare(y.name,'zh-CN'));
  uniqueArtistsA.sort((x,y)=>y.count-x.count||x.name.localeCompare(y.name,'zh-CN'));
  uniqueArtistsB.sort((x,y)=>y.count-x.count||x.name.localeCompare(y.name,'zh-CN'));

  const artistUnion=new Set([...mapA.keys(),...mapB.keys()]).size;
  const sharedArtistCount=sharedArtists.length;
  const artistOverlapRatio=artistUnion?sharedArtistCount/artistUnion:0;
  const preview=aObj.status==='preview-only'||bObj.status==='preview-only';
  const lowSample=countA<3||countB<3;

  let relation;
  const tags=[];
  const pctJ=Math.round(jaccard*100),pctC=Math.round(containment*100),pctA=Math.round(artistOverlapRatio*100);

  if(lowSample){
   relation={
    id:'starter',
    port:'轻舟初遇',
    title:'样本对比记录',
    tagline:'任一歌单少于 3 首，仅展示客观交集统计，不生成双港关系标签。',
    reason:'去重后歌单 A 共 '+countA+' 首、歌单 B 共 '+countB+' 首，共同曲目 '+sharedCount+' 首，共同歌手 '+sharedArtistCount+' 位。'
   };
  }else if(jaccard>=0.35||containment>=0.55){
   relation={
    id:'synced',
    port:'同频共泊港',
    title:'高重合共鸣',
    tagline:'两份歌单的航线高度贴合，像停在同一座灯塔下的两艘船。',
    reason:'共同收藏 '+sharedCount+' 首相同曲目（合并去重重合度 '+pctJ+'%，较小清单命中率 '+pctC+'%），共同歌手 '+sharedArtistCount+' 位。'
   };
  }else if(sharedCount===0&&sharedArtistCount>=2){
   relation={
    id:'echo',
    port:'隔海相望港',
    title:'同歌手不同曲',
    tagline:'选曲各不相同，却不约而同喜欢着同一批创作者。',
    reason:'虽然曲目交集为 0 首，但两份清单共同收藏了 '+sharedArtistCount+' 位歌手（歌手重合度 '+pctA+'%），如 '+sharedArtists.slice(0,2).map(a=>a.name).join('、')+'。'
   };
  }else if(sharedCount===0){
   relation={
    id:'parallel',
    port:'平行双航线',
    title:'全新探索海域',
    tagline:'两份歌单几乎没有交集，互换歌单就是一整片陌生海域。',
    reason:'在当前匹配规则下，两份歌单共同曲目 0 首（仅 A 有 '+onlyACount+' 首、仅 B 有 '+onlyBCount+' 首），共同歌手 '+sharedArtistCount+' 位。'
   };
  }else if(jaccard<0.2){
   relation={
    id:'complement',
    port:'互补双航道',
    title:'小交集大互补',
    tagline:'有几首共同的歌做灯塔，各自又带着大量彼此没收过的曲目。',
    reason:'共有 '+sharedCount+' 首交集曲目（重合度 '+pctJ+'%），同时仅 A 独有 '+onlyACount+' 首、仅 B 独有 '+onlyBCount+' 首，适合互相补单。'
   };
  }else{
   relation={
    id:'crossing',
    port:'双港交汇处',
    title:'均衡交集航线',
    tagline:'既有稳定重合的熟悉曲目，也保留了各自的独立收藏空间。',
    reason:'两份歌单去重后合计 '+unionCount+' 首，共有 '+sharedCount+' 首交集（重合度 '+pctJ+'%）与 '+sharedArtistCount+' 位共同歌手。'
   };
  }

  if(!lowSample){
   tags.push({
    id:'jaccard',
    name:'曲目重合 '+pctJ+'%',
    reason:'公式：共同曲目 '+sharedCount+' ÷ 合并去重总数 '+unionCount+' = '+pctJ+'%（较小歌单命中率 '+pctC+'%）。'
   });
   if(sharedArtistCount>0){
    tags.push({
     id:'shared-artists',
     name:'共同歌手 · '+sharedArtistCount+' 位',
     reason:'按规范化艺人集合求交集，共 '+sharedArtistCount+' / '+artistUnion+' 位重合（'+pctA+'%），高频共同歌手：'+sharedArtists.slice(0,3).map(a=>a.name).join('、')+'。'
    });
   }
   if(onlyACount+onlyBCount>0){
    tags.push({
     id:'diff-size',
     name:'可互补 '+(onlyACount+onlyBCount)+' 首',
     reason:'仅 A 独有 '+onlyACount+' 首，仅 B 独有 '+onlyBCount+' 首，可在「歌单工坊 → 歌单对比」按分组导出补单。'
    });
   }
  }

  return {
   nameA:aObj.name,nameB:bObj.name,
   countA,countB,sharedCount,onlyACount,onlyBCount,unionCount,
   jaccard,containment,
   sharedTracks,
   sharedArtists:sharedArtists.slice(0,5),
   sharedArtistCount,artistOverlapRatio,
   uniqueArtistsA:uniqueArtistsA.slice(0,3),
   uniqueArtistsB:uniqueArtistsB.slice(0,3),
   preview,lowSample,relation,tags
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

 function dualSummaryText(report,opts={}){
  const lines=[
   '⚓ SongPort · 双港交集默契卡',
   report.relation.port+' · '+report.relation.title,
   report.relation.tagline
  ];
  if(opts.showTitle)lines.push('对比歌单：A《'+report.nameA+'》 × B《'+report.nameB+'》');
  lines.push(
   '交集统计：共同曲目 '+report.sharedCount+' 首（重合度 '+Math.round(report.jaccard*100)+'%）· 共同歌手 '+report.sharedArtistCount+' 位 · 仅 A '+report.onlyACount+' 首 · 仅 B '+report.onlyBCount+' 首'
  );
  if(opts.showTopArtists&&report.sharedArtists.length){
   lines.push('共同歌手：'+report.sharedArtists.slice(0,3).map(a=>a.name).join('、'));
  }
  lines.push('依据：'+report.relation.reason);
  if(report.preview)lines.push('注：含预览清单，仅反映已获取样本。');
  lines.push('（仅基于歌单元数据本地对比，不代表播放次数）');
  return lines.join('\n');
 }

 return {analyze,compareTaste,summaryText,dualSummaryText,formatTotal,formatAvg};
})();
if(typeof module!=='undefined')module.exports=SongTaste;

// ===== Browser UI & Native Canvas Poster Generator (Single + Dual Harbor) =====
if(typeof document!=='undefined')(()=>{
 const themes={
  sunset:{
   bgTop:'#e6f6ed',bgBot:'#c5ece4',card:'#ffffff',cardBorder:'#cde5de',
   text:'#133036',sub:'#476561',muted:'#6c8380',accent:'#097e68',accentSoft:'#dff4eb',
   discA:'#112e38',discB:'#2a5a64',sunTop:'#ffc276',sunBot:'#ff715b',
   hillA:'#78cebe',hillB:'#3ea4a2',water:'#2ca89b',pillBg:'#eef8f4',pillText:'#076150',
   vennA:'rgba(9,126,104,0.62)',vennB:'rgba(255,132,96,0.62)'
  },
  vinyl:{
   bgTop:'#fdf1e4',bgBot:'#f4d3b8',card:'#ffffff',cardBorder:'#ecd8c6',
   text:'#2d1d16',sub:'#65483d',muted:'#8b6e61',accent:'#c85028',accentSoft:'#fce9df',
   discA:'#2a1a15',discB:'#543429',sunTop:'#ffd487',sunBot:'#e86538',
   hillA:'#e3a682',hillB:'#c67754',water:'#b9623d',pillBg:'#faf2ea',pillText:'#a23d1c',
   vennA:'rgba(200,80,40,0.62)',vennB:'rgba(235,168,84,0.62)'
  },
  mist:{
   bgTop:'#f8faf9',bgBot:'#eaf2ef',card:'#ffffff',cardBorder:'#dce6e2',
   text:'#182e32',sub:'#506765',muted:'#768b89',accent:'#0a7662',accentSoft:'#e8f4ef',
   discA:'#25454b',discB:'#406b72',sunTop:'#f6d59c',sunBot:'#e8a07a',
   hillA:'#a8d8cd',hillB:'#6db5ac',water:'#5bb3aa',pillBg:'#f0f6f4',pillText:'#1b5c50',
   vennA:'rgba(10,118,98,0.55)',vennB:'rgba(116,138,196,0.55)'
  },
  night:{
   bgTop:'#0e242c',bgBot:'#183b46',card:'#14313b',cardBorder:'#25505e',
   text:'#eef7f5',sub:'#b3d1cc',muted:'#82a8a4',accent:'#4dd6b7',accentSoft:'#1d4854',
   discA:'#091820',discB:'#1f4653',sunTop:'#ffe49e',sunBot:'#f29c64',
   hillA:'#1d5662',hillB:'#15414d',water:'#216b75',pillBg:'#1c4552',pillText:'#7ce8cf',
   vennA:'rgba(77,214,183,0.52)',vennB:'rgba(242,156,100,0.58)'
  }
 };

 let tasteSub='single',curTheme='sunset',posterRatio='portrait',showTitle=false,showTopArtists=true,customNote='';
 let activeTagId=null,lastSingle=null,lastDual=null;
 const themeOrder=['sunset','vinyl','mist','night'];

 function roundRect(ctx,x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
 }
 function wrapText(ctx,text,x,y,maxW,lineH,maxLines){
  const chars=[...String(text||'')];let line='',lines=[];
  for(const ch of chars){
   if(ctx.measureText(line+ch).width>maxW&&line){lines.push(line);line=ch;if(lines.length>=maxLines)break}
   else line+=ch;
  }
  if(line&&lines.length<maxLines)lines.push(line);
  lines.forEach((l,i)=>ctx.fillText(l,x,y+i*lineH));
  return lines.length;
 }
 function drawBrandHeader(ctx,th,font,subtitle,previewText){
  ctx.fillStyle=th.accent;roundRect(ctx,76,74,64,64,18);ctx.fill();
  ctx.strokeStyle='#ffffff';ctx.lineWidth=5;ctx.lineCap='round';
  [[90,108,90,100],[100,118,100,92],[108,125,108,86],[117,118,117,94],[126,110,126,101]].forEach(([x1,y1,x2,y2])=>{
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  });
  ctx.fillStyle=th.text;ctx.font='700 40px Arial,'+font;ctx.fillText('SongPort · 歌单港',160,120);
  ctx.fillStyle=th.muted;ctx.font='600 24px '+font;ctx.fillText(subtitle,76,184);
  if(previewText){
   ctx.fillStyle=th.pillBg;roundRect(ctx,710,82,294,48,24);ctx.fill();
   ctx.fillStyle=th.pillText;ctx.font='600 24px '+font;ctx.fillText(previewText,742,115);
  }
 }
 function drawFooter(ctx,th,font){
  ctx.fillStyle=th.muted;ctx.font='500 23px '+font;
  ctx.fillText('仅基于歌单元数据本地计算 · 默认隐藏私人链接与账号信息',76,1842);
  ctx.fillStyle=th.accent;ctx.font='700 24px Arial,'+font;
  const footRight='SongPort · 歌单港';
  ctx.fillText(footRight,1004-ctx.measureText(footRight).width,1842);
 }

 function drawSinglePoster(canvas,report){
  if(!canvas||!report)return;
  const W=1080,H=1920;canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d'),th=themes[curTheme]||themes.sunset;
  const font='"PingFang SC","Segoe UI","Microsoft YaHei",sans-serif';
  const serif='"Georgia","Songti SC","STSong","Noto Serif SC",serif';
  const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,th.bgTop);bg.addColorStop(1,th.bgBot);
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);

  drawBrandHeader(ctx,th,font,'HARBOR TASTE EDITION · NO.'+String(report.trackCount).padStart(3,'0'),report.preview?'预览样本 · '+report.trackCount+' 首':'');

  // Artwork Box
  const artX=76,artY=220,artW=928,artH=470;
  ctx.save();roundRect(ctx,artX,artY,artW,artH,24);ctx.clip();
  const sky=ctx.createLinearGradient(artX,artY,artX+artW,artY+artH);
  sky.addColorStop(0,curTheme==='night'?'#122e39':'#ebf9f0');
  sky.addColorStop(1,curTheme==='night'?'#204b59':'#bfe9e0');
  ctx.fillStyle=sky;ctx.fillRect(artX,artY,artW,artH);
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
  ctx.fillStyle=th.hillA;
  ctx.beginPath();ctx.moveTo(artX,artY+365);ctx.lineTo(artX+260,artY+220);ctx.lineTo(artX+470,artY+315);ctx.lineTo(artX+740,artY+190);ctx.lineTo(artX+artW,artY+285);ctx.lineTo(artX+artW,artY+artH);ctx.lineTo(artX,artY+artH);ctx.closePath();ctx.fill();
  ctx.fillStyle=th.hillB;
  ctx.beginPath();ctx.moveTo(artX,artY+390);ctx.lineTo(artX+190,artY+300);ctx.lineTo(artX+430,artY+365);ctx.lineTo(artX+690,artY+275);ctx.lineTo(artX+artW,artY+350);ctx.lineTo(artX+artW,artY+artH);ctx.lineTo(artX,artY+artH);ctx.closePath();ctx.fill();
  ctx.fillStyle=th.water;ctx.fillRect(artX,artY+355,artW,120);
  ctx.strokeStyle=th.sunTop;ctx.lineWidth=6;ctx.lineCap='round';
  [[595,375,86],[575,396,126],[600,418,76],[585,440,104]].forEach(([sx,sy,len])=>{
   ctx.beginPath();ctx.moveTo(artX+sx,artY+sy);ctx.lineTo(artX+sx+len,artY+sy);ctx.stroke();
  });
  const bx=artX+370,by=artY+372;
  ctx.fillStyle='#fffbe8';ctx.beginPath();ctx.moveTo(bx-4,by-78);ctx.lineTo(bx-50,by);ctx.lineTo(bx-4,by);ctx.closePath();ctx.fill();
  ctx.fillStyle='#ff8059';ctx.beginPath();ctx.moveTo(bx+5,by-62);ctx.lineTo(bx+40,by);ctx.lineTo(bx+5,by);ctx.closePath();ctx.fill();
  ctx.fillStyle=th.discA;ctx.beginPath();ctx.moveTo(bx-58,by+6);ctx.lineTo(bx+50,by+6);ctx.lineTo(bx+34,by+22);ctx.lineTo(bx-42,by+22);ctx.closePath();ctx.fill();
  ctx.fillStyle=curTheme==='night'?'rgba(14,36,44,0.84)':'rgba(255,255,255,0.9)';
  roundRect(ctx,artX+32,artY+32,276,52,12);ctx.fill();
  ctx.fillStyle=th.accent;ctx.font='700 26px '+font;ctx.fillText('PORT / '+report.harbor.port,artX+54,artY+67);
  ctx.restore();

  ctx.fillStyle=th.card;ctx.strokeStyle=th.cardBorder;ctx.lineWidth=2;
  roundRect(ctx,76,724,928,1050,24);ctx.fill();ctx.stroke();
  let y=812;
  ctx.fillStyle=th.text;ctx.font='700 68px '+serif;ctx.fillText(report.harbor.title,128,y);y+=54;
  ctx.fillStyle=th.sub;ctx.font='500 31px '+font;y+=wrapText(ctx,report.harbor.tagline,128,y,820,44,2)*44+18;
  if(customNote){ctx.fillStyle=th.accent;ctx.font='700 28px '+font;wrapText(ctx,'「'+customNote+'」',128,y,820,38,1);y+=46}
  if(showTitle&&report.title){ctx.fillStyle=th.muted;ctx.font='600 26px '+font;wrapText(ctx,'歌单：'+report.title,128,y,820,36,1);y+=46}

  const stats=[['样本曲目',report.trackCount+' 首'],['不同歌手',report.uniqueArtistCount+' 位'],['合作曲目',Math.round(report.collabRatio*100)+'%'],['累计时长',report.totalText]];
  const cardW=396,cardH=134,gap=32;
  stats.forEach(([label,val],idx)=>{
   const sx=128+(idx%2)*(cardW+gap),sy=y+Math.floor(idx/2)*(cardH+22);
   ctx.fillStyle=th.pillBg;roundRect(ctx,sx,sy,cardW,cardH,22);ctx.fill();
   ctx.fillStyle=th.muted;ctx.font='600 24px '+font;ctx.fillText(label,sx+28,sy+48);
   ctx.fillStyle=th.text;ctx.font='700 44px Arial,'+font;ctx.fillText(val,sx+28,sy+104);
  });
  y+=cardH*2+56;

  if(showTopArtists&&report.topArtists.length){
   ctx.fillStyle=th.muted;ctx.font='700 24px '+font;ctx.fillText('最常收藏歌手（按曲目数）',128,y);y+=38;
   const maxC=report.topArtists[0].count||1;
   report.topArtists.slice(0,3).forEach(a=>{
    ctx.fillStyle=th.text;ctx.font='600 28px '+font;
    ctx.fillText(a.name.length>16?a.name.slice(0,15)+'…':a.name,128,y+24);
    ctx.fillStyle=th.muted;ctx.font='600 26px Arial,'+font;
    const cntText=a.count+' 首';ctx.fillText(cntText,952-ctx.measureText(cntText).width,y+24);
    ctx.fillStyle=th.pillBg;roundRect(ctx,128,y+38,824,14,7);ctx.fill();
    ctx.fillStyle=th.accent;roundRect(ctx,128,y+38,Math.max(24,Math.round(824*(a.count/maxC))),14,7);ctx.fill();
    y+=76;
   });
   y+=14;
  }

  if(report.tags.length){
   let px=128;ctx.font='600 24px '+font;
   for(const t of report.tags.slice(0,3)){
    const tw=Math.min(360,ctx.measureText(t.name).width+42);
    if(px+tw>952)break;
    ctx.fillStyle=th.accentSoft;roundRect(ctx,px,y,tw,48,24);ctx.fill();
    ctx.fillStyle=th.pillText;ctx.fillText(t.name,px+21,y+33);px+=tw+14;
   }
   y+=74;
  }

  ctx.fillStyle=th.pillBg;roundRect(ctx,128,Math.min(y,1592),824,126,20);ctx.fill();
  ctx.fillStyle=th.sub;ctx.font='500 24px '+font;
  wrapText(ctx,'统计依据：'+report.harbor.reason,154,Math.min(y,1592)+44,772,36,3);
  drawFooter(ctx,th,font);
 }

 function drawDualPoster(canvas,report){
  if(!canvas||!report)return;
  const W=1080,H=1920;canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d'),th=themes[curTheme]||themes.sunset;
  const font='"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
  const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,th.bgTop);bg.addColorStop(1,th.bgBot);
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);

  drawBrandHeader(ctx,th,font,'DUAL-HARBOR OVERLAP CARD',report.preview?'含预览清单':'');

  // Dual Venn Vinyl Artwork
  const artX=76,artY=220,artW=928,artH=470;
  ctx.save();roundRect(ctx,artX,artY,artW,artH,38);ctx.clip();
  const sky=ctx.createLinearGradient(artX,artY,artX+artW,artY+artH);
  sky.addColorStop(0,curTheme==='night'?'#102833':'#eaf8f0');
  sky.addColorStop(1,curTheme==='night'?'#204b59':'#c2eae2');
  ctx.fillStyle=sky;ctx.fillRect(artX,artY,artW,artH);

  const cy=artY+250,ax=artX+355,bx=artX+573,rad=165;
  ctx.fillStyle=th.vennA;ctx.beginPath();ctx.arc(ax,cy,rad,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=th.vennB;ctx.beginPath();ctx.arc(bx,cy,rad,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,0.45)';ctx.lineWidth=3;
  ctx.beginPath();ctx.arc(ax,cy,rad,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.arc(bx,cy,rad,0,Math.PI*2);ctx.stroke();
  // Vinyl groove arcs inside circles
  ctx.strokeStyle='rgba(255,255,255,0.22)';ctx.lineWidth=2;
  for(const r of [95,125]){
   ctx.beginPath();ctx.arc(ax,cy,r,0,Math.PI*2);ctx.stroke();
   ctx.beginPath();ctx.arc(bx,cy,r,0,Math.PI*2);ctx.stroke();
  }
  // Center overlap badge
  ctx.fillStyle=curTheme==='night'?'rgba(14,36,44,0.9)':'rgba(255,255,255,0.94)';
  roundRect(ctx,artX+376,cy-54,176,108,28);ctx.fill();
  ctx.fillStyle=th.accent;ctx.font='800 48px Arial,'+font;
  const pctStr=Math.round(report.jaccard*100)+'%';
  ctx.fillText(pctStr,artX+464-ctx.measureText(pctStr).width/2,cy+6);
  ctx.fillStyle=th.muted;ctx.font='600 22px '+font;
  const subStr='曲目重合度';
  ctx.fillText(subStr,artX+464-ctx.measureText(subStr).width/2,cy+38);

  // Side counts
  ctx.fillStyle='#ffffff';ctx.font='700 28px '+font;
  ctx.fillText('A · '+report.countA+' 首',ax-115,cy+10);
  ctx.fillText('B · '+report.countB+' 首',bx+18,cy+10);

  ctx.fillStyle=curTheme==='night'?'rgba(14,36,44,0.84)':'rgba(255,255,255,0.9)';
  roundRect(ctx,artX+32,artY+32,276,52,12);ctx.fill();
  ctx.fillStyle=th.accent;ctx.font='700 26px '+font;ctx.fillText('DUAL / '+report.relation.port,artX+52,artY+67);
  ctx.restore();

  // Main Card Body
  ctx.fillStyle=th.card;ctx.strokeStyle=th.cardBorder;ctx.lineWidth=2;
  roundRect(ctx,76,724,928,1050,24);ctx.fill();ctx.stroke();
  let y=812;
  ctx.fillStyle=th.text;ctx.font='700 64px "Georgia","Songti SC","STSong",serif';ctx.fillText(report.relation.title,128,y);y+=52;
  ctx.fillStyle=th.sub;ctx.font='500 30px '+font;y+=wrapText(ctx,report.relation.tagline,128,y,820,44,2)*44+16;
  if(customNote){ctx.fillStyle=th.accent;ctx.font='700 28px '+font;wrapText(ctx,'「'+customNote+'」',128,y,820,38,1);y+=46}
  if(showTitle){
   ctx.fillStyle=th.muted;ctx.font='600 25px '+font;
   wrapText(ctx,'A《'+report.nameA+'》 × B《'+report.nameB+'》',128,y,820,36,1);y+=44;
  }

  const stats=[
   ['共同曲目',report.sharedCount+' 首'],
   ['共同歌手',report.sharedArtistCount+' 位'],
   ['仅 A 独有',report.onlyACount+' 首'],
   ['仅 B 独有',report.onlyBCount+' 首']
  ];
  const cardW=396,cardH=132,gap=32;
  stats.forEach(([label,val],idx)=>{
   const sx=128+(idx%2)*(cardW+gap),sy=y+Math.floor(idx/2)*(cardH+22);
   ctx.fillStyle=th.pillBg;roundRect(ctx,sx,sy,cardW,cardH,22);ctx.fill();
   ctx.fillStyle=th.muted;ctx.font='600 24px '+font;ctx.fillText(label,sx+28,sy+46);
   ctx.fillStyle=th.text;ctx.font='700 44px Arial,'+font;ctx.fillText(val,sx+28,sy+102);
  });
  y+=cardH*2+54;

  if(showTopArtists&&report.sharedArtists.length){
   ctx.fillStyle=th.muted;ctx.font='700 24px '+font;ctx.fillText('共同收藏歌手',128,y);y+=34;
   let px=128;ctx.font='600 25px '+font;
   for(const a of report.sharedArtists.slice(0,4)){
    const text=a.name+' ('+a.countA+'+'+a.countB+')';
    const tw=Math.min(340,ctx.measureText(text).width+38);
    if(px+tw>952)break;
    ctx.fillStyle=th.accentSoft;roundRect(ctx,px,y,tw,48,24);ctx.fill();
    ctx.fillStyle=th.pillText;ctx.fillText(text,px+19,y+33);px+=tw+14;
   }
   y+=74;
  }

  if(report.sharedTracks.length){
   ctx.fillStyle=th.muted;ctx.font='700 24px '+font;ctx.fillText('共同曲目节选',128,y);y+=40;
   report.sharedTracks.slice(0,4).forEach((t,i)=>{
    ctx.fillStyle=th.text;ctx.font='600 27px '+font;
    const line=(i+1)+'. '+t.title+' — '+t.artist;
    ctx.fillText(line.length>34?line.slice(0,33)+'…':line,128,y);y+=44;
   });
   y+=14;
  }

  ctx.fillStyle=th.pillBg;roundRect(ctx,128,Math.min(y,1592),824,126,20);ctx.fill();
  ctx.fillStyle=th.sub;ctx.font='500 24px '+font;
  wrapText(ctx,'对比依据：'+report.relation.reason,154,Math.min(y,1592)+44,772,36,3);
  drawFooter(ctx,th,font);
 }

 function drawSquarePoster(canvas,mode,report){
  if(!canvas||!report)return;
  const W=1080,H=1080;canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d'),th=themes[curTheme]||themes.sunset;
  const font='"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
  const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,th.bgTop);bg.addColorStop(1,th.bgBot);
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);

  // Compact Brand Header
  ctx.fillStyle=th.accent;roundRect(ctx,64,56,48,48,14);ctx.fill();
  ctx.strokeStyle='#ffffff';ctx.lineWidth=4;ctx.lineCap='round';
  [[76,82,76,76],[84,90,84,68],[90,94,90,64],[97,89,97,71],[103,83,103,77]].forEach(([x1,y1,x2,y2])=>{
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  });
  ctx.fillStyle=th.text;ctx.font='700 32px Arial,'+font;ctx.fillText('SongPort · 歌单港',126,92);

  const portLabel=mode==='dual'?('DUAL · '+report.relation.port):('PORT · '+report.harbor.port);
  ctx.fillStyle=th.accentSoft;roundRect(ctx,692,56,324,46,12);ctx.fill();
  ctx.fillStyle=th.pillText;ctx.font='700 22px '+font;ctx.fillText(portLabel,716,86);

  // Square Main Card
  ctx.fillStyle=th.card;ctx.strokeStyle=th.cardBorder;ctx.lineWidth=2;
  roundRect(ctx,64,132,952,852,22);ctx.fill();ctx.stroke();

  // Mini Harbor / Venn Graphic top-right inside card
  if(mode==='dual'){
   ctx.fillStyle=th.vennA;ctx.beginPath();ctx.arc(810,248,74,0,Math.PI*2);ctx.fill();
   ctx.fillStyle=th.vennB;ctx.beginPath();ctx.arc(902,248,74,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='#fff';ctx.font='800 32px Arial,'+font;
   const pct=Math.round(report.jaccard*100)+'%';
   ctx.fillText(pct,856-ctx.measureText(pct).width/2,260);
  }else{
   ctx.fillStyle=th.discA;ctx.beginPath();ctx.arc(870,248,92,0,Math.PI*2);ctx.fill();
   const sg=ctx.createLinearGradient(870,206,870,290);sg.addColorStop(0,th.sunTop);sg.addColorStop(1,th.sunBot);
   ctx.fillStyle=sg;ctx.beginPath();ctx.arc(870,248,40,0,Math.PI*2);ctx.fill();
   ctx.fillStyle=th.discA;ctx.beginPath();ctx.arc(870,248,7,0,Math.PI*2);ctx.fill();
  }

  let y=224;
  ctx.fillStyle=th.text;ctx.font='800 58px '+font;
  ctx.fillText(mode==='dual'?report.relation.title:report.harbor.title,112,y);y+=50;
  ctx.fillStyle=th.sub;ctx.font='500 26px '+font;
  y+=wrapText(ctx,mode==='dual'?report.relation.tagline:report.harbor.tagline,112,y,610,38,2)*38+20;
  if(customNote){
   ctx.fillStyle=th.accent;ctx.font='700 24px '+font;
   wrapText(ctx,'「'+customNote+'」',112,y,640,34,1);y+=38;
  }
  if(showTitle){
   ctx.fillStyle=th.muted;ctx.font='600 22px '+font;
   const tLine=mode==='dual'?('A《'+report.nameA+'》 × B《'+report.nameB+'》'):('歌单：'+report.title);
   wrapText(ctx,tLine,112,y,850,32,1);y+=38;
  }

  // 4-column compact metrics row
  const stats=mode==='dual'
   ?[['共同曲目',report.sharedCount+' 首'],['共同歌手',report.sharedArtistCount+' 位'],['仅 A 独有',report.onlyACount+' 首'],['仅 B 独有',report.onlyBCount+' 首']]
   :[['样本曲目',report.trackCount+' 首'],['不同歌手',report.uniqueArtistCount+' 位'],['合作占比',Math.round(report.collabRatio*100)+'%'],['累计时长',report.totalText]];
  const cw=204,ch=122,gp=16;
  stats.forEach(([lbl,val],idx)=>{
   const sx=112+idx*(cw+gp);
   ctx.fillStyle=th.pillBg;roundRect(ctx,sx,y,cw,ch,18);ctx.fill();
   ctx.fillStyle=th.muted;ctx.font='600 20px '+font;ctx.fillText(lbl,sx+18,y+40);
   ctx.fillStyle=th.text;ctx.font='700 32px Arial,'+font;ctx.fillText(val,sx+18,y+92);
  });
  y+=ch+36;

  // Artists / Shared Artists Pills
  const artistPills=mode==='dual'
   ?report.sharedArtists.slice(0,4).map(a=>a.name+' ('+a.countA+'+'+a.countB+')')
   :report.topArtists.slice(0,4).map(a=>a.name+' · '+a.count+'首');
  if(showTopArtists&&artistPills.length){
   ctx.fillStyle=th.muted;ctx.font='700 22px '+font;
   ctx.fillText(mode==='dual'?'共同收藏歌手':'最常收藏歌手',112,y);y+=28;
   let px=112;ctx.font='600 23px '+font;
   for(const text of artistPills){
    const tw=Math.min(280,ctx.measureText(text).width+34);
    if(px+tw>968)break;
    ctx.fillStyle=th.accentSoft;roundRect(ctx,px,y,tw,44,22);ctx.fill();
    ctx.fillStyle=th.pillText;ctx.fillText(text,px+17,y+30);px+=tw+12;
   }
   y+=66;
  }

  // Factual Reason Box
  ctx.fillStyle=th.pillBg;roundRect(ctx,112,Math.min(y,808),856,126,18);ctx.fill();
  ctx.fillStyle=th.sub;ctx.font='500 23px '+font;
  const reasonText=(mode==='dual'?'对比依据：'+report.relation.reason:'统计依据：'+report.harbor.reason);
  wrapText(ctx,reasonText,136,Math.min(y,808)+42,808,35,3);

  // Footer
  ctx.fillStyle=th.muted;ctx.font='500 21px '+font;
  ctx.fillText('仅基于歌单元数据本地计算 · 不代表播放次数',64,1034);
  ctx.fillStyle=th.accent;ctx.font='700 22px Arial,'+font;
  const right='SongPort V0.9';
  ctx.fillText(right,1016-ctx.measureText(right).width,1034);
 }

 function redrawActivePoster(){
  const canvas=$('tasteCanvas');
  if(!canvas)return;
  canvas.classList.toggle('is-square',posterRatio==='square');
  if(tasteSub==='dual'&&lastDual){
   if(posterRatio==='square')drawSquarePoster(canvas,'dual',lastDual);
   else drawDualPoster(canvas,lastDual);
  }else if(lastSingle){
   if(posterRatio==='square')drawSquarePoster(canvas,'single',lastSingle);
   else drawSinglePoster(canvas,lastSingle);
  }
 }

 function setPosterTheme(id){
  curTheme=themes[id]?id:'sunset';
  document.querySelectorAll('#tasteThemes [data-theme]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.theme===curTheme)));
  redrawActivePoster();
 }
 window.syncPosterThemeWithSite=siteId=>{
  const map={harbor:'sunset',sunset:'vinyl',midnight:'night',editorial:'mist'};
  if(map[siteId])setPosterTheme(map[siteId]);
 };
 window.openSingleTaste=idx=>{
  tasteSub='single';
  setView('taste');
  if(library[idx])$('tasteSource').value=String(idx);
  setTasteSub('single');
 };

 function setTasteSub(next){
  tasteSub=next;
  for(const b of document.querySelectorAll('#tasteModeTabs [data-tsub]')){
   b.setAttribute('aria-pressed',String(b.dataset.tsub===next));
  }
  window.renderTasteView();
 }
 window.openDualTaste=(idxA,idxB)=>{
  tasteSub='dual';
  setView('taste');
  if(library[idxA])$('tasteDualA').value=String(idxA);
  if(library[idxB])$('tasteDualB').value=String(idxB);
  setTasteSub('dual');
 };

 window.renderTasteView=()=>{
  const sec=$('tasteView');if(!sec||!library.length)return;
  for(const b of document.querySelectorAll('#tasteModeTabs [data-tsub]')){
   b.setAttribute('aria-pressed',String(b.dataset.tsub===tasteSub));
  }
  const needMore=tasteSub==='dual'&&library.length<2;
  $('tasteDualEmpty').hidden=!needMore;
  $('tasteStudioGrid').hidden=needMore;
  if(needMore)return;

  $('tasteSingleControls').hidden=tasteSub!=='single';
  $('tasteDualControls').hidden=tasteSub!=='dual';
  $('tasteSingleExtras').hidden=tasteSub!=='single';
  $('tasteDualExtras').hidden=tasteSub!=='dual';

  if(tasteSub==='single'){
   const sel=$('tasteSource'),prevVal=sel.value;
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
   lastSingle=report;

   $('tastePortBadge').textContent=report.harbor.port;
   $('tasteTitle').textContent=report.harbor.title;
   $('tasteTagline').textContent=report.harbor.tagline;
   $('tasteReason').textContent='统计依据：'+report.harbor.reason;
   $('tastePreviewWarn').hidden=!report.preview;
   $('tastePreviewWarn').textContent='含预览清单：本次统计仅基于已获取的 '+report.trackCount+' 首公开样本，不代表完整歌单。';

   renderMetrics([
    ['样本曲目数',report.trackCount+' 首','按曲目条目计，非播放次数'],
    ['不同歌手数',report.uniqueArtistCount+' 位','艺人覆盖度 '+Math.round(report.diversity*100)+'%'],
    ['合作曲目占比',Math.round(report.collabRatio*100)+'%','共 '+report.collabCount+' 首多艺人/feat.'],
    ['有时长记录',report.totalText,report.durationCount?'均长 '+report.avgText+'（'+report.durationCount+' 首有记录）':'当前样本未包含时长字段']
   ]);
   renderTags(report.tags,'样本少于 5 首时仅展示基础事实，不生成额外标签。');

   const artBox=$('tasteArtists');artBox.replaceChildren();
   const maxC=report.topArtists[0]?.count||1;
   if(!report.topArtists.length)artBox.append(el('small','暂无歌手统计数据'));
   else for(const a of report.topArtists){
    const row=el('div','','artist-bar-row'),head=el('div','','bar');
    head.append(el('strong',a.name),el('span',a.count+' 首 · '+Math.round(a.ratio*100)+'%','num'));
    const track=el('div','','artist-track'),fill=el('span');
    fill.style.width=Math.max(6,Math.round(a.count/maxC*100))+'%';
    track.append(fill);row.append(head,track);artBox.append(row);
   }

   const verBox=$('tasteVersions');verBox.replaceChildren();
   if(!report.versions.length)verBox.append(el('small','未检测到明显的 Live / Remix / 伴奏 / 重制等版本标注。'));
   else for(const v of report.versions)verBox.append(el('span',v.label+' · '+v.count+' 首','badge b-neutral'));

   redrawActivePoster();
  }else{
   const selA=$('tasteDualA'),selB=$('tasteDualB');
   const pA=selA.value,pB=selB.value;
   selA.replaceChildren(...library.map((d,i)=>new Option('A · '+d.name,String(i))));
   selB.replaceChildren(...library.map((d,i)=>new Option('B · '+d.name,String(i))));
   selA.value=library[+pA]?pA:'0';
   selB.value=(library[+pB]&&pB!==selA.value)?pB:String((+selA.value+1)%library.length);

   const report=SongTaste.compareTaste(library[+selA.value],library[+selB.value],{rule:$('rules').value});
   lastDual=report;

   $('tastePortBadge').textContent=report.relation.port;
   $('tasteTitle').textContent=report.relation.title;
   $('tasteTagline').textContent=report.relation.tagline;
   $('tasteReason').textContent='对比依据：'+report.relation.reason;
   $('tastePreviewWarn').hidden=!report.preview;
   $('tastePreviewWarn').textContent='含预览清单：本次双港交集仅基于已获取的公开样本对比。';

   renderMetrics([
    ['共同曲目',report.sharedCount+' 首','合并去重重合度 '+Math.round(report.jaccard*100)+'%'],
    ['共同歌手',report.sharedArtistCount+' 位','歌手集合重合度 '+Math.round(report.artistOverlapRatio*100)+'%'],
    ['仅 A 独有',report.onlyACount+' 首','A 去重后共 '+report.countA+' 首'],
    ['仅 B 独有',report.onlyBCount+' 首','B 去重后共 '+report.countB+' 首']
   ]);
   renderTags(report.tags,'任一歌单少于 3 首时仅展示客观交集数据。');

   const sArt=$('dualSharedArtists');sArt.replaceChildren();
   if(!report.sharedArtists.length)sArt.append(el('small','两份歌单暂无共同收藏的歌手。'));
   else for(const a of report.sharedArtists){
    sArt.append(el('span',a.name+'（A '+a.countA+' / B '+a.countB+'）','badge b-brand'));
   }

   const sTrk=$('dualSharedTracks');sTrk.replaceChildren();
   if(!report.sharedTracks.length)sTrk.append(el('small','两份歌单暂无完全重合的曲目，适合去「歌单对比」互相补单。'));
   else report.sharedTracks.slice(0,12).forEach((t,i)=>{
    const row=el('div','','q-item');
    row.append(el('span',(i+1)+'. '+t.title+' — '+t.artist),el('span',t.album||'—','num'));
    sTrk.append(row);
   });

   redrawActivePoster();
  }
 };

 function renderMetrics(facts){
  const grid=$('tasteMetrics');grid.replaceChildren();
  for(const [k,v,sub] of facts){
   const card=el('div','','taste-metric');
   card.append(el('small',k),el('strong',v,'num'),el('span',sub,'taste-metric-sub'));
   grid.append(card);
  }
 }
 function renderTags(tags,emptyMsg){
  const tagBox=$('tasteTags');tagBox.replaceChildren();
  const explainBox=$('tasteExplain');
  if(!tags.length){tagBox.append(el('small',emptyMsg));explainBox.hidden=true;return}
  if(!tags.some(t=>t.id===activeTagId))activeTagId=tags[0].id;
  for(const t of tags){
   const b=btn(t.name,()=>{activeTagId=t.id;renderTasteExplain(tags)},'filter-pill');
   b.dataset.tid=t.id;b.setAttribute('aria-pressed',String(activeTagId===t.id));
   tagBox.append(b);
  }
  renderTasteExplain(tags);
 }
 function renderTasteExplain(tags){
  const box=$('tasteExplain');
  const list=tags||(tasteSub==='dual'?lastDual?.tags:lastSingle?.tags)||[];
  if(!list.length){box.hidden=true;return}
  const t=list.find(x=>x.id===activeTagId)||list[0];
  for(const b of $('tasteTags').querySelectorAll('[data-tid]')){
   b.setAttribute('aria-pressed',String(b.dataset.tid===t.id));
  }
  box.hidden=false;box.textContent='标签依据 · '+t.name+'：'+t.reason;
 }

 // Wire controls
 for(const b of document.querySelectorAll('#tasteModeTabs [data-tsub]')){
  b.onclick=()=>setTasteSub(b.dataset.tsub);
 }
 $('tasteSource')?.addEventListener('change',()=>window.renderTasteView());
 for(const id of ['tasteDualA','tasteDualB']){
  $(id)?.addEventListener('change',()=>{
   const other=id==='tasteDualA'?'tasteDualB':'tasteDualA';
   if($(id).value===$(other).value)$(other).selectedIndex=($(id).selectedIndex+1)%library.length;
   window.renderTasteView();
  });
 }
 $('tasteDualSwap')?.addEventListener('click',()=>{
  const a=$('tasteDualA').value;$('tasteDualA').value=$('tasteDualB').value;$('tasteDualB').value=a;
  window.renderTasteView();
 });
 $('btnAddSecondForDual')?.addEventListener('click',()=>$('addMore').click());
 $('btnDiffToTaste')?.addEventListener('click',()=>{
  if(library.length>=2)window.openDualTaste(+$('a').value,+$('b').value);
 });

 for(const b of document.querySelectorAll('#tasteThemes [data-theme]')){
  b.onclick=()=>setPosterTheme(b.dataset.theme);
 }
 for(const b of document.querySelectorAll('#tasteRatioSeg [data-ratio]')){
  b.onclick=()=>{
   posterRatio=b.dataset.ratio;
   document.querySelectorAll('#tasteRatioSeg [data-ratio]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.ratio===posterRatio)));
   redrawActivePoster();
  };
 }
 $('btnCycleTheme')?.addEventListener('click',()=>{
  const next=themeOrder[(themeOrder.indexOf(curTheme)+1)%themeOrder.length];
  setPosterTheme(next);
 });
 $('tasteNote')?.addEventListener('input',e=>{customNote=e.target.value.trim();redrawActivePoster()});
 $('optShowTitle')?.addEventListener('change',e=>{showTitle=e.target.checked;redrawActivePoster()});
 $('optShowArtists')?.addEventListener('change',e=>{showTopArtists=e.target.checked;redrawActivePoster()});
 $('btnSavePoster')?.addEventListener('click',()=>{
  const canvas=$('tasteCanvas');
  const active=tasteSub==='dual'?lastDual:lastSingle;
  if(!canvas||!active)return;
  const suffix=tasteSub==='dual'?('双港交集卡-'+active.relation.port):('海港品味卡-'+active.harbor.port);
  canvas.toBlob(blob=>{
   if(!blob){notify('海报生成失败，请重试');return}
   const a=el('a');a.href=URL.createObjectURL(blob);a.download='SongPort-'+suffix+'.png';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
   notify('已保存高清竖版海报 PNG（手机端如未弹出下载，可点「大图 / 长按保存」）');
  },'image/png');
 });
 $('btnPreviewPoster')?.addEventListener('click',()=>{
  const canvas=$('tasteCanvas');
  const active=tasteSub==='dual'?lastDual:lastSingle;
  if(!canvas||!active)return;
  canvas.toBlob(blob=>{
   if(!blob){notify('海报生成失败，请重试');return}
   const url=URL.createObjectURL(blob);
   modal('长按图片保存海报','在 iOS Safari 或微信内置浏览器中，长按下方图片即可保存到系统相册。');
   const img=document.createElement('img');
   img.src=url;img.alt='SongPort 海港品味卡高清海报';img.className='poster-modal-img';
   $('content').append(img);
   dialog.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
  },'image/png');
 });
 if(navigator.share&&navigator.canShare){
  try{
   const probe=new File([new Uint8Array([1])],'probe.png',{type:'image/png'});
   if(navigator.canShare({files:[probe]}))$('btnSharePoster').hidden=false;
  }catch{}
 }
 $('btnSharePoster')?.addEventListener('click',async()=>{
  const canvas=$('tasteCanvas');
  const active=tasteSub==='dual'?lastDual:lastSingle;
  if(!canvas||!active)return;
  const suffix=tasteSub==='dual'?('双港交集卡-'+active.relation.port):('海港品味卡-'+active.harbor.port);
  canvas.toBlob(async blob=>{
   if(!blob)return;
   try{
    const file=new File([blob],'SongPort-'+suffix+'.png',{type:'image/png'});
    await navigator.share({files:[file],title:'SongPort · '+suffix});
   }catch(e){if(e?.name!=='AbortError')notify('当前浏览器不支持直接分享图片，可使用「大图 / 长按保存」')}
  },'image/png');
 });
 $('demoToDualTaste')?.addEventListener('click',()=>{
  if(library.length>=2)window.openDualTaste(0,1);
 });
 $('btnCopyTaste')?.addEventListener('click',async()=>{
  const opts={showTitle,showTopArtists};
  const text=tasteSub==='dual'
   ?(lastDual?SongTaste.dualSummaryText(lastDual,opts):'')
   :(lastSingle?SongTaste.summaryText(lastSingle,opts):'');
  if(!text)return;
  try{await navigator.clipboard.writeText(text);notify('已复制品味卡文字摘要')}
  catch{modal('复制品味卡摘要',text)}
 });
 const initSite=document.documentElement.getAttribute('data-theme');
 if(initSite)window.syncPosterThemeWithSite(initSite);
})();
