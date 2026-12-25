'use strict';
const Taste=(()=>{
 const norm=x=>String(x||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 function analyze(lists){
  const counts=new Map(),seen=new Set(),versions={现场:0,混音:0,不插电:0,纯音乐:0};
  let total=0,seconds=0,timed=0,collabs=0,marked=0;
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
   seen.add(key);
   if(artists.size>1)collabs++;
   for(const [k,name] of artists){
    if(!counts.has(k))counts.set(k,{name,n:0});
    counts.get(k).n++;
   }
   if(Number.isFinite(r.seconds)&&r.seconds>0){timed++;seconds+=r.seconds}
   const tags=norm(r.title+' '+(r.album||''));
   const matches=[/(\blive\b|现场版|演唱会)/,/\bremix\b|混音版/,/\bunplugged\b|\bacoustic\b|不插电/,/\binstrumental\b|纯音乐|伴奏版/];
   let hit=false;
   Object.keys(versions).forEach((k,i)=>{if(matches[i].test(tags)){versions[k]++;hit=true}});
   if(hit)marked++;
  }
  const n=seen.size,artists=[...counts.values()].sort((a,b)=>b.n-a.n);
  const top=artists[0]?.n||0;
  const solo=artists.filter(x=>x.n===1).length;
  const pct=x=>n?Math.round(100*x/n):0;
  const [label,line,why]=
   n<8||!top?['海边序曲','先收下这一小段旋律','有效样本不足 8 首或缺少艺人，暂不判断听歌性格。']:
   top/n>=.4?['港湾收藏家','在熟悉的声音里，听见细微的不同','同一位艺人出现在 '+top+' 首歌里，占 '+pct(top)+'%。你似乎愿意沿着一个声音，慢慢听下去。']:
   versions.现场/n>=.2?['现场追光者','比起完美，更爱那一刻的温度',versions.现场+' 首标有现场或演唱会。歌单里的你，可能也在收藏舞台上的即兴和呼吸。']:
   versions.混音/n>=.2?['节拍重塑者','一首歌，想听出另一种可能',versions.混音+' 首带有混音标记。你似乎喜欢在另一种节奏里重新认识一首歌。']:
   collabs/n>=.4?['和声搭档','喜欢不同的声音，刚好相遇',collabs+' 首由多位艺人共同署名，占 '+pct(collabs)+'%。你可能偏爱声音之间的呼应。']:
   artists.length/n>=.65&&top/n<.2?['远航探索者','下一首，也许就是一片新海域',n+' 首歌涉及 '+artists.length+' 位艺人，其中 '+solo+' 位只出现一次。你的歌单给陌生声音留了很多空间。']:
   ['潮汐漫游者','有时靠岸，有时去听新的浪',n+' 首歌里，出现最多的艺人占 '+pct(top)+'%，还有 '+solo+' 位艺人只出现一次。熟悉和新鲜在这份收藏里交替。'];
  return {n,total,artists,top,solo,versions,marked,timed,seconds,collabs,label,line,why,
   partial:lists.some(l=>l.status==='preview-only'),demo:lists.some(l=>l.platform==='demo'),
   pct:pct(collabs),focus:pct(top),special:pct(marked),
   seed:(n*31+artists.length*17+top*7+marked*19+collabs)%997};
 }
 return {analyze}
})();
if(typeof module!=='undefined')module.exports=Taste;
