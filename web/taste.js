'use strict';
const Taste=(()=>{
 const norm=x=>String(x||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 const langLabels={zh:'华语',en:'欧美',ja:'日语',ko:'韩语',other:'其他'};
 const badAlbum=new Set(['','unknown','未知','未知专辑','single','—','-']);
 const classifyLang=(title,artist)=>{
  const probe=String(title||'')||String(artist||'');
  if(/[\u3040-\u30ff]/.test(probe))return 'ja';
  if(/[\uac00-\ud7af\u1100-\u11ff]/.test(probe))return 'ko';
  if(/[\u4e00-\u9fff]/.test(probe))return 'zh';
  if(/[a-z]/i.test(probe))return 'en';
  const fallback=String(artist||'');
  if(/[\u3040-\u30ff]/.test(fallback))return 'ja';
  if(/[\uac00-\ud7af\u1100-\u11ff]/.test(fallback))return 'ko';
  if(/[\u4e00-\u9fff]/.test(fallback))return 'zh';
  if(/[a-z]/i.test(fallback))return 'en';
  return 'other';
 };
 const fmtSec=s=>{
  const v=Math.round(s);
  return Math.floor(v/60)+':'+String(v%60).padStart(2,'0');
 };
 function analyze(lists,entries){
  const counts=new Map(),albums=new Map(),seen=new Set(),versions={现场:0,混音:0,不插电:0,纯音乐:0};
  const langCounts={zh:0,en:0,ja:0,ko:0,other:0};
  let total=0,seconds=0,timed=0,collabs=0,marked=0,longest=null,shortest=null;
  const tracks=[];
  for(const list of lists)for(const r of list.tracks){
   total++;
   const artists=new Map();
   const raw=Array.isArray(r.artists)&&r.artists.length?r.artists:String(r.artist||'').split(/\s+\/\s+|、/);
   for(const value of raw){
    const k=norm(value);
    if(k&&!['unknown','未知','未知歌手','—','未知艺人'].includes(k))artists.set(k,value.trim());
   }
   const key=JSON.stringify([norm(r.title),[...artists.keys()].sort()]);
   if(!norm(r.title)||seen.has(key))continue;
   seen.add(key);if(entries&&artists.size)entries.set(key,r);
   tracks.push({key,title:String(r.title||''),artist:[...artists.values()].join(' / ')||String(r.artist||''),artistKeys:[...artists.keys()],seconds:r.seconds,album:r.album||''});
   if(artists.size>1)collabs++;
   for(const [k,name] of artists){
    if(!counts.has(k))counts.set(k,{name,n:0});
    counts.get(k).n++;
   }
   langCounts[classifyLang(r.title,[...artists.values()].join(' '))]++;
   const albRaw=String(r.album||'').trim(),albKey=norm(albRaw);
   if(albKey&&!badAlbum.has(albKey)){
    if(!albums.has(albKey))albums.set(albKey,{name:albRaw,n:0});
    albums.get(albKey).n++;
   }
   if(Number.isFinite(r.seconds)&&r.seconds>0){
    timed++;seconds+=r.seconds;
    const snap={title:String(r.title||''),artist:[...artists.values()].join(' / ')||String(r.artist||''),seconds:Math.round(r.seconds)};
    if(!longest||snap.seconds>longest.seconds)longest=snap;
    if(!shortest||snap.seconds<shortest.seconds)shortest=snap;
   }
   const tags=norm(r.title+' '+(r.album||''));
   const matches=[/(\blive\b|现场版|演唱会)/,/\bremix\b|混音版/,/\bunplugged\b|\bacoustic\b|不插电/,/\binstrumental\b|纯音乐|伴奏版/];
   let hit=false;
   Object.keys(versions).forEach((k,i)=>{if(matches[i].test(tags)){versions[k]++;hit=true}});
   if(hit)marked++;
  }
  const n=seen.size,artists=[...counts.values()].sort((a,b)=>b.n-a.n);
  const albumList=[...albums.values()].sort((a,b)=>b.n-a.n);
  const topAlbum=albumList[0]||null;
  const top=artists[0]?.n||0;
  const solo=artists.filter(x=>x.n===1).length;
  const pct=x=>n?Math.round(100*x/n):0;
  const top3Pct=n?Math.min(100,pct(artists.slice(0,3).reduce((s,x)=>s+x.n,0))):0;
  const shares=Object.keys(langLabels)
   .map(key=>({key,label:langLabels[key],count:langCounts[key],pct:pct(langCounts[key])}))
   .filter(x=>x.count>0)
   .sort((a,b)=>b.count-a.count);
  const activeLangs=shares.filter(x=>x.key!=='other'&&x.count>0).length;
  const maxLang=shares[0]||null;
  const avgSeconds=timed?Math.round(seconds/timed):0;
  const paceLabel=timed<5?null:avgSeconds<185?'短小精悍':avgSeconds<=270?'黄金律动':'慢热长歌';
  const focusVal=pct(top),collabVal=pct(collabs),specialVal=pct(marked);
  const axes=[
   {key:'explore',label:'探索度',value:n?Math.min(100,Math.round((artists.length/n)*90+(solo/n)*20)):0},
   {key:'devotion',label:'专一度',value:n?Math.min(100,Math.round(focusVal*1.4+(topAlbum?Math.min(25,topAlbum.n*4):0))):0},
   {key:'collab',label:'合作度',value:Math.min(100,Math.round(collabVal*1.6))},
   {key:'special',label:'特别版',value:Math.min(100,Math.round(specialVal*2.5))},
   {key:'variety',label:'多元度',value:n<8||!maxLang?0:Math.min(100,Math.round((1-maxLang.count/n)*150+(activeLangs>=3?18:0)))}
  ];
  const stampTags=[];
  if(n<8||!top){
   stampTags.push('歌单初章');
  }else{
   const push=t=>{if(t&&!stampTags.includes(t)&&stampTags.length<3)stampTags.push(t)};
   if(langCounts.zh/n>=.65)push('华语浪漫派');
   else if(langCounts.en/n>=.65)push('欧美漫游者');
   else if(langCounts.ja/n>=.3)push('日系旋律控');
   else if(langCounts.ko/n>=.3)push('韩流节奏党');
   else if(activeLangs>=2&&maxLang&&maxLang.pct<55)push('跨语种玩家');
   if(topAlbum&&topAlbum.n>=4&&topAlbum.n/n>=.15)push('整专收藏家');
   else if(versions.纯音乐/n>=.15)push('纯音治愈系');
   else if(timed>=5&&avgSeconds>=270)push('慢热长歌派');
   else if(timed>=5&&avgSeconds<=185)push('轻快短歌控');
   else if(solo/n>=.55)push('单曲猎手');
   if(focusVal>=30)push('本命锁死');
   else if(focusVal<=10&&n>=15)push('雨露均沾');
   else if(versions.现场>=3)push('现场氛围控');
   else if(versions.混音>=3)push('电音混音控');
   if(!stampTags.length)push('宝藏歌单');
  }
  const insightParts=[];
  if(maxLang&&n>=4)insightParts.push(maxLang.label+'占比 '+maxLang.pct+'%');
  if(timed>=3)insightParts.push('均长 '+fmtSec(avgSeconds)+(paceLabel?'（'+paceLabel+'）':''));
  if(topAlbum&&topAlbum.n>=2)insightParts.push('最多来自同一专辑 '+topAlbum.n+' 首');
  const insight=insightParts.length?insightParts.join(' · '):'补充更多曲目与专辑信息后可解锁完整洞察';
  const [label,line,why]=
   n<8||!top?['海边序曲','先收下这一小段旋律','有效样本不足 8 首或缺少艺人，暂不判断听歌性格。']:
   top/n>=.4?['港湾收藏家','在熟悉的声音里，听见细微的不同','同一位艺人出现在 '+top+' 首歌里，占 '+focusVal+'%。你似乎愿意沿着一个声音，慢慢听下去。']:
   versions.现场/n>=.2?['现场追光者','比起完美，更爱那一刻的温度',versions.现场+' 首标有现场或演唱会。歌单里的你，可能也在收藏舞台上的即兴和呼吸。']:
   versions.混音/n>=.2?['节拍重塑者','一首歌，想听出另一种可能',versions.混音+' 首带有混音标记。你似乎喜欢在另一种节奏里重新认识一首歌。']:
   collabs/n>=.4?['和声搭档','喜欢不同的声音，刚好相遇',collabs+' 首由多位艺人共同署名，占 '+collabVal+'%。你可能偏爱声音之间的呼应。']:
   artists.length/n>=.65&&top/n<.2?['远航探索者','下一首，也许就是一片新海域',n+' 首歌涉及 '+artists.length+' 位艺人，其中 '+solo+' 位只出现一次。你的歌单给陌生声音留了很多空间。']:
   ['潮汐漫游者','有时靠岸，有时去听新的浪',n+' 首歌里，出现最多的艺人占 '+focusVal+'%，还有 '+solo+' 位艺人只出现一次。熟悉和新鲜在这份收藏里交替。'];
  return {n,total,artists,top,solo,versions,marked,timed,seconds,collabs,label,line,why,
   partial:lists.some(l=>l.status==='preview-only'),demo:lists.some(l=>l.platform==='demo'),
   pct:collabVal,focus:focusVal,special:specialVal,top3Pct,
   lang:{counts:langCounts,shares},albumCount:albums.size,topAlbum,
   avgSeconds,paceLabel,longest,shortest,axes,tags:stampTags,insight,
   seed:(n*31+artists.length*17+top*7+marked*19+collabs)%997};
 }
 function pickBridge(sourceList,otherKeys,otherArtistKeys,prefArtists){
  const seen=new Set(),candidates=[];
  const rank=new Map(prefArtists.map((x,i)=>[norm(x.name),x.n]));
  for(const r of sourceList.tracks){
   const raw=Array.isArray(r.artists)&&r.artists.length?r.artists:String(r.artist||'').split(/\s+\/\s+|、/);
   const keys=raw.map(norm).filter(k=>k&&!['unknown','未知','未知歌手','—','未知艺人'].includes(k));
   const title=norm(r.title);
   if(!title||!keys.length)continue;
   const tKey=JSON.stringify([title,[...new Set(keys)].sort()]);
   if(seen.has(tKey)||otherKeys.has(tKey))continue;
   seen.add(tKey);
   const freshArtist=keys.every(k=>!otherArtistKeys.has(k));
   const topScore=Math.max(0,...keys.map(k=>rank.get(k)||0));
   candidates.push({title:String(r.title),artist:raw.map(s=>String(s).trim()).filter(Boolean).join(' / '),freshArtist,topScore});
  }
  candidates.sort((x,y)=>(Number(y.freshArtist)-Number(x.freshArtist))||(y.topScore-x.topScore));
  return candidates.slice(0,3).map(({title,artist})=>({title,artist}));
 }
 function duet(left,right){
  const one=new Map(),two=new Map();
  const a=analyze([left],one),b=analyze([right],two);
  const songs=[...one].filter(([key])=>two.has(key)).map(([,r])=>r);
  const bMap=new Map(b.artists.map(x=>[norm(x.name),x]));
  const aArtistsSet=new Set(a.artists.map(x=>norm(x.name)));
  const bArtistsSet=new Set(bMap.keys());
  const artists=a.artists
   .filter(x=>bMap.has(norm(x.name)))
   .map(x=>{const other=bMap.get(norm(x.name));return {name:x.name,n:x.n+other.n,aCount:x.n,bCount:other.n}})
   .sort((x,y)=>y.n-x.n);
  const dice=(n,x,y)=>x+y?2*n/(x+y):0;
  const music=dice(songs.length,a.n,b.n),people=dice(artists.length,a.artists.length,b.artists.length);
  const score=one.size>=8&&two.size>=8?Math.round(100*(.6*music+.4*people)):null;
  const label=score===null?'初遇序曲':score>=80?'同频旅人':score>=50?'默契搭档':score>=20?'交错航线':'平行探索者';
  const line=score===null?'两份歌单，一次小小的相遇':score>=80?'隔着耳机，也能唱到同一句':score>=50?'下一首，刚好你也会唱':score>=20?'不同的航线，也有共同的停靠点':'交换耳机，去听彼此的世界';
  const aDom=a.lang.shares[0],bDom=b.lang.shares[0];
  const sharedLang=aDom&&bDom?(aDom.key===bDom.key?'都在听'+aDom.label:aDom.label+' × '+bDom.label):'多元风格相遇';
  const duetTags=[];
  const push=t=>{if(t&&!duetTags.includes(t)&&duetTags.length<3)duetTags.push(t)};
  if(a.artists[0]&&b.artists[0]&&norm(a.artists[0].name)===norm(b.artists[0].name))push('同款本命');
  if(score!==null&&score>=75)push('灵魂共振');
  if(aDom&&bDom&&aDom.key!==bDom.key)push('跨语种碰撞');
  if(songs.length>0)push('共同单曲 ×'+songs.length);
  if(score!==null&&score<30)push('双向种草');
  if(!duetTags.length)push(score===null?'初遇序曲':'歌单相遇');
  const bridgeA=pickBridge(left,new Set(two.keys()),bArtistsSet,a.artists);
  const bridgeB=pickBridge(right,new Set(one.keys()),aArtistsSet,b.artists);
  return {duet:true,a,b,songs,artists,score,label,line,music:Math.round(music*100),people:Math.round(people*100),
   tags:duetTags,sharedLang,bridgeA,bridgeB,
   partial:a.partial||b.partial,demo:a.demo||b.demo,seed:(a.seed+b.seed+13*songs.length)%997,
   why:score===null?'每份歌单至少需要 8 首有艺人信息的不同歌曲，当前仅展示交集。':'两份歌单有 '+songs.length+' 首共同曲目、'+artists.length+' 位共同艺人。这个分数只描述歌单重合度。'};
 }
 return {analyze,duet}
})();
if(typeof module!=='undefined')module.exports=Taste;
