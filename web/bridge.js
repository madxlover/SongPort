'use strict';
// Metadata only. A catalog search never proves an account write.
const Bridge=(()=>{
 const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[\s\u200b]+/g,' ').trim();
 const people=r=>norm(r.artist).split(/\s+\/\s+|、/).map(norm).filter(Boolean).sort().join('|');
 const base=s=>norm(s).replace(/\s*\((?:explicit|clean|complete version originally performed by .+|album version|feat\.?\s.+|from ".+?"\/soundtrack version)\)$/i,'').replace(/[([][^()\]]*(?:live|现场|伴奏|翻唱|混音|版|cover|remix|instrumental|acoustic|remaster|edit|demo|speed|slowed)[^()\]]*[)\]]/gi,'').trim();
 const versions=r=>(norm(r.album).match(/\blive\b|\bremix\b|\binstrumental\b|\bremaster(?:ed)?\b|伴奏|演唱会|现场版|重制版|纯音乐/g)||[]).sort().join(',');
 function rate(a,b){
  const title=norm(a.title)===norm(b.title), artist=people(a)===people(b);
  const album=!!norm(a.album)&&norm(a.album)===norm(b.album);
  const gap=a.seconds&&b.seconds?Math.abs(a.seconds-b.seconds):null;
  const exact=title&&artist&&versions(a)===versions(b)&&(gap===null||gap<=3);
  const reason=!artist?'歌手不同':!title?'标题或版本不同':versions(a)!==versions(b)?'专辑版本不同':
    gap!==null&&gap>3?'时长差超过 3 秒':gap===null?'缺少时长':'标题、歌手和时长一致';
  return {exact,album,gap,reason,score:(exact?100:0)+(artist?20:0)+(title?10:0)+(album?8:0)+(gap===null?0:Math.max(0,5-gap))};
 }
 function candidates(source,options){
  const name=base(source.title);
  return options.filter(x=>name&&base(x.title)===name).map(t=>({track:t,...rate(source,t)}))
   .sort((a,b)=>b.score-a.score);
 }
 function pick(source,options){
  const ranked=candidates(source,options);
  const best=ranked[0];
  const reliable=best?.exact&&best.gap!==null&&(!ranked[1]?.exact||(best.album&&!ranked[1].album));
  return {ranked,selected:reliable?best.track:null};
 }
 // Match each target occurrence at most once. Reserve exact matches before suggesting alternatives.
 function audit(rows,received){
  const index=new Map();
  received.forEach((r,i)=>{
   const key=base(r.title);
   if(!index.has(key))index.set(key,[]);
   index.get(key).push({...r,slot:i});
  });
  const used=new Set();
  const matched=rows.map((source,i)=>{
   const options=candidates(source,index.get(base(source.title))||[]);
   const hit=options.find(o=>o.exact&&!used.has(o.track.slot));
   if(hit)used.add(hit.track.slot);
   return {source,no:i+1,hit,options};
  });
  let last=-1;
  for(const row of matched){
   const alternatives=row.options.filter(o=>!used.has(o.track.slot));
   row.alternative=alternatives[0];
   row.status=row.hit?(row.hit.gap===null?'文本相符':'匹配'):row.alternative?'待复核':'未匹配';
   row.moved=!!row.hit&&row.hit.track.slot<last;
   if(row.hit)last=Math.max(last,row.hit.track.slot);
   delete row.options;
  }
  return {matched,extra:received.filter((r,i)=>!used.has(i)),hits:used.size};
 }
 function lines(rows){
  return rows.filter(r=>r.title&&r.artist).map(r=>[r.title,r.artist].map(v=>String(v).replace(/[\r\n\t]+/g,' ').trim()).join(' - '));
 }
 function batches(rows,limit=100,max=3500){
  const chunks=[];
  let block=[];
  for(const line of lines(rows)){
   if(block.length&&(block.length>=limit||block.join('\n').length+1+line.length>max)){
    chunks.push(block.join('\n'));block=[];
   }
   block.push(line);
  }
  if(block.length)chunks.push(block.join('\n'));
  return chunks;
 }
 return {base,rate,candidates,pick,audit,lines,batches};
})();
if(typeof module!=='undefined')module.exports=Bridge;
