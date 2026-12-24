// Local-only reference matching. Never logs song names or account data.
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const bridge=require('./web/bridge');
function tracks(filename){
 const data=JSON.parse(fs.readFileSync(filename,'utf8').replace(/^\uFEFF/,''));
 const rows=Array.isArray(data)?data:data.tracks;
 if(!Array.isArray(rows)||!rows.length||rows.some(t=>!t?.title||!t.artist))
   throw Error('需要非空的 SongPort 曲目 JSON');
 return rows;
}
function prepare(source,candidates){
 const index=new Map(),seen=new Set();
 for(const t of candidates){
  if(t.id&&seen.has(String(t.id)))continue;
  if(t.id)seen.add(String(t.id));
  const k=bridge.base(t.title);
  if(!index.has(k))index.set(k,[]);
  index.get(k).push(t);
 }
 return source.map(s=>({s,...bridge.pick(s,index.get(bridge.base(s.title))||[])}));
}
if(require.main===module){
 const [out,source,...refs]=process.argv.slice(2);
 if(!refs.length)throw Error('node preflight.js 输出目录 来源.json 同一目标平台参考1.json [参考2.json ...]');
 const rows=prepare(tracks(source),refs.flatMap(tracks));
 const ready=rows.filter(x=>x.selected),review=rows.filter(x=>!x.selected);
 const csv=[['原序','来源歌名','来源歌手','秒数','建议','候选标题','候选歌手','候选秒数','候选 ID','依据'],
 ...rows.map(({s,selected,ranked},i)=>{
  const c=ranked[0],t=c?.track;
  const reason=!c?'未找到候选':!selected&&c.exact&&c.gap!==null?'多个近似录音':c.reason;
  return [s.position||i+1,s.title,s.artist,s.seconds,selected?'可优先尝试':'复核或跳过',t?.title,t?.artist,t?.seconds,t?.id,reason];
 })];
 fs.mkdirSync(out,{recursive:true});
 const save=(name,content)=>fs.writeFileSync(path.join(out,name),content,'utf8');
 save('precheck.txt',bridge.lines(ready.map(x=>x.selected)).join('\n'));
 save('review.txt',bridge.lines(review.map(x=>x.s)).join('\n'));
 const quote=v=>'"'+String(v??'').replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"';
 save('candidates.csv','\uFEFF'+csv.map(row=>row.map(quote).join(',')).join('\r\n'));
 console.log({source:rows.length,ready:ready.length,review:review.length});
}
module.exports=prepare;
