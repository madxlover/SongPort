'use strict';
// Independent of the iTunes preview: only IDs resolved from the authorized storefront can be written.
const AppleDirect=(()=>{
 function rank(source,items){
  // Artist credits may move into the title as "feat.". Preserve actual version labels.
  const norm=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
  const split=v=>norm(v).split(/\s+\/\s+|、|,\s+|\s+&\s+/).filter(Boolean);
  function parts(r){
   const credits=split(r.artist);
   const title=norm(r.title).replace(/\s*\((?:feat\.?|ft\.?|featuring)\s+([^()]+)\)\s*$/i,(_,name)=>{
    credits.push(...split(name));return '';
   });
   return {title,artists:[...new Set(credits)].sort().join('|')};
  }
  const a=parts(source);
  const ranked=items.map(track=>{
   const b=parts(track);
   const delta=source.seconds&&track.seconds?Math.abs(source.seconds-track.seconds):null;
   const title=a.title===b.title,artist=a.artists===b.artists;
   const original=norm(source.album),album=original&&original===norm(track.album);
   const variant=s=>(norm(s).match(/\blive\b|\bremix\b|\bremaster(?:ed)?\b|\binstrumental\b|伴奏|现场|重制|翻唱/g)||[]).sort().join('|');
   const sameVersion=variant(source.album)===variant(track.album);
   const exact=!!(artist&&title&&sameVersion&&delta!==null&&delta<=3);
   const reason=!artist?'艺人不同':!title?'标题或版本不同':!sameVersion?'专辑版本有差异':
     delta===null?'缺少时长':delta>3?'时长差 '+Math.round(delta)+' 秒':album?'歌名、艺人、时长和专辑相符':'歌名、艺人和时长相符';
   return {track,exact,album,reason,score:100*Number(exact)+30*Number(artist)+20*Number(title)+(album?8:0)+(delta===null?0:Math.max(0,4-delta))};
  }).sort((x,y)=>y.score-x.score);
  const best=ranked[0],ambiguous=best?.exact&&ranked[1]?.exact&&(!best.album||ranked[1].album);
  return {ranked,selected:best?.exact&&!ambiguous?best.track:null,
    status:!best?'无候选':ambiguous?'多个符合版本':best.exact?'优先候选':'需复核'};
 }
 function song(r){
  const a=r.attributes;
  return {id:r.id,title:a.name,artist:a.artistName,album:a.albumName,seconds:a.durationInMillis/1000};
 }
 async function match(api,rows,choose,progress){
  const me=await api('/v1/me/storefront');
  const store=me.data[0].id;
  if(!/^[a-z]{2}$/.test(store))throw Error('无法确认账号地区');
  const tracks=[];
  for(const r of rows){
   const q=new URLSearchParams({term:r.title+' '+r.artist,types:'songs',limit:'10'});
   const result=await api('/v1/catalog/'+store+'/search?'+q);
   const options=(result.results?.songs?.data||[]).map(song);
   const selected=choose(r,options).selected;
   tracks.push({source:r,selected});progress(tracks.length,rows.length)
  }
  return {store,tracks}
 }
 async function create(api,name,matches){
  const ids=matches.filter(m=>m.selected).map(m=>m.selected.id);
  if(!name.trim()||!ids.length||ids.length>5||ids.some(id=>!/^\d+$/.test(id)))throw Error('请核对测试歌单');
  const body={attributes:{name:name.trim()},relationships:{tracks:{data:ids.map(id=>({id,type:'songs'}))}}};
  const result=await api('/v1/me/library/playlists',body);
  const id=result.data?.[0]?.id;
  if(!id)throw Error('未取得新歌单编号，请先检查资料库');
  return {id,ids}
 }
 async function verify(api,created){
  const result=await api('/v1/me/library/playlists/'+encodeURIComponent(created.id)+'/tracks?include=catalog');
  const rows=result.data||[];
  return !result.next&&rows.length===created.ids.length&&rows.every((r,i)=>
   (r.relationships?.catalog?.data?.[0]?.id||r.attributes?.playParams?.catalogId)===created.ids[i]);
 }
 return {rank,match,create,verify};
})();
if(typeof module!=='undefined')module.exports=AppleDirect;

if(typeof document!=='undefined')(()=>{
 const body=$('apBody');
 let run=0,kit,token='',session='',pending=false;
 async function api(path,data){
  const response=await fetch('https://api.music.apple.com'+path,{
   method:data?'POST':'GET',redirect:'error',cache:'no-store',
   headers:{Authorization:'Bearer '+token,'Music-User-Token':session,...(data?{'Content-Type':'application/json'}:{})},
   body:data?JSON.stringify(data):undefined
  });
  if(!response.ok)throw Error('Apple Music 请求未完成（'+response.status+'）');
  return response.json()
 }
 async function prepare(){
  const auth=await (await post('/apple/token',{})).json();
  token=auth.token;
  if(!window.MusicKit)await new Promise((resolve,reject)=>{
   const s=document.createElement('script');
   s.src='https://js-cdn.music.apple.com/musickit/v3/musickit.js';
   s.crossOrigin='anonymous';s.onerror=reject;
   document.addEventListener('musickitloaded',resolve,{once:true});
   document.head.append(s)
  });
  await window.MusicKit.configure({developerToken:token,app:{name:'SongPort',build:'0.8'}});
  kit=window.MusicKit.getInstance()
 }
 window.appleReset=()=>{
  run++;
  if(body){body.replaceChildren();body.hidden=true}
 };
 window.openApplePreview=()=>{
  const seq=++run,rows=flow?.rows||[];
  body.replaceChildren();body.hidden=false;
  body.append(el('p','查询 iTunes 商店的公开歌曲信息，无需登录。结果仅作参考，不代表 Apple Music 可播放或写入。'));
  if(!rows.length)return;
  const region=el('select'),pick=el('select'),result=el('div');
  region.setAttribute('aria-label','iTunes 商店');pick.setAttribute('aria-label','预检歌曲');
  for(const [k,v] of Object.entries({us:'美国商店 (US)',cn:'中国大陆 (CN)',hk:'中国香港 (HK)',jp:'日本 (JP)',gb:'英国 (GB)'}))region.add(new Option(v,k));
  rows.forEach((r,i)=>pick.add(new Option((i+1)+' · '+r.title+' — '+r.artist,i)));
  region.onchange=pick.onchange=()=>result.replaceChildren();
  const search=btn('查询这一首',async()=>{
   const r=rows[pick.selectedIndex];
   search.disabled=pick.disabled=region.disabled=true;
   result.textContent='正在查询…';
   try{
    const {items}=await (await post('/apple/preview',{country:region.value,term:r.title+' '+r.artist.split(' / ')[0]})).json();
    if(run!==seq)return;
    const check=AppleDirect.rank(r,items);
    result.textContent=items.length?check.status+' · 最多显示 3 条':'此商店未返回候选。可切换地区，不代表 Apple Music 无此歌。';
    for(const {track:item,reason} of check.ranked.slice(0,3)){
     const card=el('div',item.title+' · '+duration(item.seconds),'hit');
     card.append(el('small',item.artist+' / '+(item.album||'未知专辑')),el('small',reason));result.append(card)
    }
   }catch(e){result.textContent=e.message}
   finally{search.disabled=pick.disabled=region.disabled=false}
  });
  search.className='btn primary';
  body.append(region,pick,search,el('small','仅在点击时发送所选歌名和首位艺人至本站及 Apple。'),result)
 };
 window.openAppleDirect=async()=>{
  const seq=++run;
  body.replaceChildren();body.hidden=false;
  body.textContent='正在检查直连配置…';
  let ready=false;
  try{const res=await fetch('/apple/status');if(!res.ok)throw Error();ready=(await res.json()).configured}
  catch{if(seq===run)body.textContent='配置检查失败，请稍后重试。';return}
  if(seq!==run)return;
  body.replaceChildren();
  if(!ready){
   const actions=el('div','','inline-actions');
   const b1=btn('先做 iTunes 免费预检',()=>window.setHandoffChannel('apPreview'));b1.className='btn btn-soft btn-sm';
   const b2=btn('改用 Soundiiz 迁移',()=>window.setHandoffChannel('online'));b2.className='btn primary btn-sm';
   const b3=btn('使用本地文本复制',()=>window.setHandoffChannel('text'));b3.className='btn btn-secondary btn-sm';
   actions.append(b1,b2,b3);
   body.append(el('p','本站尚未配置 Apple MusicKit 开发者凭据，暂时无法直接新建 Apple Music 歌单。可改用下方可用通道：'),actions);
   return
  }
  const rows=(flow?.rows||[]).slice(0,5);
  if(!rows.length||pending){body.textContent='当前无可用曲目或已有操作在进行。';return}
  const note=el('p','实验模式 · 仅测试前 '+rows.length+' 首。授权后按账号地区查询，未确认前不会写入。');
  const check=btn('授权并检查',async()=>{
   check.disabled=true;
   try{
    session=await kit.authorize();
    if(!session||run!==seq)return;
    const result=await AppleDirect.match(api,rows,AppleDirect.rank,(i,n)=>{note.textContent='已检查 '+i+' / '+n});
    if(seq!==run)return;
    const count=result.tracks.filter(r=>r.selected).length;
    note.textContent=result.store.toUpperCase()+' 区 · 匹配 '+count+' 首，其余跳过。';
    check.remove();
    for(const r of result.tracks)body.append(el('small',r.source.title+' → '+(r.selected?r.selected.title+' / '+r.selected.artist:'跳过')));
    if(!count)return;
    const name=el('input');name.type='text';name.value='SongPort 测试 '+new Date().toLocaleDateString();
    const write=btn('确认新建歌单并写入 '+count+' 首',async()=>{
     if(!name.value.trim()||pending)return;
     pending=true;write.disabled=name.disabled=true;note.textContent='正在提交，请勿重复操作。';
     try{
      const receipt=await AppleDirect.create(api,name.value,result.tracks);
      const verify=btn('重新核对（不会重写）',async()=>{
       verify.disabled=true;
       try{note.textContent=await AppleDirect.verify(api,receipt)?'已逐首核对新歌单。':'已建单，尚未核对一致。请等资料库同步后再核对。'}
       catch{note.textContent='已建单，暂时无法核对，请勿重复提交。'}
       finally{verify.disabled=false}
      });
      verify.className='btn btn-secondary btn-sm';
      if(seq!==run)return;
      body.append(verify);verify.click()
     }catch{note.textContent='写入结果不确定，请先查看资料库，勿重复建单。'}
     finally{pending=false}
    });
    write.className='btn primary';body.append(name,write)
   }catch{if(seq===run)note.textContent='未完成授权或搜索。请核实订阅、授权状态和本站配置。';check.disabled=false}
  });
  check.disabled=true;check.className='btn primary';
  const signOut=btn('退出 Apple Music',async()=>{
   if(pending)return;
   try{if(kit)await kit.unauthorize()}finally{session='';token='';window.setHandoffChannel('online')}
  });
  signOut.className='btn btn-secondary btn-sm';
  body.append(note,check,signOut);
  try{await prepare();if(run===seq)check.disabled=false}
  catch{if(seq===run)note.textContent='MusicKit 初始化失败，请检查开发者密钥和站点来源。'}
 };
})();
