function parse(input) {
 const rows=[],errors=[],sequence=[];
 let header=null;
 for(const [i,line] of input.replace(/^\uFEFF/,'').split(/\r?\n/).entries()){
  if(!line.trim())continue;
  const tab=line.includes('\t');
  const fields=(tab?line.split('\t'):line.trim().split(/\s+-\s+/)).map(x=>x.trim());
  if(tab&&!header&&!rows.length&&!errors.length){
   const keys=fields.map(x=>({歌曲标题:'title',歌曲名:'title',歌名:'title',歌曲:'title',歌手:'artist',艺人:'artist',序号:'position','#':'position',专辑:'album',时长:'duration'})[x]);
   if(keys.includes('title')&&keys.includes('artist')){header=keys;continue}
  }
  const numbered=!header&&tab&&fields.length===3&&/^\d+$/.test(fields[0]);
  const keys=header||(numbered?['position','title','artist']:['title','artist']);
  const r={line:i+1};
  keys.forEach((k,j)=>{if(typeof k==='string')r[k]=fields[j]});
  if(keys.length!==fields.length||!r.title||!r.artist||/https?:\/\//i.test(line)||
    (keys.includes('position')&&!/^\d+$/.test(r.position))){errors.push(i+1);continue}
  if(r.position!==undefined&&Number(r.position)!==rows.length+1)sequence.push(i+1);
  rows.push(r);
 }
 return {rows,errors,sequence};
}
const norm=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
function match(row,catalog){
 const candidates=catalog.filter(c=>norm(c.title)===norm(row.title)&&norm(c.artist)===norm(row.artist));
 if(candidates.length!==1)return 'review';
 const c=candidates[0];
 if(row.isrc&&c.isrc&&row.isrc!==c.isrc)return 'review';
 if(row.album&&c.album&&norm(row.album)!==norm(c.album))return 'review';
 if(Math.abs(row.seconds-c.seconds)>3)return 'review';
 return row.isrc&&row.isrc===c.isrc?'strong':'candidate';
}
// Only for a newly created, single-writer playlist. Never replay uncertain writes.
async function appendChecked(api,ids,size=50){
 if(!Number.isInteger(size)||size<1)throw Error('batch size');
 const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
 if(!same(await api.read(),[]))return 'pause';
 for(let i=0;i<ids.length;i+=size){
  const batch=ids.slice(i,i+size);
  try{await api.append(batch)}catch{/* the server may already have committed */}
  if(!same(await api.read(),ids.slice(0,i+batch.length)))return 'pause';
 }
 return 'verified';
}
if(typeof module!=='undefined')module.exports={parse,match,appendChecked};
