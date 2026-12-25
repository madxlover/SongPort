// Shared with the web UI. Keep this module free of browser and wx APIs.
'use strict';
const SongEngine = (() => {
  const norm = text => String(text || '').normalize('NFKC').toLowerCase().trim()
    .replace(/\s+/g,' ').replace(/\s*([()[\]【】])\s*/g,'$1');
  const key = row => {
    const artists = norm(row.artist).split(/\s*、\s*|\s+\/\s+/).sort();
    return JSON.stringify([norm(row.title), artists]);
  };
  const variant = r => (norm(r.album).match(/\blive\b|\bremix\b|\binstrumental\b|\bremaster(?:ed)?\b|伴奏|演唱会|现场版|重制版|纯音乐/g)||[]).sort().join(',');
  function analyze(lists, mode='smart') {
    const groups=[], buckets=new Map(), all=[];
    lists.forEach((source,index)=>{
      source.tracks.forEach((row,i)=>{
        const item={...row, position:row.position||i+1,sourceName:source.name,
          sourcePlatform:source.platform,sourceIndex:index,origin:i+1};
        const k=key(item);
        if(!buckets.has(k)) buckets.set(k,[]);
        const candidates=buckets.get(k);
        const sec=Number(item.seconds)||0, album=norm(item.album), v=variant(item);
        let group=candidates.find(g=>{
          if(mode==='text')return true;
          if(mode==='strict' && (g.album!==album || g.firstSeconds!==sec))return false;
          if(g.variant!==v)return false;
          if(sec && g.max && Math.max(g.max,sec)-Math.min(g.min,sec)>3)return false;
          return true;
        });
        if(!group){
          group={members:[],variant:v,album,firstSeconds:sec,min:Infinity,max:0,index:groups.length};
          groups.push(group);candidates.push(group);
        }
        if(sec){group.min=Math.min(group.min,sec);group.max=Math.max(group.max,sec)}
        group.members.push(item);
        all.push({group,item});
      });
    });
    return {groups,all};
  }
  function merge(groups,prefer='first',keep=new Set(),picks=new Map()){
    const out=[];
    for(const g of groups){
      if(keep.has(g.index)){out.push(...g.members);continue}
      let winner=g.members[0];
      const chosen=picks&&picks.get(g.index);
      if(Number.isInteger(chosen)&&g.members[chosen])winner=g.members[chosen];
      else{
        const score=r=>Number(!!r.album)+Number(!!r.seconds)+Number(!!r.id);
        if(prefer==='rich')for(const r of g.members)if(score(r)>score(winner))winner=r;
      }
      out.push({...winner,origins:g.members.map(r=>({name:r.sourceName,source:r.sourceIndex,position:r.position}))});
    }
    return out;
  }
  function compare(groups,a,b){
    if(a===b)throw Error('请选择两个不同的歌单');
    const result={left:[],both:[],right:[]};
    for(const g of groups){
      const l=g.members.find(r=>r.sourceIndex===a),r=g.members.find(r=>r.sourceIndex===b);
      if(l&&r)result.both.push({...l,otherPosition:r.position,otherName:r.sourceName});
      else if(l)result.left.push(l);
      else if(r)result.right.push(r);
    }
    for(const rows of Object.values(result))rows.sort((a,b)=>a.origin-b.origin);
    return result;
  }
  function textRows(text){
    return text.replace(/^\uFEFF/,'').split(/\r?\n/).flatMap((line,i)=>{
      if(!line.trim())return [];
      const sep=line.includes('\t')?'\t':' - ',at=line.lastIndexOf(sep);
      const title=line.slice(0,at).trim(),artist=line.slice(at+sep.length).trim();
      if(at<1||!title||!artist)throw Error('第 '+(i+1)+' 行需要「歌名 - 歌手」');
      return [{title,artist,position:i+1}];
    });
  }
  // Candidate generation is deliberately local. Absence is scoped to the supplied reference.
  function baseName(title){
    return norm(title).replace(/[(（【\[]([^()【】\[\]]+)[)）】\]]/g,(token,detail)=>
      /live|演唱会|现场|伴奏|翻唱|原唱|重制|重新录制|纯音乐|版|混音|remix|cover|instrumental|acoustic|remaster|version|edit|unplugged|demo|inst\./i.test(detail)?'':token
    ).replace(/\s*[-–—]\s*(live|remix|acoustic|instrumental|cover|伴奏|现场版|翻唱)$/i,'').trim()
  }
  function plan(rows,reference){
    const buckets=new Map();
    for(const t of reference||[]){
      const base=baseName(t.title);
      if(!base)continue;
      if(!buckets.has(base))buckets.set(base,[]);
      buckets.get(base).push(t)
    }
    return rows.map(source=>{
      if(!reference)return {source,status:'unchecked',target:null,options:[]};
      const pool=buckets.get(baseName(source.title))||[];
      const exact=[],similar=[],other=[];
      for(const t of pool){
        const durationOK=!source.seconds||!t.seconds||Math.abs(source.seconds-t.seconds)<=3;
        if(key(t)===key(source)&&durationOK&&variant(t)===variant(source))exact.push(t);
        else if(key({...t,title:'x'})===key({...source,title:'x'}))similar.push(t);
        else other.push(t);
      }
      const options=exact.concat(similar,other);
      const target=exact.length===1?exact[0]:null;
      return {source,options,target,status:target?'matched':options.length?'review':'missing'};
    });
  }
  function transferRows(plan,policy){
    const result=[];
    for(const item of plan){
      if(item.status==='skip')continue;
      if(item.target)result.push({...item.target,sourceName:item.source.sourceName,position:item.source.position,
        originalTitle:item.source.title,originalArtist:item.source.artist,match:item.status});
      else if(item.status==='unchecked'||policy==='original')result.push({...item.source,match:item.status});
      else if(policy==='blank')result.push({title:'',artist:'',position:item.source.position,
        sourceName:item.source.sourceName,originalTitle:item.source.title,originalArtist:item.source.artist,match:item.status});
    }
    return result;
  }

  return {plan,transferRows,baseName,analyze,merge,compare,textRows,norm};
})();
if(typeof module!=='undefined')module.exports=SongEngine;
