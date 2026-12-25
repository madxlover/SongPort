'use strict';
(()=>{
 const page=$('taste'),select=$('tasteList');
 let d,blob,drawId=0,objectURL,lastTracked='',nickTimer;
 const PREF_KEY='songport-poster-pref';
 const isWeChat=/MicroMessenger/i.test(navigator.userAgent||'');
 function savePref(){
  try{localStorage.setItem(PREF_KEY,JSON.stringify({style:$('posterStyle').value,palette:$('palette').value,ratio:$('ratio').value}))}catch{}
 }
 function syncStudioUI(){
  const st=$('posterStyle').value,pal=$('palette').value,rat=$('ratio').value;
  document.querySelectorAll('.stylePills button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.style===st)));
  document.querySelectorAll('.swatches button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.palette===pal)));
  document.querySelectorAll('.ratioPills button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ratio===rat)));
 }
 try{
  const pref=JSON.parse(localStorage.getItem(PREF_KEY)||'null');
  if(pref){
   if(['voyage','vinyl','receipt'].includes(pref.style))$('posterStyle').value=pref.style;
   if(['0','1','2','3'].includes(String(pref.palette)))$('palette').value=String(pref.palette);
   if(['portrait','square'].includes(pref.ratio))$('ratio').value=pref.ratio;
  }
 }catch{}
 syncStudioUI();
 const PUBLIC_PLATFORMS=new Set(['netease','qq','migu','bodian','kuwo','kugou','qishui']);
 function trackOnce(kind,key){
  const token=kind+':'+key;
  if(token===lastTracked)return;
  lastTracked=token;
  window.track&&window.track(kind);
 }
 function activePublicList(){
  if(!library.length)return null;
  const item=dual?library[+first.value]:(select.value==='all'?library[0]:library[Number(select.value)]);
  if(!item||!PUBLIC_PLATFORMS.has(item.platform)||!/^[1-9][0-9]{0,19}$/.test(String(item.id||'')))return null;
  return item;
 }
 const fmtSec=s=>{const v=Math.round(s);return Math.floor(v/60)+':'+String(v%60).padStart(2,'0')};
 const demo=[{platform:'demo',name:'海风电台 · 示例',tracks:Array.from({length:32},(_,i)=>({
  title:i%4===0?'Midnight Wave '+i:'潮声 '+i+(i%6===0?' (Live)':''),
  artist:'岛屿 '+(i%21)+(i%4===0?' / 海风乐队':''),
  album:i%5===0?'海岸来信':'岛屿日记 '+(i%6),
  seconds:160+i*4
 }))}];
 const pairDemo=[demo[0],{platform:'demo',name:'月光航线 · 示例',tracks:[
  ...demo[0].tracks.slice(4,20),...Array.from({length:14},(_,i)=>({title:'星河 '+i,artist:'灯塔 '+i,album:'夜航集',seconds:215+i*3}))]}];
 let dual=false;
 const first=$('duetA'),second=$('duetB');
 function renderTags(box,list){
  box.replaceChildren();
  for(const t of (list||[]))box.append(el('span',t));
 }
 function result(){
  const duo=library.length?library:pairDemo;
  $('tastePair').hidden=$('duetStats').hidden=!dual;
  $('soloStats').hidden=select.hidden=dual;
  $('singleMode').setAttribute('aria-pressed',String(!dual));
  $('doubleMode').setAttribute('aria-pressed',String(dual));
  $('tasteCaption').textContent=dual?'SONGPORT　/　双人歌单':'SONGPORT　/　我的听歌性格';
  $('optText').textContent=dual?'在海报展示一位共同艺人':'在海报展示最常出现的艺人';
  $('artistOpt').disabled=false;
  if(dual){
   d=Taste.duet(duo[+first.value],duo[+second.value]);
   $('tasteTitle').textContent=d.label;$('tasteWhy').textContent=d.why;
   $('tasteStatus').textContent=(d.demo?'示例 · ':d.partial?'仅已获取部分 · ':'')+'去重后 '+d.a.n+' 首 × '+d.b.n+' 首';
   $('artistOpt').checked=false;$('artistOpt').disabled=!d.artists.length;
   renderTags($('duetTags'),d.tags);
   const box=$('duetFacts');box.replaceChildren();
   box.append(el('p',(d.score===null?'样本较少，暂不打分':'曲目重合 '+d.music+'% · 艺人重合 '+d.people+'%')+(d.sharedLang?' · '+d.sharedLang:'')),
    el('strong','共同艺人'),el('p',d.artists.slice(0,8).map(x=>x.name).join('、')||'暂无共同艺人'),
    el('strong','共同歌曲'));
   if(!d.songs.length)box.append(el('p','暂时没有同名同艺人的共同歌曲。'));
   for(const r of d.songs.slice(0,8))box.append(el('p',r.title+' · '+r.artist));
   if(d.songs.length>8)box.append(el('small','仅列前 8 首，可通过「歌单对比」查看全部。'));
   if(d.bridgeA.length||d.bridgeB.length){
    const bridge=el('div','','duetBridge');
    bridge.append(el('strong','互相安利（仅页面可见，不上墙）'));
    if(d.bridgeA.length)bridge.append(el('small','给对方推荐：'+d.bridgeA.map(r=>r.title+' - '+r.artist).join('；')));
    if(d.bridgeB.length)bridge.append(el('small','对方可安利：'+d.bridgeB.map(r=>r.title+' - '+r.artist).join('；')));
    box.append(bridge);
   }
   trackOnce('poster_duet',d.a.seed+':'+d.b.seed+':'+d.songs.length);
   draw();return
  }
  const lists=library.length?library:demo;
  d=Taste.analyze(select.value==='all'?lists:[lists[Number(select.value)]]);
  $('tasteTitle').textContent=d.label;
  $('tasteWhy').textContent=d.why;
  $('tasteStatus').textContent=(d.demo?'示例数据 · ':d.partial?'仅统计已获取部分 · ':'')+d.total+' 行，按歌名与艺人去重后 '+d.n+' 首';
  renderTags($('tasteTags'),d.tags);
  $('tasteBars').replaceChildren();
  const axisNotes={
   explore:'涉及 '+d.artists.length+' 位艺人，'+d.solo+' 位仅出现一次',
   devotion:'首位艺人占 '+d.focus+'%，前 3 位合计 '+d.top3Pct+'%',
   collab:d.collabs+' 首有多位艺人共同署名（'+d.pct+'%）',
   special:'现场 '+d.versions.现场+' · 混音 '+d.versions.混音+' · 不插电 '+d.versions.不插电+' · 纯音乐 '+d.versions.纯音乐,
   variety:d.lang.shares.map(s=>s.label+' '+s.pct+'%').join(' / ')||'暂无分布'
  };
  for(const ax of d.axes){
   const row=el('div'),bar=el('progress');bar.max=100;bar.value=ax.value;
   row.append(el('strong',ax.label+'　'+ax.value),bar,el('small',axisNotes[ax.key]||''));$('tasteBars').append(row)
  }
  const langBox=$('tasteLang');langBox.replaceChildren();
  if(d.lang.shares.length){
   langBox.append(el('h3','语种风味'));
   const strip=el('div','','langBar');
   const colors=['#087f6c','#ea9683','#484474','#f3c677','#9bb5ae'];
   d.lang.shares.forEach((s,i)=>{
    const seg=el('span');seg.style.width=Math.max(2,s.pct)+'%';seg.style.background=colors[i%colors.length];
    strip.append(seg);
   });
   langBox.append(strip,el('small',d.lang.shares.map(s=>s.label+' '+s.count+' 首（'+s.pct+'%）').join(' · ')));
  }
  $('tasteArtists').textContent=d.artists.slice(0,5).map(a=>a.name+' × '+a.n).join('　')||'缺少艺人数据';
  const hi=$('tasteHighlights');hi.replaceChildren();
  const facts=[];
  if(d.topAlbum&&d.topAlbum.n>=2)facts.push('高频专辑：'+d.topAlbum.name+'（'+d.topAlbum.n+' 首）');
  if(d.timed>=3)facts.push('平均时长：'+fmtSec(d.avgSeconds)+(d.paceLabel?' · '+d.paceLabel:''));
  if(d.longest&&d.shortest&&d.longest.title!==d.shortest.title)facts.push('最长 '+d.longest.title+'（'+fmtSec(d.longest.seconds)+'） / 最短 '+d.shortest.title+'（'+fmtSec(d.shortest.seconds)+'）');
  for(const f of facts)hi.append(el('small',f));
  $('tasteDuration').textContent=d.timed?'已知总时长 '+Math.floor(d.seconds/3600)+' 小时 '+Math.floor(d.seconds%3600/60)+' 分钟（'+d.timed+' 首）':'没有时长数据';
  trackOnce('poster_solo',d.n+':'+d.seed);
  $('artistOpt').checked=false;draw()
 }
 function draw(){
  if(!d)return;
  const id=++drawId;
  $('savePoster').disabled=$('sharePoster').disabled=true;
  const canvas=makePoster(d,Number($('palette').value),$('ratio').value==='square',$('artistOpt').checked,$('posterStyle').value,$('posterNick').value);
  canvas.toBlob(data=>{
   if(id!==drawId)return;
   if(!data){notify('生成失败，请重试');return}
   blob=data;
   if(objectURL)URL.revokeObjectURL(objectURL);
   objectURL=URL.createObjectURL(blob);
   $('posterImage').src=objectURL;
   $('posterImage').alt=d.label+' · '+d.line;
   $('savePoster').disabled=$('sharePoster').disabled=false
  },'image/png')
 }
 function open(pair=false){
  dual=pair===true;
  const choices=library.length?library:pairDemo;
  if(dual&&choices.length<2){
   close();$('quickTarget').value='duet';document.body.classList.add('adding');
   $('message').textContent='再添加一份歌单，看看你们的交集。';$('link').focus();return
  }
  for(const s of [first,second])s.replaceChildren(...choices.map((r,i)=>new Option(r.name,i)));
  first.selectedIndex=0;second.selectedIndex=1;
  $('doubleMode').textContent=choices.length===1?'＋ 添加好友歌单':'双人契合度';
  const lists=library.length?library:demo;
  select.replaceChildren(...lists.map((x,i)=>new Option(x.name,i)));
  if(lists.length>1)select.add(new Option('合并全部歌单','all'));
  select.value=chosen>=0&&chosen<lists.length?String(chosen):lists.length>1?'all':'0';
  $('ownList').hidden=!!library.length;
  page.hidden=false;document.body.classList.add('tasting');result();window.scrollTo(0,0)
 }
 function close(){
  page.hidden=true;document.body.classList.remove('tasting');window.scrollTo(0,0)
 }
 $('tasteStart').onclick=$('tasteWork').onclick=open;
 $('tasteBack').onclick=close;
 $('ownList').onclick=()=>{close();$('quickTarget').value=dual?'duet':'taste';$('link').focus()};
 $('singleMode').onclick=()=>{dual=false;result()};
 $('doubleMode').onclick=()=>{if(second.options.length<2){open(true);return}dual=true;result()};
 for(const field of [first,second])field.onchange=()=>{
  const other=field===first?second:first;
  if(other.value===field.value)other.selectedIndex=(field.selectedIndex+1)%field.options.length;
  result()
 };
 $('duetDemo').onclick=()=>open(true);$('duetDemo').disabled=false;
 window.showTaste=open;
 document.querySelectorAll('#cards button').forEach(b=>b.disabled=false);
 for(const id of ['tasteStart','tasteWork','submit','pick'])$(id).disabled=false;
 select.onchange=result;
 $('palette').onchange=$('ratio').onchange=$('artistOpt').onchange=$('posterStyle').onchange=()=>{syncStudioUI();savePref();draw()};
 document.querySelectorAll('.stylePills button').forEach(b=>b.onclick=()=>{$('posterStyle').value=b.dataset.style;syncStudioUI();savePref();draw()});
 document.querySelectorAll('.swatches button').forEach(b=>b.onclick=()=>{$('palette').value=b.dataset.palette;syncStudioUI();savePref();draw()});
 document.querySelectorAll('.ratioPills button').forEach(b=>b.onclick=()=>{$('ratio').value=b.dataset.ratio;syncStudioUI();savePref();draw()});
 $('posterNick').oninput=()=>{clearTimeout(nickTimer);nickTimer=setTimeout(draw,180)};
 function openLightbox(hint){
  if(!objectURL)return;
  $('lightboxImg').src=objectURL;
  $('lbHint').textContent=hint||'长按图片即可保存或转发给好友';
  $('lightbox').hidden=false;
 }
 function closeLightbox(){$('lightbox').hidden=true}
 $('posterImage').onclick=()=>openLightbox('长按图片即可保存或转发给好友');
 $('lbClose').onclick=closeLightbox;
 $('lightbox').onclick=e=>{if(e.target===$('lightbox'))closeLightbox()};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('lightbox').hidden)closeLightbox()});
 $('savePoster').onclick=()=>{
  window.track&&window.track('poster_save');
  if(isWeChat){openLightbox('微信内请长按海报 → 保存图片或发送给朋友');notify('微信内请长按海报保存');return}
  const a=el('a');a.href=objectURL;a.download='SongPort-'+d.label+'.png';document.body.append(a);a.click();a.remove()
 };
 $('sharePoster').onclick=async()=>{
  window.track&&window.track('poster_share');
  if(isWeChat){openLightbox('微信内请长按海报 → 发送给朋友或保存到相册');notify('微信内请长按海报转发');return}
  try{
   const files=[new File([blob],'SongPort.png',{type:'image/png'})];
   if(navigator.canShare?.({files})){await navigator.share({files});return}
  }catch(e){if(e.name==='AbortError')return}
  $('savePoster').click();notify('请从相册或下载目录选择海报')
 };
 $('inviteDuet').onclick=async()=>{
  const item=activePublicList();
  if(!item){notify('请先导入一份公开歌单链接，再生成好友邀请链接');return}
  window.track&&window.track('invite_duet');
  const url=location.origin+'/?duet='+encodeURIComponent(item.platform+':'+item.id);
  const text='来测测我们的听歌契合度！点开链接导入你的歌单，马上生成双人契合海报：\n'+url;
  try{await navigator.clipboard.writeText(text);notify('邀请链接已复制，发给好友即可测契合度')}
  catch{modal('复制邀请链接');const area=el('textarea');area.value=text;$('content').append(area);area.select()}
 };
 $('copyTaste').onclick=async()=>{
  const tagLine=(d.tags||[]).map(t=>'#'+t.replace(/\s+/g,'')).join(' ');
  const text=dual
   ?(d.demo?'示例 · ':d.partial?'部分数据 · ':'')+'我们的歌单契合度是「'+d.label+'」'+(d.score===null?'':'（'+d.score+'%）')+'\n'+d.line+'。\n共同歌曲 '+d.songs.length+' 首 · 共同艺人 '+d.artists.length+' 位'+(d.sharedLang?' · '+d.sharedLang:'')+'\n'+(tagLine?tagLine+' ':'')+'#双人歌单 #SongPort'
   :(d.demo?'示例 · ':d.partial?'部分数据 · ':'')+'我的听歌性格是「'+d.label+'」\n'+d.line+'。\n'+d.n+' 首不同曲目 · '+d.artists.length+' 位艺人 · '+d.insight+'\n'+(tagLine?tagLine+' ':'')+'#我的歌单 #音乐品味 #SongPort';
  try{await navigator.clipboard.writeText(text);notify('分享文案已复制')}
  catch{modal('长按复制');const area=el('textarea');area.value=text;$('content').append(area);area.select()}
 }
})();
