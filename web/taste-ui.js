'use strict';
(()=>{
 const page=$('taste'),select=$('tasteList');
 let d,blob,drawId=0,objectURL;
 const demo=[{platform:'demo',name:'海风电台 · 示例',tracks:Array.from({length:32},(_,i)=>({
  title:'潮声 '+i+(i%6===0?' (Live)':''),artist:'岛屿 '+(i%21)+(i%4===0?' / 海风乐队':''),seconds:160+i*4
 }))}];
 function result(){
  const lists=library.length?library:demo;
  d=Taste.analyze(select.value==='all'?lists:[lists[Number(select.value)]]);
  $('tasteTitle').textContent=d.label;
  $('tasteWhy').textContent=d.why;
  $('tasteStatus').textContent=(d.demo?'示例数据 · ':d.partial?'仅统计已获取部分 · ':'')+d.total+' 行，按歌名与艺人去重后 '+d.n+' 首';
  $('tasteBars').replaceChildren();
  for(const [label,val,detail] of [
   ['艺人集中度',d.focus,'出现最多的艺人参与 '+d.top+' 首'],
   ['合作曲目',d.pct,d.collabs+' 首有多位艺人署名'],
   ['特别版本',d.special,'现场 '+d.versions.现场+' · 混音 '+d.versions.混音+' · 不插电 '+d.versions.不插电+' · 纯音乐 '+d.versions.纯音乐]
  ]){
   const row=el('div'),bar=el('progress');bar.max=100;bar.value=val;
   row.append(el('strong',label+'　'+val+'%'),bar,el('small',detail));$('tasteBars').append(row)
  }
  $('tasteArtists').textContent=d.artists.slice(0,5).map(a=>a.name+' × '+a.n).join('　')||'缺少艺人数据';
  $('tasteDuration').textContent=d.timed?'已知时长 '+Math.floor(d.seconds/3600)+' 小时 '+Math.floor(d.seconds%3600/60)+' 分钟（'+d.timed+' 首）':'没有时长数据';
  $('artistOpt').checked=false;draw()
 }
 function draw(){
  if(!d)return;
  const id=++drawId;
  $('savePoster').disabled=$('sharePoster').disabled=true;
  const canvas=makePoster(d,Number($('palette').value),$('ratio').value==='square',$('artistOpt').checked);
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
 function open(){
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
 $('ownList').onclick=()=>{close();$('quickTarget').value='taste';$('link').focus()};
 window.showTaste=open;
 document.querySelectorAll('#cards button').forEach(b=>b.disabled=false);
 for(const id of ['tasteStart','tasteWork','submit','pick'])$(id).disabled=false;
 select.onchange=result;
 $('palette').onchange=$('ratio').onchange=$('artistOpt').onchange=draw;
 $('savePoster').onclick=()=>{
  const a=el('a');a.href=objectURL;a.download='SongPort-'+d.label+'.png';document.body.append(a);a.click();a.remove()
 };
 $('sharePoster').onclick=async()=>{
  try{
   const files=[new File([blob],'SongPort.png',{type:'image/png'})];
   if(navigator.canShare?.({files})){await navigator.share({files});return}
  }catch(e){if(e.name==='AbortError')return}
  $('savePoster').click();notify('请从相册或下载目录选择海报')
 };
 $('copyTaste').onclick=async()=>{
  const text='我的听歌性格是「'+d.label+'」\n'+d.line+'。\n'+$('tasteStatus').textContent+'，遇见了 '+d.artists.length+' 位艺人。\n#我的歌单 #音乐品味 #SongPort';
  try{await navigator.clipboard.writeText(text);notify('分享文案已复制')}
  catch{modal('长按复制');const area=el('textarea');area.value=text;$('content').append(area);area.select()}
 }
})();
