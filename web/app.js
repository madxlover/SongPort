'use strict';
const $=id=>document.getElementById(id), dialog=document.querySelector('dialog');
const sources={netease:['网易云音乐','#ef4146','◎'],qq:['QQ 音乐','#16b776','♫'],migu:['咪咕音乐','#eb487c','M'],bodian:['波点音乐','#111e27','∿'],kuwo:['酷我音乐','#ffad11','酷'],kugou:['酷狗音乐','#198dee','K'],qishui:['汽水音乐','#2a243d','♪']};
const demos=[
 ['netease','全球播放量最高的75首欧美金曲','https://music.163.com/playlist?id=14060894592'],
 ['migu','周杰伦正序：青春从“Jay”开始','https://music.migu.cn/v5/#/playlist?playlistId=231760782'],
 ['qq','1000首火爆全网的车载DJ（持更）','https://y.qq.com/n/ryqq/playlist/7847748444']];
function el(tag,text,cls){const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;return n}
function btn(text,fn){const b=el('button',text);b.onclick=fn;return b}
let current,list=[],page=0,busy=false,timer;
const limit=50,storage='songport-v1';
function notify(s){clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,3000)}
function modal(title,text=''){$('modalTitle').textContent=title;$('content').textContent=text;dialog.showModal()}
$('close').onclick=()=>dialog.close();
window.track=name=>{try{fetch('/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})}).catch(()=>{})}catch{}};
$('privacyBtn').onclick=()=>modal('隐私与免责说明','1. 仅处理公开歌单元数据（歌名、歌手、专辑、时长），不下载或播放音频，不索取音乐平台账号、密码或 Cookie。\n\n2. 音乐品味分析、双人契合度计算与海报 PNG 渲染均在你的浏览器本地完成。生成海报默认隐藏歌单名、链接与歌曲名。\n\n3. 服务端仅将解析任务及成功结果短期缓存在 SQLite 中（默认 5 分钟过期清理）；匿名统计仅记录平台成功/失败次数、海报与邀请按钮点击总数，不保存任何歌单内容或个人身份信息。\n\n4. SongPort 为开源个人项目（MIT 许可，github.com/madxlover/SongPort），不隶属于任何音乐平台，请遵守各平台使用条款。');
$('help').onclick=()=>modal('使用指南','文件格式：UTF-8 TXT 每行「歌名 - 歌手」，CSV 或 XLSX 首行含「歌名」「歌手」，JSON 为 SongPort 曲目清单。最多 12 份、共 25000 首。文件在浏览器解析，导出 Excel 时将所选行提交本服务。迁移时可在当前标签页暂存进度；其余工作请先导出。\n\n1. 在音乐 App 打开公开歌单 → 分享 → 复制链接；整段文字可直接粘贴。短链失效时请在浏览器打开后复制完整网址。\n\n2. 网易云、QQ、咪咕和波点按来源数量核对。酷我、酷狗和汽水仅提供预览，可能不完整。酷狗请使用电脑端精选辑地址。无需提供登录信息。\n\n3. 按歌名、歌手或专辑搜索。多歌手排序、大小写和全半角会归一化。按需选择匹配规则，切换规则或增减歌单会重置复核。导出包含所有符合筛选的结果，不限当前页。\n\n解析时服务会短期保存任务和结果，默认成功后缓存 5 分钟。历史记录仅在本浏览器保存最近 10 个歌单的标题和入口。封面为示意插画。Apple Music 官方直连需另行配置和确认。');
fetch('/healthz').then(r=>r.json()).then(h=>{
 if(!h.browser){
  for(const id of ['kugou','bodian'])document.getElementById('src-'+id)?.closest('button')?.remove();
 }
 if(typeof h.support==='string'&&h.support.startsWith('https://')){
  const foot=document.querySelector('footer');
  if(foot&&!foot.querySelector('.supportLink')){
   const link=document.createElement('a');
   link.className='supportLink';
   link.href=h.support;
   link.target='_blank';
   link.rel='noopener noreferrer';
   link.textContent='支持作者 ☕';
   foot.append(link);
  }
 }
}).catch(()=>{});
for(const [id,[name,color,mark]] of Object.entries(sources)){
 const s=el('span'),i=el('i',mark);s.id='src-'+id;i.style.backgroundColor=color;s.append(i,name);$('platforms').append(s);
}
demos.forEach(([id,name,url],idx)=>{
 const b=btn('',()=>load(url,idx)),t=el('div',name);b.disabled=true;b.className='card';t.append(el('small',sources[id][0]));b.append(el('div','','cover art'+idx),t,el('b','↗'));$('cards').append(b)
});
$('back').onclick=()=>{$('results').hidden=true;$('samples').hidden=false;$('link').value='';$('link').focus();window.scrollTo(0,0)};
function recent(){try{return JSON.parse(localStorage.getItem(storage))||[]}catch{return []}}
$('hist').onclick=()=>{
 const rows=recent();modal('历史记录',rows.length?'':'暂无历史记录，成功解析后会显示在这里。');
 rows.forEach(r=>$('content').append(btn(r.name+' · '+r.count+' 首',()=>{dialog.close();load(r.url,r.idx)})));
 if(rows.length)$('content').append(btn('清空本机记录',()=>{localStorage.removeItem(storage);dialog.close()}))
};
function clean(url,d){
 const id=d.id;
 return {netease:'https://music.163.com/playlist?id='+id,qq:'https://y.qq.com/n/ryqq/playlist/'+id,migu:'https://music.migu.cn/v5/#/playlist?playlistId='+id,bodian:'https://h5app.kuwo.cn/m/bodian/collection.html?playlistId='+id,qishui:'https://music.douyin.com/qishui/share/playlist?playlist_id='+id,kuwo:'https://www.kuwo.cn/playlist_detail/'+id}[d.platform]||'https://www.kugou.com/yy/special/single/'+id+'.html'
}

async function post(path,data){
 const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!res.ok)throw Error((await res.json()).error||'处理失败');return res
}
let library=[],view='all',subset='both',keep=new Set(),analysis,chosen=-1;
const maxTracks=25000;
const platformName=d=>sources[d.platform]?.[0]||({file:'本地文件',demo:'体验数据'}[d.platform]);
function add(d){
 if(library.length&&((library[0].platform==='demo')!==(d.platform==='demo')))throw Error('请先清空体验数据');
 if(library.length>=12||library.reduce((n,x)=>n+x.tracks.length,0)+d.tracks.length>maxTracks)
  throw Error('工作台最多 12 份歌单、25000 条曲目');
 if(d.id&&library.some(x=>x.platform===d.platform&&x.id===d.id))throw Error('已在工作台中');
 library.push(d);
}
async function run(items,read){
 if(busy)return;
 if(library.length)document.body.classList.add('adding');
 if(library[0]?.platform==='demo'){library=[];resetView()}
 busy=true;
 const failures=[],before=library.length;
 for(const id of ['submit','pick','paste','try','clear','link','hist'])$(id).disabled=true;
 $('submit').textContent='导入中…';
 for(const [i,item] of items.entries()){
  $('message').textContent='正在导入 '+(i+1)+' / '+items.length;
  try{add(await read(item,(i+1)+' / '+items.length+' · '))}
  catch(e){failures.push('第 '+(i+1)+' 份：'+e.message)}
  $('progress').hidden=true;
 }
 busy=false;
 for(const id of ['submit','pick','paste','try','clear','link','hist'])$(id).disabled=false;
 $('submit').textContent='下一步　→';
 $('message').textContent=failures.join('；');
 if(failures.some(m=>m.includes('下载页')))$('message').append(' ',btn('按歌单名或 ID 查找 →',()=>linkGuide('qq')));
 if(library.length>before){
  if(!failures.length&&read===fetchList){$('link').value='';showDetected()}
  resetView();
  const quick=$('quickTarget').value;
  if(quick==='duet'&&!failures.length){
   if(library.length>=2){
    clearInviteState();
    document.body.classList.remove('adding');window.showTaste(true);return
   }
   document.body.classList.add('adding');$('message').textContent='第一份已就绪，再粘贴一份歌单，或切到「搜 QQ 歌单」导入第二份。';$('link').focus();return
  }
  if(!before&&quick==='taste'&&!failures.length){document.body.classList.remove('adding');window.showTaste();return}
  if(quick!=='library'&&quick!=='taste'&&library[0].platform!=='demo'){
   if(quick!=='auto')$('target').value=quick;
   $('fromList').value=library.length>1?'-1':'0';
   chooseCatalog(-1);setView('transfer')
  }
  if(!failures.length)document.body.classList.remove('adding');
  if(!failures.length)(view==='transfer'?$('steps'):$('results')).scrollIntoView();else $('message').scrollIntoView({block:'center'});
 }
}
function load(raw){
 const urls=ShareText.extract(raw);
 if(!urls.length||urls.length>12){$('message').textContent='请粘贴 1–12 个公开歌单链接。';return}
 return run(urls,fetchList)
}
async function fetchList(url,stage){
 const {job}=await (await post('/resolve',{url})).json();
 const bar=$('progress');bar.hidden=false;bar.removeAttribute('value');
 for(;;){
  const response=await fetch('/jobs/'+job);
  const d=await response.json();
  if(!response.ok)throw Error(d.error||'解析失败');
  if(response.status===200){
   try{const entry={name:d.name,count:d.count,url:clean(url,d)};
    localStorage.setItem(storage,JSON.stringify([entry,...recent().filter(r=>r.url!==entry.url)].slice(0,10)))}catch{}
   return d;
  }
  if(d.total){bar.max=d.total;bar.value=d.done;$('message').textContent=stage+'正在核对 · '+d.done+' / '+d.total+' 首'}
  else $('message').textContent=stage+(d.state==='queued'?'等待解析…':'正在读取公开曲目…');
  await new Promise(resolve=>setTimeout(resolve,1100));
 }
}
$('pick').onclick=()=>$('files').click();
$('files').onchange=e=>{
 const files=Array.from(e.target.files);e.target.value='';
 if(files.length>12){$('message').textContent='一次最多选择 12 份文件';return}
 if(files.length)run(files,SongFiles.read);
};
$('link').onkeydown=e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();load(e.target.value)}
};
document.querySelector('form').onsubmit=e=>{e.preventDefault();load($('link').value)};
$('try').onclick=()=>{
 const samples=[
  ['海边夜航',['海岸线','青色信号','潮汐','回到港口']],
  ['周末漫游',['潮汐','海岸线','青色信号 (Live)','未读来信']]
 ];
 if(library.length){notify('请先导出并清空工作台，再载入示例');return}
 run(samples,async ([name,titles])=>({name,platform:'demo',count:4,tracks:titles.map((title,i)=>({
   title,position:i+1,artist:title==='潮汐'?'蓝鲸':'岛屿电台',album:name,seconds:title==='潮汐'?200:210
 }))}));
};
$('back').onclick=$('change').onclick=()=>{
 document.body.classList.toggle('adding',!!library.length);
 if(document.body.classList.contains('adding'))$('link').focus();
 window.scrollTo(0,0)
};
$('organize').onclick=()=>{setView('all');window.scrollTo(0,0)};
$('trackToggle').onclick=()=>{
 $('listing').hidden=!$('listing').hidden;
 $('trackToggle').textContent=$('listing').hidden?'查看曲目与导出 ↓':'收起曲目 ↑';
};
$('clear').onclick=()=>{
 modal('清空工作台？','只移除当前页面中的歌单，原平台和本地文件不受影响。');
 $('content').append(btn('确认清空',()=>{library=[];clearFlow();dialog.close();resetView();$('back').click()}))
};
const targets={...sources,apple:['Apple Music'],spotify:['Spotify'],other:['其他平台']};
for(const [id,[label]] of Object.entries(targets))$('target').add(new Option(label,id));
let plan=[],routePreview=[];
function chooseCatalog(preferred){
 const dest=$('target').value,source=+$('fromList').value;
 $('catalog').replaceChildren(new Option('不核对 · 生成待搜索清单',-1));
 library.forEach((d,i)=>{
  if(i!==source&&[dest,'file','demo'].includes(d.platform))$('catalog').add(new Option(d.name,i));
 });
 $('catalog').value=String(preferred??-1);
 if($('catalog').selectedIndex<0)$('catalog').selectedIndex=0;
}
function setupRoute(){
 $('fromList').replaceChildren(...library.map((d,i)=>new Option(d.name,i)));
 if(library.length>1)$('fromList').add(new Option('全部合并（排除参考清单）',-1));
 $('target').value=targets[library[1]?.platform]?library[1].platform:library[0].platform==='qq'?'netease':'qq';
 chooseCatalog()
}
function replan(){
 $('advanced').open=$('catalog').value!=='-1';
 $('rules').hidden=$('fromList').value!=='-1';
 const a=+$('fromList').value,b=+$('catalog').value;
 const input=a===-1?library.filter((d,i)=>i!==b):[library[a]];
 const parsed=SongEngine.analyze(input,$('rules').value);
 const rows=a===-1?SongEngine.merge(parsed.groups,$('prefer').value):parsed.all.map(r=>r.item);
 const ref=library[b];
 plan=SongEngine.plan(rows,ref?.tracks);
 if(ref){
  const index=new Map();
  for(const t of ref.tracks){
   const k=Bridge.base(t.title);
   if(!index.has(k))index.set(k,[]);
   index.get(k).push(t);
  }
  for(const x of plan){
   if(!x.target)x.options=Bridge.candidates(x.source,index.get(Bridge.base(x.source.title))||[]).map(o=>o.track);
   if(x.options.length&&!x.target)x.status='review';
  }
 }
 routePreview=[...input,ref].filter(s=>s?.status==='preview-only');
 $('reverse').disabled=!ref||a===-1;
 $('policy').disabled=!ref;
 $('routeHint').textContent=ref?'仅核对所选参考清单，不代表整个平台的曲库。候选版本需要手动确认，切换来源、目标或匹配规则将重置选择。':'未提供参考清单，将保留原歌名供搜索。可先导入目标平台的公开歌单或本地清单，再选择它来核对。';
 showPlan();
}
function showPlan(){
 const checked=plan.filter(x=>x.target).length;
 const ref=+$('catalog').value>=0;
 const rows=SongEngine.transferRows(plan,$('policy').value);
 const label=targets[$('target').value][0];
 current={name:label+'-迁移清单',targetPlatform:label,count:rows.length,tracks:rows,status:routePreview.length?'preview-only':'workspace'};
 $('warning').textContent=routePreview.length?'来源或目标包含预览歌单，差异可能不完整。':'';
 $('kpis').replaceChildren();
 for(const [title,n] of [['来源',plan.length],['已匹配或确认',checked],['将导出',rows.length]]){
   const box=el('div','','metric');box.append(el('small',title),el('strong',String(n)));$('kpis').append(box)
 }
 handoffUI();
 $('tip').textContent='生成 '+label+' 迁移清单，不会写入账号。'+(ref?'待复核 '+plan.filter(x=>x.status==='review').length+' 首，参考清单未找到 '+plan.filter(x=>x.status==='missing').length+' 首。':'')+' 报告包含所有来源行。';
 $('search').disabled=$('sort').disabled=$('policy').value==='blank'&&ref;
 if($('sort').disabled){$('search').value='';$('sort').value='position'}
 update()
}
$('fromList').onchange=$('target').onchange=()=>{chooseCatalog();replan()};
$('catalog').onchange=replan;
$('policy').onchange=showPlan;
$('reverse').onclick=()=>{
 const a=+$('fromList').value;
 $('fromList').value=$('catalog').value;
 $('target').value=targets[library[a].platform]?library[a].platform:'other';
 chooseCatalog(a);replan()
};
const names={unchecked:'未核对',review:'待选版本',matched:'元数据匹配',missing:'参考未找到',manual:'手动确认',skip:'已跳过'};
$('resolveRows').onclick=()=>{
 const dest=$('target').value,label=targets[dest][0];
 modal('逐首复核','');
 let offset=0;const queue=plan.slice().sort((a,b)=>Number(!!a.target)-Number(!!b.target));
 function show(){
  const box=$('content');box.replaceChildren();
  if(['netease','qq'].includes(dest))box.append(el('small','点击搜索会将本首歌名发送到服务器和目标平台。匹配不保证可播放，请核对歌手及版本。'+(dest==='qq'?' QQ 在线搜索为实验功能，当前响应不稳定。':'')));
  for(const x of queue.slice(offset,offset+10)){
   const t=x.source;
   box.append(el('strong',t.title+' · '+t.artist),el('small',t.sourceName+' #'+t.position+' · '+duration(t.seconds)+' · '+names[x.status]));
   const select=el('select');select.setAttribute('aria-label','候选版本 '+t.title);
   select.add(new Option('按缺省规则处理','default'));
   select.add(new Option('单独跳过','skip'));
   x.options.forEach((v,i)=>select.add(new Option(Bridge.rate(t,v).reason+' · '+v.title+' — '+v.artist+' · '+(v.album||'未知专辑')+' · '+duration(v.seconds),i)));
   select.value=x.target?String(x.options.indexOf(x.target)):x.status==='skip'?'skip':'default';
   select.onchange=()=>{
    x.target=x.options[+select.value]||null;
    x.status=x.target?'manual':select.value==='skip'?'skip':+$('catalog').value<0?'unchecked':x.options.length?'review':'missing';
    select.previousSibling.textContent=t.sourceName+' #'+t.position+' · '+duration(t.seconds)+' · '+names[x.status];
    showPlan()
   };
   const custom=el('details'),summary=el('summary','手动指定替代版本');
   const name=el('input'),artist=el('input');
   name.placeholder='目标歌名（含版本）';artist.placeholder='目标歌手';
   name.maxLength=artist.maxLength=200;
   const accept=btn('使用这个版本',()=>{
    if(!artist.value.trim()||!name.value.trim()){summary.textContent='请填写歌名和歌手';return}
    const r={title:name.value.trim(),artist:artist.value.trim(),manual:true};
    const i=x.options.length;x.options.push(r);
    select.add(new Option('手填 · '+r.title+' — '+r.artist,i));
    select.value=String(i);select.onchange();custom.open=false;
    summary.textContent='手动指定替代版本';
   });
   custom.append(summary,name,artist,accept);
   box.append(select,custom);
   if(['netease','qq'].includes($('target').value)){
    const find=btn('在'+label+'搜索同名版本',async()=>{
     find.disabled=true;find.textContent='正在查询…';
     try{
      const {songs}=await (await post('/catalog',{platform:dest,title:SongEngine.baseName(t.title)||t.title})).json();
      if(!songs.length){find.textContent='未搜到候选，可跳过或保留原名';return}
      for(const r of songs.sort((a,b)=>Bridge.rate(t,b).score-Bridge.rate(t,a).score)){
       const idx=x.options.length;
       x.options.push(r);
       select.add(new Option('搜索 · '+Bridge.rate(t,r).reason+' · '+r.title+' — '+r.artist+' · '+(r.album||'未知专辑')+' · '+duration(r.seconds),idx))
      }
      find.textContent='新增 '+songs.length+' 个候选，请在上方选择';
      select.focus()
     }catch(e){find.textContent=e.message;find.disabled=false}
    });
    box.append(find)
   }
  }
  if(offset)box.append(btn('上一批',()=>{offset-=10;show()}));
  if(offset+10<queue.length)box.append(btn('下一批',()=>{offset+=10;show()}));
  box.append(btn('完成复核',()=>dialog.close()));dialog.scrollTop=0
 }
 show()
};
$('report').onclick=()=>{
 const lines=[['来源','原序号','歌名','歌手','目标平台','参考清单','核对结果','候选数','确认歌名','确认歌手','缺省处理','完整性'],
 ...plan.map(x=>[x.source.sourceName,x.source.position,x.source.title,x.source.artist,current.targetPlatform,
 library[+$('catalog').value]?.name||'',names[x.status],x.options.length,x.target?.title||'',x.target?.artist||'',
 x.target?'使用匹配结果':x.status==='skip'?'跳过':x.status==='unchecked'?'原名待搜索':$('policy').selectedOptions[0].text,routePreview.length?'预览':'仅按已导入数据'])];
 const a=el('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+lines.map(row=>row.map(csvQuote).join(',')).join('\r\n')],{type:'text/csv'}));a.download='SongPort-核对报告.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
};
const csvQuote=v=>'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"';


function resetView(){
 flowReset();
 $('try').hidden=!!library.length;
 $('samples').hidden=!!library.length;$('results').hidden=!library.length;
 document.body.classList.toggle('working',!!library.length);
 chosen=-1;keep.clear();$('sources').replaceChildren();
 if(!library.length){document.body.classList.remove('migrating','adding');$('message').textContent='';return}
 setupRoute();
 $('num').textContent=library.length+' 份';
 for(const id of ['a','b']){
  $(id).replaceChildren(...library.map((d,i)=>new Option((id==='a'?'A':'B')+' · '+d.name,i)))
 }
 $('b').selectedIndex=Math.min(1,library.length-1);
 library.forEach((d,i)=>{
  const wrap=el('div','','source');
  const open=btn('',()=>{chosen=chosen===i?-1:i;setView('all')});
  const label=el('div',d.name);label.append(el('small',platformName(d)+' · '+d.count+' 首'+(d.status==='preview-only'?' · 预览':'')));
  open.append(el('span',String(i+1).padStart(2,'0'),'badge'),label);
  const remove=btn('×',()=>{if(!busy){library.splice(i,1);resetView()}});
  remove.setAttribute('aria-label','移除 '+d.name);wrap.append(open,remove);$('sources').append(wrap);
 });
 setView('all');
}
function setView(next){
 if(next==='diff'&&library.length<2){notify('请再导入一份歌单');return}
 view=next;if(view!=='all')chosen=-1;
 $('search').value=$('filter').value='';$('sort').value='position';
 build()
}
for(const t of document.querySelectorAll('[data-view]'))t.onclick=()=>{if(t.dataset.view===view&&chosen<0)return;chosen=-1;setView(t.dataset.view)};
$('rules').onchange=()=>{keep.clear();build()};
$('prefer').onchange=()=>build();
for(const id of ['a','b'])$(id).onchange=()=>{
 const other=id==='a'?'b':'a';
 if($(id).value===$(other).value)$(other).selectedIndex=($(id).selectedIndex+1)%library.length;
 build()
};
$('swap').onclick=()=>{const a=$('a').value;$('a').value=$('b').value;$('b').value=a;build()};
function build(){
 const diff=view==='diff', merging=view==='merge';
 $('pair').hidden=!diff;$('mergeOptions').hidden=!merging;$('filter').hidden=view!=='all';
 [...$('sources').children].forEach((s,i)=>s.classList.toggle('active',chosen===i));
 document.querySelectorAll('[data-view]').forEach(t=>t.setAttribute('aria-pressed',t.dataset.view===view));
 $('transfer').hidden=view!=='transfer';
 document.body.classList.toggle('migrating',view==='transfer');
 $('listing').hidden=view==='transfer';
 $('trackToggle').hidden=view!=='transfer';
 $('trackToggle').textContent='查看曲目与导出 ↓';
 $('rules').hidden=view==='transfer'&&$('fromList').value!=='-1';
 $('search').disabled=$('sort').disabled=false;
 if(view==='transfer'){replan();return}
 const input=diff?[library[+$('a').value],library[+$('b').value]]:chosen<0?library:[library[chosen]];
 analysis=SongEngine.analyze(input,$('rules').value);
 const {groups,all}=analysis;
 const preview=input.filter(s=>s.status==='preview-only');
 $('warning').textContent=preview.map(d=>d.name+' 仅预览 '+d.count+' / '+(d.expected||'未知')+' 首。').join(' ')+(preview.length?' 比较与导出仅包含已获取的部分。':'');
 $('kpis').replaceChildren();
 const metric=(label,n,key)=>{
  const node=key?btn('',()=>{subset=key;build()}):el('div');
  node.className='metric'+(key===subset?' active':'');
  node.append(el('small',label),el('strong',String(n)));$('kpis').append(node)
 };
 let rows,title;
 if(diff){
  const sets=SongEngine.compare(groups,0,1);
  for(const [key,label] of [['left','仅 A 有'],['both','共同歌曲'],['right','仅 B 有']])metric(label,sets[key].length,key);
  rows=sets[subset];title={left:'仅A有',both:'共有',right:'仅B有'}[subset]+'-'+input.map(s=>s.name).join('-');
 }else{
  rows=merging?SongEngine.merge(groups,$('prefer').value,keep):all.map(a=>a.item);
  title=merging?'合并结果':input.length===1?input[0].name:'全部歌单';
  metric('原始曲目',all.length);metric(merging?'合并减少':'疑似重复项',all.length-(merging?rows.length:groups.length));
  metric(merging?'合并结果':'去重后',merging?rows.length:groups.length);
 }
 $('review').disabled=all.length===groups.length;
 $('tip').textContent=(library[0].platform==='demo'?'体验数据 · 导入真实歌单时自动移除。 ':'')+(diff?'按去重后的曲目比较，点选上方分组可单独导出。':merging?'保留首次出现的顺序，复核时可将整组保留。':'点选上方歌单可单独查看。')+
 ({smart:' 智能模式保留不同版本和时长相差超过 3 秒的曲目。',strict:' 严格模式要求专辑与时长也相同。',text:' 仅比较歌名与歌手，可能合并不同录音。'})[$('rules').value];
 current={name:title,tracks:rows,count:rows.length,status:preview.length?'preview-only':'workspace'};
 update()
}
$('review').onclick=()=>{
 const groups=analysis.groups.filter(g=>g.members.length>1);
 let offset=0;
 modal('复核重复组');
 function show(){
  const box=$('content');box.replaceChildren();
  for(const g of groups.slice(offset,offset+12)){
   const label=el('label','','decision'),toggle=el('input');toggle.type='checkbox';toggle.checked=keep.has(g.index);
   label.append(toggle,' 整组保留 · '+g.members[0].title);
   toggle.onchange=()=>{if(toggle.checked)keep.add(g.index);else keep.delete(g.index);build()};
   box.append(label,el('small',g.members.map(r=>r.sourceName+' #'+r.position+' · '+r.artist+' · '+(r.album||'未知专辑')+' · '+duration(r.seconds)).join('\n')));
  }
  if(offset)box.append(btn('上一批',()=>{offset-=12;show()}));
  if(offset+12<groups.length)box.append(btn('下一批',()=>{offset+=12;show()}));
  box.append(btn('完成复核',()=>dialog.close()));dialog.scrollTop=0
 }
 show()
};
function update(){
 const term=$('search').value.trim().toLowerCase(),mode=$('filter').value,order=$('sort').value;
 let rows=current.tracks;
 if(view==='all'&&mode==='dup')rows=analysis.all.filter(a=>a.group.members.length>1).map(a=>a.item);
 if(view==='all'&&mode==='unique')rows=SongEngine.merge(analysis.groups);
 list=rows.filter(r=>[r.title,r.artist,r.album,r.sourceName].join(' ').toLowerCase().includes(term));
 if(order==='seconds')list.sort((a,b)=>(b.seconds||0)-(a.seconds||0));
 else if(order!=='position')list.sort((a,b)=>a[order].localeCompare(b[order],'zh-CN'));
 page=0;render()
}

$('search').oninput=$('sort').onchange=$('filter').onchange=update;
function duration(n){if(!n)return '—';n=Math.round(n);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function render(){
 const box=$('tracks');box.replaceChildren();
 const row=(arr,c)=>{const item=el('div','',c);item.append(...arr.map(v=>el('div',String(v))));box.append(item)};
 row(['原序','歌名','歌手','专辑','时长'],'row head');
 for(const r of list.slice(page*limit,(page+1)*limit)){
   row([r.position,r.title||'留空',r.artist,r.album||'—',duration(r.seconds)],'row');
   const note=el('small',r.sourceName+(r.match?' · '+names[r.match]:r.otherName?' ∩ '+r.otherName:r.origins?.length>1?' · 合并 '+r.origins.length+' 条':''));
   if(view!=='transfer'||r.match!=='unchecked'||$('fromList').value==='-1')box.lastChild.children[1].append(note)
 }
 $('count').textContent=list.length?'当前结果 '+list.length+' 首 · 导出包含全部结果':'没有符合条件的歌曲';
 $('prev').disabled=!page;$('next').disabled=(page+1)*limit>=list.length;
 $('copy').disabled=$('exportBtn').disabled=!list.length;$('page').textContent=(page+1)+' / '+Math.max(1,Math.ceil(list.length/limit))
}
for(const [id,step] of [['prev',-1],['next',1]])$(id).onclick=()=>{page+=step;render();$('count').scrollIntoView()};
const asText=()=>list.map(r=>r.title?r.title+' - '+r.artist:'').join('\r\n');
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(asText());notify('已复制 '+list.length+' 首')}catch{modal('请手动复制');const t=el('textarea',asText());$('content').append(t);t.select()}};
$('exportBtn').onclick=()=>{
 modal('导出 '+list.length+' 首',current.status==='preview-only'?'仅导出已获取的预览内容':'按当前筛选和排序导出');
 for(const [ext,label] of Object.entries({txt:'TXT · 歌名 - 歌手',xlsx:'Excel · 电子表格',csv:'CSV · 通用表格',json:'JSON · 结构化数据'}))$('content').append(btn(label,()=>download(ext)));
};
async function download(ext){
 dialog.close();
 const rows=[['原序号','歌名','歌手','专辑','时长','歌曲 ID','来源歌单'],...list.map(r=>[r.position,r.title,r.artist,r.album||'',duration(r.seconds),r.id||'',r.origins?.map(o=>o.name+' #'+o.position).join(' / ')||[r.sourceName,r.otherName].filter(Boolean).join(' ∩ ')])];
 const name=current.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)+(current.status==='preview-only'?'_预览':'')+'.'+ext;
 const csv=v=>'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"';
 try{
 const blob=ext==='xlsx'?await(await post('/excel',rows)).blob():new Blob([ext==='json'?JSON.stringify({...current,sourceCount:current.count,count:list.length,tracks:list},null,2):ext==='txt'?asText():'\uFEFF'+rows.map(r=>r.map(csv).join(',')).join('\r\n')],{type:'application/octet-stream'});
 const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch{notify('导出未完成，请重试或选择其他格式')}
}
const guideLabels={
 netease:['网易云音乐','打开「我的」，在创建或收藏的歌单里点一份歌单。'],
 qq:['QQ 音乐','打开「我的」，在自建或收藏歌单里点歌单封面。'],
 qishui:['汽水音乐','在个人页打开要分享的歌单。当前可能只能读取部分歌曲。'],
 kugou:['酷狗音乐','打开歌单详情。带 gcid 的链接和酷狗口令暂不支持，可改用数字编号的网页链接或文件。'],
 kuwo:['酷我音乐','从我的歌单中打开歌单详情。当前只能读取公开预览。'],
 bodian:['波点音乐','从个人页进入歌单详情，选择公开歌单。'],
 migu:['咪咕音乐','从我的音乐进入歌单详情，选择公开歌单。']
};
const Guides=(()=>{
 const root=el('section','','guidePage');
 root.id='how';root.hidden=true;document.querySelector('main').prepend(root);
 const ids=Object.keys(guideLabels);
 const make=(tag,t,c)=>el(tag,t,c);
 const action=(text,fn,c)=>{const x=btn(text,fn);x.className=c;return x};
 let source,step,trigger,scroll;
 const back=action('‹ 回去粘贴',leave,'guideBack');
 const topline=make('div','','bar');
 topline.append(back,make('small','示意图 · 点红框练习'));
 const platforms=make('div','','guidePlatforms');
 const other=make('select');other.setAttribute('aria-label','其他音乐平台');
 other.add(new Option('其他平台',''));
 ids.slice(2).forEach(k=>other.add(new Option(guideLabels[k][0],k)));
 other.onchange=()=>{if(other.value)choose(other.value)};
 for(const k of ids.slice(0,2))platforms.append(action(guideLabels[k][0],()=>choose(k),'guideChoice'));
 platforms.append(other);
 const title=make('h2','怎么复制歌单链接？');
 const dots=make('div','','guideDots'),scene=make('div','','shot'),detail=make('div','','guideDetail');
 const sub=make('h3'),tip=make('p'),count=make('small'),nav=make('div','','guideNav');
 const prev=action('上一步',()=>{step--;paint()},'guidePrev');
 const next=action('下一步 →',()=>{if(step===steps().length-1)leave();else{step++;paint()}},'primary');
 nav.append(prev,next);
 const lookup=make('details','','qqLookup');
 const input=make('input');input.placeholder='公开歌单名称或数字 ID';input.maxLength=160;
 const output=make('div');output.setAttribute('role','status');
 function fillId(id){
  if(!/^[0-9]{1,20}$/.test(id))return;
  const f=$('link');
  f.value=(f.value.trim()?f.value.trim()+'\n':'')+'https://y.qq.com/n/ryqq/playlist/'+id;
  showDetected();leave()
 }
 const find=action('查找公开歌单',async()=>{
  const name=input.value.trim();if(!name)return;
  if(/^\d{1,20}$/.test(name)){fillId(name);return}
  find.disabled=true;output.textContent='查询中…';
  try{
   const {lists}=await (await post('/catalog',{platform:'qq',kind:'playlist',title:name})).json();
   output.textContent=lists.length?'核对名称、首数和编号，点选后回填。':'没查到，试试其他关键词或导入文件。';
   for(const l of lists)output.append(action(l.name+' · '+l.count+' 首 · '+l.id,()=>fillId(String(l.id)),'qqResult'));
  }catch{output.textContent='QQ 搜索暂不可用。可填数字 ID，或返回选文件。'}
  finally{find.disabled=false}
 },'primary');
 lookup.append(make('summary','没有网页链接？用歌单名或 ID 查找'),make('small','搜索会把名称发送给 QQ 音乐。结果可能同名，请确认后再导入。数字 ID 会直接回填。'),input,find,output);
 const sample=action('用网易云示例试填一次',()=>{
  if($('link').value.trim())return;
  $('link').value='分享歌单「全球播放量最高的75首欧美金曲」 https://music.163.com/playlist?id=14060894592';
  showDetected();leave()
 },'guideSample');
 const faq=make('details');
 faq.append(make('summary','找不到「复制链接」？'),make('p','各版本位置可能不同。左右滑动分享面板，或查看「更多」。私密歌单可能禁止分享，保留原有隐私设置即可，也可以返回选择自己的歌单文件。'));
 const block=make('div','','guideBlock');
 const actions=make('div','','guideActions');actions.append(nav,lookup,sample,faq);
 detail.setAttribute('aria-live','polite');detail.append(count,sub,tip,dots);
 block.append(detail,scene,actions);
 root.append(topline,title,platforms,block);
 function steps(){
  const qq=source==='qq',ne=source==='netease';
  const items=[
   ['打开「我的」',qq?'在 QQ 音乐底部点「我的」，找到自建或收藏的歌单。':ne?'点底部「我的」，找到创建或收藏的歌单。':'在'+guideLabels[source][0]+'打开个人页，找到歌单列表。','mine'],
   ['点开歌单封面','选择你要分析或搬走的整份歌单。点封面或名称，别点单首歌曲。','list'],
   [qq?'点右上角「···」':'找到歌单的分享按钮',qq?'如果右上角直接显示分享箭头，点它后跳到「复制链接」。':'在歌单标题附近找到分享箭头。若只有「···」，展开后选「分享」。','toolbar']
  ];
  if(qq){
   items.splice(0,items.length,
    ['分享面板里选「微信好友」','打开整份歌单，点分享或右上角「··· → 分享」。若在浏览器打开会跳到下载页，建议优先直接复制分享文字，或发给文件传输助手再复制；也可直接在下方用歌单名/ID 查找。','wx'],
    ['只发给自己的文件传输助手','在微信选择联系人时搜索「文件传输助手」，选中并确认发送。不要发给其他人。','self'],
    ['点开收到的歌单卡片','在微信打开文件传输助手，点歌单卡片进入详情页。不要长按复制聊天文字。若自动跳去下载 App，带 scheme= 的网址也可直接粘贴到 SongPort。','card'],
    ['点微信网页右上角「···」','确认打开的是歌单网页。若跳到下载页且丢失了编号，或进入小程序没有网址，请直接使用下方「用歌单名或 ID 查找」。','webMenu'],
    ['在微信菜单里复制链接','在下方工具栏横向滑动找「复制链接」。若有「在浏览器打开」，也可从浏览器地址栏复制。','copy']);
  }else items.push(['点「复制链接」','分享面板里找链条图标。没有看到就横向滑动，或展开「更多」。','copy']);
  items.push(
   ['回到 SongPort 粘贴','点「粘贴」或长按输入框，整段文字都可以。确认平台和链接数后点「下一步」。','paste']);
  if(!ne&&!qq)items[1][1]=guideLabels[source][1];
  return items
 }
 const share='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 19Q3 9 14 9V4L22 12L14 20V15Q7 14 3 19Z"/></svg>';
 const chain='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 10l-4 4a5 5 0 0 0 7 7l4-4M16 14l4-4a5 5 0 0 0-7-7L9 7M8 16l8-8"/></svg>';
 function draw(kind){
  const qq=source==='qq',mine=kind==='mine'||kind==='list';
  const mark=(type,content,dir='')=>'<span class="spot '+(kind===type?'spotOn '+dir:'')+'">'+content+'</span>';
  const artwork='<span class="guideCover">♫</span>';
  const cover=artwork+'<span>周末漫游<small>歌单 · 75 首</small></span>';
  const header='<div class="phoneTop"><b>‹</b>歌单'+mark('toolbar',qq?'•••':share,'fromLeft')+'</div>';
  let fig=header+'<div class="playlistFace">'+cover+'</div><div class="fakeSong">▶　播放全部　<small>75 首</small></div><div class="fakeSong">01　海岸线</div><div class="fakeSong">02　晴天电台</div>';
  if(mine)fig='<div class="phoneTop"><b>☰</b>我的<span>⌕</span></div><div class="myTabs">最近播放　　 我的收藏</div><div class="myLabel">'+(qq?'自建歌单':'创建的歌单')+'　 2</div>'+mark('list',cover,'fromRight')+'<div class="fakeSong">♫　晴天电台</div><div class="phoneFoot">首页　　 发现　　'+mark('mine','我的','fromLeft')+'</div>';
  if(kind==='more'||kind==='copy'){
   const buttons=kind==='more'?mark('more',share+'分享','fromTop')+'<span>＋<small>添加</small></span><span>···<small>更多</small></span>':
    '<span>◉<small>微信</small></span><span>◎<small>朋友圈</small></span>'+mark('copy',chain+'复制链接','fromTop');
   fig+='<div class="film"></div><div class="phoneSheet">'+(kind==='more'?'歌单 · 周末漫游':'分享到')+'<div class="phoneIcons">'+buttons+'</div><small>取消</small></div>';
  }
  if(kind==='wx')fig+='<div class="film"></div><div class="phoneSheet">分享到<div class="phoneIcons">'+mark('wx','◉ 微信好友','fromTop')+'<span>◎<small>朋友圈</small></span><span>···<small>更多</small></span></div><small>取消</small></div>';
  if(kind==='self')fig='<div class="phoneTop">‹　选择联系人</div><div class="myTabs">⌕　文件传输助手</div><div class="myLabel">搜索结果</div>'+mark('self','▣　文件传输助手','fromRight');
  if(kind==='card')fig='<div class="phoneTop">‹　文件传输助手</div><div class="myTabs">刚刚收到</div>'+mark('card',cover,'fromRight');
  if(kind==='webMenu')fig='<div class="phoneTop"><b>×</b>微信网页'+mark('webMenu','•••','fromLeft')+'</div><div class="playlistFace">'+cover+'</div><div class="fakeSong">▶　播放全部</div>';
  if(kind==='copy'&&qq)fig=fig.replace('分享到','微信网页工具');
  if(kind==='paste')fig='<div class="fakeBrand">♪　SongPort</div><div class="phoneTop">1　歌单链接'+mark('paste','粘贴','fromLeft')+'</div><div class="fakeInput">分享歌单「周末漫游」<br>https://…</div><div class="fakeStep">识别到 1 个链接 · '+guideLabels[source][0]+'</div><div class="fakeNext">下一步　→</div>';
  scene.innerHTML='<div class="phone '+(kind==='paste'?'port':source)+'">'+fig+'</div>';
 }
 function paint(){
  const list=steps(),[name,desc,kind]=list[step];
  count.textContent=guideLabels[source][0]+'　'+(step+1)+' / '+list.length;
  sub.textContent=name;tip.textContent=desc;draw(kind);
  dots.replaceChildren(...list.map(([t],i)=>{
   const b=action(String(i+1),()=>{step=i;paint()},i===step?'here':'');
   b.setAttribute('aria-label','第 '+(i+1)+' 步 '+t);b.setAttribute('aria-current',i===step?'step':'false');return b
  }));
  prev.disabled=!step;
  next.textContent=step===list.length-1?'返回粘贴 →':'下一步 →';
  sample.hidden=!!$('link').value.trim()||source!=='netease';
  scene.setAttribute('aria-label',name+' · 操作位置示意');
  scene.setAttribute('role','group');
  const hot=scene.querySelector('.spotOn');
  hot.setAttribute('role','button');hot.tabIndex=0;hot.setAttribute('aria-label',name+'，点击'+next.textContent);
  hot.onclick=()=>next.click();
  hot.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();next.click()}};
  faq.open=false;
 }
 function choose(k){
  source=k;step=0;lookup.hidden=k!=='qq';lookup.open=k==='qq';
  [...platforms.querySelectorAll('button')].forEach((b,i)=>b.setAttribute('aria-pressed',String(ids[i]===k)));
  other.value=ids.indexOf(k)>1?k:'';
  paint()
 }
 function open(k){
  scroll=window.scrollY;trigger=document.activeElement;
  history.pushState({songGuide:k},'','#share-help');
  root.hidden=false;document.body.classList.add('guiding');choose(k);window.scrollTo(0,0);back.focus({preventScroll:true})
 }
 function leave(){if(history.state?.songGuide)history.back();else close()}
 function close(){
  root.hidden=true;document.body.classList.remove('guiding');
  if(trigger?.isConnected)trigger.focus({preventScroll:true});
  window.scrollTo(0,scroll||0);
  if(!$('link').getBoundingClientRect().height)return;
  if($('link').getBoundingClientRect().top<0||$('link').getBoundingClientRect().bottom>innerHeight)$('link').scrollIntoView({block:'center'})
 }
 window.addEventListener('popstate',()=>{
  if(history.state?.songGuide&&ids.includes(history.state.songGuide)){root.hidden=false;document.body.classList.add('guiding');choose(history.state.songGuide);window.scrollTo(0,0)}
  else if(!root.hidden)close()
 });
 document.addEventListener('keydown',e=>{if(!root.hidden&&e.key==='Escape')leave()});
 return {open}
})();
function linkGuide(id){Guides.open(id)}
if(location.hash==='#share-help'&&history.state?.songGuide)window.dispatchEvent(new PopStateEvent('popstate'));

$('howLink').onclick=()=>linkGuide('netease');
for(const id of Object.keys(guideLabels)){
 const s=$('src-'+id);if(!s)continue;
 const b=btn('',()=>linkGuide(id));b.className='sourceHelp';b.setAttribute('aria-label',guideLabels[id][0]+'复制歌单教程');
 b.append(s);$('platforms').append(b);
}
$('platforms').querySelector('small').textContent='点平台看教程';

$('qqHelp').onclick=()=>linkGuide('qq');
let activeInvite=null;
function clearInviteState(){
 activeInvite=null;
 if($('inviteBanner'))$('inviteBanner').hidden=true;
 if(new URLSearchParams(location.search).has('duet')){
  try{history.replaceState({},'',location.pathname+location.hash)}catch{}
 }
}
function setInputMode(mode){
 const qq=mode==='qq';
 $('modeLink').setAttribute('aria-pressed',String(!qq));
 $('modeQQ').setAttribute('aria-pressed',String(qq));
 $('linkBox').hidden=qq;
 $('qqInlineBox').hidden=!qq;
 $('submit').hidden=qq;
 if(qq)$('qqInlineInput').focus();
 else $('link').focus();
}
$('modeLink').onclick=()=>setInputMode('link');
$('modeQQ').onclick=()=>setInputMode('qq');
function pickQQPlaylist(id){
 if(!/^[1-9][0-9]{0,19}$/.test(String(id||'')))return;
 window.track&&window.track('qq_inline_pick');
 const url='https://y.qq.com/n/ryqq/playlist/'+id;
 $('link').value=url;
 showDetected();
 setInputMode('link');
 load(url);
}
async function runQQInlineSearch(){
 const q=$('qqInlineInput').value.trim();
 const out=$('qqInlineOut');
 if(!q){out.textContent='请输入公开歌单名称或数字 ID';return}
 if(/^[1-9][0-9]{0,19}$/.test(q)){pickQQPlaylist(q);return}
 $('qqInlineBtn').disabled=true;
 out.textContent='正在搜索 QQ 公开歌单…';
 try{
  const {lists}=await (await post('/catalog',{platform:'qq',kind:'playlist',title:q})).json();
  out.replaceChildren();
  if(!lists.length){out.textContent='没查到同名公开歌单，换个关键词或填数字 ID 试试。';return}
  out.append(el('small','点选即可直接导入：'));
  for(const l of lists){
   const b=btn(l.name+' · '+l.count+' 首 · ID '+l.id,()=>pickQQPlaylist(String(l.id)));
   b.type='button';b.className='qqInlineItem';
   out.append(b);
  }
 }catch(e){
  out.textContent=e.message||'QQ 搜索暂不可用，可直接填数字 ID 或切回粘贴链接。';
 }finally{
  $('qqInlineBtn').disabled=false;
 }
}
$('qqInlineBtn').onclick=runQQInlineSearch;
$('qqInlineInput').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();runQQInlineSearch()}};
document.querySelectorAll('.qqHotChips button').forEach(chip=>{
 chip.onclick=()=>{$('qqInlineInput').value=chip.dataset.q;runQQInlineSearch()};
});
window.importLink=()=>load($('link').value);
window.searchQQInline=title=>{setInputMode('qq');$('qqInlineInput').value=title;runQQInlineSearch()};

const bootInvite=ShareText.parseDuetInvite(location.search);
if(bootInvite){
 window.track&&window.track('invite_open');
 activeInvite={...bootInvite,ready:false};
 $('quickTarget').value='duet';
 const banner=$('inviteBanner');
 const drawBanner=(status,retry)=>{
  banner.hidden=false;banner.replaceChildren();
  const head=el('div','','inviteHead');
  head.append(el('strong','✦ 好友邀你测「双人听歌契合度」'));
  const cancel=btn('取消邀请',()=>{clearInviteState();if(!library.length)document.body.classList.remove('adding')});
  cancel.type='button';cancel.className='inviteCancel';
  head.append(cancel);
  const body=el('small',status);
  banner.append(head,body);
  if(retry){
   const rb=btn('重试加载好友歌单',retry);rb.type='button';rb.className='inviteRetry';
   banner.append(rb);
  }
 };
 const loadFriend=async()=>{
  drawBanner('正在加载好友公开歌单…');
  try{
   const d=await fetchList(clean('',bootInvite),'好友歌单 · ');
   if(!activeInvite)return;
   if(library[0]?.platform==='demo')library=[];
   add(d);
   activeInvite.ready=true;
   document.body.classList.add('adding');
   drawBanner('好友歌单已就绪（'+d.count+' 首）· 粘贴你的歌单或点「搜 QQ 歌单」，立刻生成双人海报！');
  }catch(e){
   if(!activeInvite)return;
   drawBanner('好友歌单暂时加载失败：'+e.message,loadFriend);
  }
 };
 loadFriend();
}
