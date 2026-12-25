'use strict';
const $=id=>document.getElementById(id), dialog=document.querySelector('dialog');
const sources={
 netease:['网易云音乐','#ef4146','◎',true],
 qq:['QQ 音乐','#16b776','♫',true],
 migu:['咪咕音乐','#eb487c','M',true],
 bodian:['波点音乐','#111e27','∿',true],
 kuwo:['酷我音乐','#ffad11','酷',false],
 kugou:['酷狗音乐','#198dee','K',false],
 qishui:['汽水音乐','#2a243d','♪',false]
};
const demos=[
 ['netease','全球播放量最高的75首欧美金曲','https://music.163.com/playlist?id=14060894592'],
 ['migu','周杰伦正序：青春从“Jay”开始','https://music.migu.cn/v5/#/playlist?playlistId=231760782'],
 ['qq','1000首火爆全网的车载DJ（持更）','https://y.qq.com/n/ryqq/playlist/7847748444']
];
function el(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
function btn(text,fn,cls){const b=el('button',text,cls);b.type='button';if(fn)b.onclick=fn;return b}

let current,list=[],page=0,limit=50,busy=false,timer;
let library=[],view='all',lastWorkshopView='all',subset='both',keep=new Set(),picks=new Map(),analysis,chosen=-1;
let plan=[],routePreview=[],s1Filter='all',s1Page=0,expandedPos=null,precheckEnabled=false;
const maxTracks=25000,storage='songport-v1',themeStorage='songport-theme';
const themeLabels={harbor:'海港晨青',sunset:'落日胶片',midnight:'午夜黑胶',editorial:'极简杂志'};
function applySiteTheme(id,announce){
 const valid=Object.hasOwn(themeLabels,id)?id:'harbor';
 if(valid==='harbor')document.documentElement.removeAttribute('data-theme');
 else document.documentElement.setAttribute('data-theme',valid);
 for(const b of document.querySelectorAll('#siteThemes [data-site-theme]')){
  b.setAttribute('aria-pressed',String(b.dataset.siteTheme===valid));
 }
 try{localStorage.setItem(themeStorage,valid)}catch{}
 if(window.syncPosterThemeWithSite)window.syncPosterThemeWithSite(valid);
 if(announce)notify('已切换界面风格：'+themeLabels[valid]);
}
for(const b of document.querySelectorAll('#siteThemes [data-site-theme]')){
 b.onclick=()=>applySiteTheme(b.dataset.siteTheme,true);
}
try{const savedTheme=localStorage.getItem(themeStorage);if(savedTheme)applySiteTheme(savedTheme,false)}catch{}

// Quick Intent Pills synced with #quickTarget (hide redundant dropdown for Taste & Library)
function syncIntentPills(){
 const v=$('quickTarget').value;
 const active=v==='taste'?'taste':v==='library'?'library':'auto';
 for(const b of document.querySelectorAll('#intentPills [data-intent]')){
  b.setAttribute('aria-pressed',String(b.dataset.intent===active));
 }
 $('quickTargetWrap').hidden=active!=='auto';
}
for(const b of document.querySelectorAll('#intentPills [data-intent]')){
 b.onclick=()=>{
  const target=b.dataset.intent;
  if(target==='auto'){
   if(['taste','library'].includes($('quickTarget').value))$('quickTarget').value='auto';
  }else $('quickTarget').value=target;
  syncIntentPills();
 };
}
$('quickTarget').onchange=syncIntentPills;
syncIntentPills();
const platformName=d=>sources[d.platform]?.[0]||({file:'本地文件',demo:'体验数据'}[d.platform]||'未知来源');
const names={unchecked:'按原名待搜',review:'待选版本',matched:'已匹配',missing:'参考未找到',manual:'手动确认',skip:'已跳过'};
const badgeCls={unchecked:'b-neutral',review:'b-warn',matched:'b-success',missing:'b-danger',manual:'b-success',skip:'b-neutral'};

function notify(s,undoFn){
 clearTimeout(timer);
 $('toastText').textContent=s;
 const u=$('toastUndo');
 if(undoFn){
  u.hidden=false;
  u.onclick=()=>{clearTimeout(timer);$('toast').hidden=true;undoFn()};
 }else u.hidden=true;
 $('toast').hidden=false;
 timer=setTimeout(()=>$('toast').hidden=true,undoFn?5000:3200);
}
function modal(title,text=''){$('modalTitle').textContent=title;$('content').textContent=text;dialog.showModal()}
$('close').onclick=()=>dialog.close();
$('help').onclick=()=>modal('使用指南',
 '文件格式：UTF-8 TXT 每行「歌名 - 歌手」，CSV 或 XLSX 首行含「歌名」「歌手」，JSON 为 SongPort 曲目清单。最多 12 份、共 25000 首。文件在浏览器解析，导出 Excel 时将所选行提交本服务。\n\n'+
 '1. 在音乐 App 打开公开歌单 → 分享 → 复制链接；整段分享文字或常见短链可直接粘贴，也可将本地文件直接拖入导入框。\n\n'+
 '2. 网易云、QQ、咪咕和波点按来源数量完整核对。酷我、酷狗和汽水仅提供预览，可能不完整。无需提供任何平台登录信息。\n\n'+
 '3. 「跨平台搬家」按配置预检 → 交接导入 → 回读核验三步推进，支持 Soundiiz 免复制、纯本地文本分批与 Apple Music 预检/直连。\n\n'+
 '4. 「歌单工坊」提供曲目库、合并去重（支持右侧抽屉精确指定保留版本）与歌单对比，搜索与导出完全所见即所得。');

fetch('/healthz').then(r=>r.json()).then(h=>{
 if(!h.browser){
  for(const id of ['kugou','bodian'])document.getElementById('src-'+id)?.remove();
 }
}).catch(()=>{});

for(const [id,[name,color,mark,full]] of Object.entries(sources)){
 const s=el('span','','plat-chip'),i=el('i',mark);
 s.id='src-'+id;i.style.backgroundColor=color;s.append(i,name);
 $(full?'tierFull':'tierPreview').append(s);
}
demos.forEach(([id,name,url],idx)=>{
 const b=btn('',()=>load(url),'card'),t=el('div',name);
 t.append(el('small',sources[id][0]));
 b.append(el('div','','cover art'+idx),t,el('b','↗'));
 $('cards').append(b);
});

function recent(){try{return JSON.parse(localStorage.getItem(storage))||[]}catch{return []}}
$('hist').onclick=()=>{
 const rows=recent();
 modal('历史记录',rows.length?'':'暂无历史记录，成功解析后会显示在这里。');
 rows.forEach(r=>$('content').append(btn(r.name+' · '+r.count+' 首',()=>{dialog.close();load(r.url)},'list-item')));
 if(rows.length)$('content').append(btn('清空本机记录',()=>{localStorage.removeItem(storage);dialog.close()},'list-item'));
};

function clean(url,d){
 const id=d.id;
 return {netease:'https://music.163.com/playlist?id='+id,qq:'https://y.qq.com/n/ryqq/playlist/'+id,migu:'https://music.migu.cn/v5/#/playlist?playlistId='+id,bodian:'https://h5app.kuwo.cn/m/bodian/collection.html?playlistId='+id,qishui:'https://music.douyin.com/qishui/share/playlist?playlist_id='+id,kuwo:'https://www.kuwo.cn/playlist_detail/'+id}[d.platform]||'https://www.kugou.com/yy/special/single/'+id+'.html'
}

async function post(path,data){
 const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!res.ok)throw Error((await res.json()).error||'处理失败');
 return res;
}

function add(d){
 if(library.length&&((library[0].platform==='demo')!==(d.platform==='demo')))throw Error('请先清空体验数据');
 if(library.length>=12||library.reduce((n,x)=>n+x.tracks.length,0)+d.tracks.length>maxTracks)
  throw Error('工作台最多 12 份歌单、25000 条曲目');
 if(d.id&&library.some(x=>x.platform===d.platform&&x.id===d.id))throw Error('已在工作台中');
 library.push(d);
}

async function run(items,read){
 if(busy)return;
 const wasDemo=library[0]?.platform==='demo';
 if(wasDemo){library=[];resetView()}
 const before=library.length;
 if(before)document.body.classList.add('adding');
 busy=true;
 const failures=[];
 const qBox=$('importQueue');qBox.replaceChildren();
 const qRows=items.map((item,i)=>{
  const row=el('div','','q-item');
  const label=typeof item==='string'?ShareText.provider(item)+' · 链接 #'+(i+1):item.name||('示例 #'+(i+1));
  const st=el('span','排队中','badge b-neutral');
  row.append(el('span',label),st);qBox.append(row);
  return {row,st};
 });
 for(const id of ['submit','pick','paste','try','clear','link','hist'])$(id).disabled=true;
 $('submit').textContent='解析中…';
 $('message').textContent='';
 $('message').classList.add('is-info');
 for(const [i,item] of items.entries()){
  qRows[i].st.textContent='导入中…';qRows[i].st.className='badge b-info';
  $('message').textContent='正在导入 '+(i+1)+' / '+items.length;
  try{
   const d=await read(item,(i+1)+' / '+items.length+' · ');
   add(d);
   qRows[i].st.textContent='✓ '+d.count+' 首';qRows[i].st.className='badge b-success';
  }catch(e){
   failures.push('第 '+(i+1)+' 份：'+e.message);
   qRows[i].st.textContent='✕ 失败';qRows[i].st.className='badge b-danger';
  }
  $('progress').hidden=true;
 }
 busy=false;
 for(const id of ['submit','pick','paste','try','clear','link','hist'])$(id).disabled=false;
 $('submit').textContent='下一步 →';
 $('message').classList.toggle('is-info',!failures.length);
 $('message').textContent=failures.join('；');
 if(library.length>before){
  if(!failures.length&&read===fetchList){$('link').value='';showDetected()}
  if(!failures.length){document.body.classList.remove('adding');qBox.replaceChildren()}
  if(before===0){
   resetView();
   const quick=$('quickTarget').value;
   if(quick==='taste'){
    setView('taste');
   }else if(quick!=='library'&&library[0].platform!=='demo'){
    if(quick!=='auto')$('target').value=quick;
    $('fromList').value=library.length>1?'-1':'0';
    chooseCatalog(-1);setView('transfer');
    if(window.setTransferStep)window.setTransferStep(1);
   }
  }else{
   syncSourcesIncremental(library.length-before);
  }
  if(!failures.length)(view==='transfer'?$('steps'):$('results')).scrollIntoView({behavior:'smooth'});
  else $('message').scrollIntoView({block:'center'});
 }
}

function load(raw){
 const urls=ShareText.extract(raw);
 if(!urls.length||urls.length>12){$('message').classList.remove('is-info');$('message').textContent='请粘贴 1–12 个公开歌单链接。';return}
 return run(urls,fetchList);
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

// Drag & Drop + File Picker
$('pick').onclick=()=>$('files').click();
$('files').onchange=e=>{
 const files=Array.from(e.target.files);e.target.value='';
 if(files.length>12){$('message').textContent='一次最多选择 12 份文件';return}
 if(files.length)run(files,SongFiles.read);
};
const dropzone=$('dropzone');
dropzone.addEventListener('dragover',e=>{e.preventDefault();dropzone.classList.add('drag-over')});
dropzone.addEventListener('dragleave',()=>dropzone.classList.remove('drag-over'));
dropzone.addEventListener('drop',e=>{
 e.preventDefault();dropzone.classList.remove('drag-over');
 const files=Array.from(e.dataTransfer?.files||[]);
 if(files.length>12){$('message').textContent='一次最多拖入 12 份文件';return}
 if(files.length)run(files,SongFiles.read);
});
$('link').onkeydown=e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();load(e.target.value)}
};
$('importForm').onsubmit=e=>{e.preventDefault();load($('link').value)};

const demoSamples=[
 ['海边夜航',[
  {title:'海岸线',artist:'岛屿电台',album:'海边夜航',seconds:214},
  {title:'青色信号',artist:'岛屿电台',album:'海边夜航',seconds:228},
  {title:'潮汐',artist:'蓝鲸',album:'深海来信',seconds:200},
  {title:'灯塔回声 (feat. 白鸥)',artist:'岛屿电台',album:'海边夜航',seconds:245},
  {title:'港口夜景 (Live)',artist:'岛屿电台',album:'2025 现场实录',seconds:262},
  {title:'回到港口',artist:'海风乐队',album:'岸边',seconds:230}
 ]],
 ['周末漫游',[
  {title:'潮汐',artist:'蓝鲸',album:'深海来信',seconds:200},
  {title:'海岸线',artist:'岛屿电台',album:'海边夜航',seconds:214},
  {title:'青色信号 (Live)',artist:'岛屿电台',album:'2025 现场实录',seconds:240},
  {title:'落日航道 (feat. 蓝鲸)',artist:'海风乐队',album:'周末漫游',seconds:218},
  {title:'未读来信',artist:'白鸥',album:'周末漫游',seconds:195},
  {title:'午夜慢船',artist:'蓝鲸',album:'深海来信',seconds:286}
 ]]
];
function loadDemo(goTaste){
 if(library.length){notify('请先清空工作台再载入体验数据');return}
 $('quickTarget').value=goTaste?'taste':'library';syncIntentPills();
 run(demoSamples,async ([name,tracks])=>({name,platform:'demo',count:tracks.length,tracks:tracks.map((t,i)=>({...t,position:i+1}))}));
}
$('try').onclick=()=>loadDemo(false);
$('tryTaste').onclick=()=>loadDemo(true);

$('addMore').onclick=()=>{
 document.body.classList.toggle('adding');
 if(document.body.classList.contains('adding')){$('link').focus();window.scrollTo({top:0,behavior:'smooth'})}
};
$('closeAdd').onclick=()=>document.body.classList.remove('adding');
$('dismissDemo').onclick=()=>$('demoBanner').hidden=true;
$('clear').onclick=()=>{
 modal('清空工作台？','只移除当前页面中的歌单，原平台和本地文件不受影响。');
 $('content').append(btn('确认清空',()=>{library=[];clearFlow();dialog.close();resetView();window.scrollTo(0,0)},'btn primary btn-sm'));
};

// Mode Switchers (Desktop + Mobile)
for(const b of document.querySelectorAll('[data-mode]')){
 b.onclick=()=>{
  if(!library.length)return;
  if(b.dataset.mode==='transfer'){setView('transfer')}
  else if(b.dataset.mode==='taste'){setView('taste')}
  else{setView(lastWorkshopView==='diff'&&library.length<2?'all':lastWorkshopView)}
 };
}

const targets={...sources,apple:['Apple Music'],spotify:['Spotify'],other:['其他平台']};
for(const [id,[label]] of Object.entries(targets))$('target').add(new Option(label,id));

function chooseCatalog(preferred){
 const dest=$('target').value,source=+$('fromList').value;
 $('catalog').replaceChildren(new Option('不核对 · 保留原歌名待搜索',-1));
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
 chooseCatalog(-1);
 precheckEnabled=false;
 syncPrecheckUI();
}

function syncPrecheckUI(){
 $('preOff').setAttribute('aria-pressed',String(!precheckEnabled));
 $('preOn').setAttribute('aria-pressed',String(precheckEnabled));
 $('precheckBox').hidden=!precheckEnabled;
 if(precheckEnabled)$('precheckDetails').open=true;
 if(!precheckEnabled&&$('catalog').value!=='-1'){$('catalog').value='-1'}
}
$('toggleS1List').onclick=()=>{
 const open=$('s1ListWrap').hidden;
 $('s1ListWrap').hidden=!open;
 $('toggleS1List').textContent=open?'收起曲目明细 ▲':'展开查看曲目与微调 ▼';
};
$('preOff').onclick=()=>{precheckEnabled=false;syncPrecheckUI();replan()};
$('preOn').onclick=()=>{
 precheckEnabled=true;
 if($('catalog').value==='-1'&&$('catalog').options.length>1)$('catalog').selectedIndex=1;
 syncPrecheckUI();replan();
};

function replan(){
 const a=+$('fromList').value,b=precheckEnabled?+$('catalog').value:-1;
 const input=a===-1?library.filter((d,i)=>i!==b):[library[a]];
 const parsed=SongEngine.analyze(input,$('rules').value);
 const rows=a===-1?SongEngine.merge(parsed.groups,$('prefer').value,keep,picks):parsed.all.map(r=>r.item);
 const ref=b>=0?library[b]:null;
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
 $('routeHint').textContent=ref
  ?'仅核对所选参考清单，不代表整个平台曲库。点击下方任一曲目可在行内展开完整候选与搜歌。'
  :'尚未选定参考歌单。可先点顶部「＋ 添加歌单」导入目标平台的公开歌单或本地文件，或点击右侧搜 QQ 同名参考。';
 s1Filter='all';s1Page=0;expandedPos=null;
 renderSources();
 showPlan();
}

function showPlan(){
 const ref=precheckEnabled&&+$('catalog').value>=0;
 const rows=SongEngine.transferRows(plan,$('policy').value);
 const destId=$('target').value,label=targets[destId][0];
 const src=library[+$('fromList').value];
 const artistCount=new Set(plan.map(x=>x.source.artist)).size;
 $('sourceMeta').replaceChildren(
  el('span',src?platformName(src):'多份合并','badge b-neutral'),
  el('span',plan.length+' 首 · '+artistCount+' 组艺人','num')
 );
 const online=['qq','netease','apple','spotify'].includes(destId);
 $('targetCapBadge').textContent=destId==='apple'
  ?'⚡ Soundiiz / 🔍 iTunes 预检 /  官方直连 / 📋 文本'
  :online?'⚡ 支持 Soundiiz 免复制 & 📋 本地文本'
  :'📋 仅支持纯本地文本分批交接';
 $('targetCapBadge').className='badge '+(online?'b-brand':'b-warn');
 current={name:label+'-迁移清单',targetPlatform:label,count:rows.length,tracks:rows,status:routePreview.length?'preview-only':'workspace'};
 const sendable=rows.filter(r=>r.title&&r.artist).length;
 $('toStep2').textContent='下一步：开始导入（'+sendable+' 首）→';
 $('toStep2').disabled=!sendable;
 const needReview=plan.filter(x=>x.status==='review'||x.status==='missing').length;
 $('s1Brief').textContent=ref
  ?('共 '+plan.length+' 首 · 已匹配 '+plan.filter(x=>x.status==='matched'||x.status==='manual').length+' 首，待确认 '+needReview+' 首')
  :('共 '+sendable+' 首 · 无需逐首设置，可直接点击下方「下一步：开始导入」');
 if(ref&&needReview>0&&$('s1ListWrap').hidden){
  $('s1ListWrap').hidden=false;
  $('toggleS1List').textContent='收起曲目明细 ▲';
 }
 renderStep1Table();
 handoffUI();
}

$('fromList').onchange=$('target').onchange=()=>{chooseCatalog(-1);replan()};
$('catalog').onchange=()=>{if($('catalog').value!=='-1')precheckEnabled=true;syncPrecheckUI();replan()};
$('policy').onchange=showPlan;
$('reverse').onclick=()=>{
 const a=+$('fromList').value;
 const b=+$('catalog').value;
 if(a<0||b<0)return;
 $('fromList').value=String(b);
 $('target').value=targets[library[a].platform]?library[a].platform:'other';
 chooseCatalog(a);precheckEnabled=true;syncPrecheckUI();replan();
};

// Step 1 Inline Track Table + Expandable Row Version Picker
$('s1Search').oninput=()=>{s1Page=0;renderStep1Table()};
for(const [id,step] of [['s1Prev',-1],['s1Next',1]]){
 $(id).onclick=()=>{s1Page+=step;renderStep1Table();$('s1Filters').scrollIntoView({behavior:'smooth'})};
}

function renderStep1Table(){
 const counts={
  all:plan.length,
  matched:plan.filter(x=>x.status==='matched'||x.status==='manual').length,
  review:plan.filter(x=>x.status==='review').length,
  missing:plan.filter(x=>x.status==='missing').length,
  skip:plan.filter(x=>x.status==='skip').length
 };
 const pills=$('s1Filters');pills.replaceChildren();
 const defs=[['all','全部',counts.all],['matched','✓ 已匹配',counts.matched],['review','⚠ 待选版本',counts.review],['missing','✕ 未找到',counts.missing],['skip','⊘ 已跳过',counts.skip]];
 for(const [key,label,n] of defs){
  if(key!=='all'&&!n&&!precheckEnabled&&key!=='skip')continue;
  const p=btn(label+' '+n,()=>{s1Filter=key;s1Page=0;renderStep1Table()},'filter-pill');
  p.setAttribute('aria-pressed',String(s1Filter===key));
  pills.append(p);
 }
 const q=$('s1Search').value.trim().toLowerCase();
 const items=plan.map((x,idx)=>({x,idx})).filter(({x})=>{
  const okF=s1Filter==='all'||(s1Filter==='matched'&&(x.status==='matched'||x.status==='manual'))||x.status===s1Filter;
  const okQ=!q||[x.source.title,x.source.artist,x.source.album,x.target?.title||''].join(' ').toLowerCase().includes(q);
  return okF&&okQ;
 });
 const box=$('s1Table');box.replaceChildren();
 const head=el('div','','s1-head');
 head.append(el('span','#'),el('span','源曲目'),el('span','目标处理'),el('span','状态'),el('span','操作'));
 box.append(head);

 const perPage=50,pages=Math.max(1,Math.ceil(items.length/perPage));
 if(s1Page>=pages)s1Page=pages-1;
 const dest=$('target').value,destLabel=targets[dest][0];
 const slice=items.slice(s1Page*perPage,(s1Page+1)*perPage);
 if(!slice.length){
  box.append(el('div','没有符合当前筛选的曲目','s1-row'));
 }
 for(const {x,idx} of slice){
  const t=x.source,isExp=expandedPos===idx;
  const wrap=el('div','','s1-item');
  const row=el('div','','s1-row'+(isExp?' expanded':''));
  const info=el('div');
  info.append(el('div',t.title,'s1-title'),el('div',t.artist+(t.album?' · '+t.album:'')+' · '+duration(t.seconds),'s1-sub'));
  const tgtText=x.status==='skip'?'不进入交接清单':x.target?(x.target.title+' · '+x.target.artist+' ('+duration(x.target.seconds)+')'):x.options.length?(x.options.length+' 个候选待确认'):'按原歌名交接';
  const tgt=el('div',tgtText,'col-target');
  const stWrap=el('div','','col-status');
  stWrap.append(el('span',names[x.status],'badge '+badgeCls[x.status]));
  const act=el('div','','s1-act');
  const toggle=btn(isExp?'收起 ▲':(x.status==='review'||x.status==='missing'?'选版本 ▼':'调整 ▼'),()=>{
   expandedPos=isExp?null:idx;renderStep1Table();
  },'btn btn-xs '+(isExp?'primary':'btn-secondary'));
  act.append(toggle);
  row.append(el('span',String(t.position),'num'),info,tgt,stWrap,act);
  wrap.append(row);

  if(isExp){
   const drawer=el('div','','inline-drawer');
   drawer.append(el('strong','行内版本对照：'+t.title+' — '+t.artist+'（原时长 '+duration(t.seconds)+'）'));
   const cList=el('div','','cand-list');
   if(x.options.length){
    x.options.forEach(v=>{
     const r=Bridge.rate(t,v);
     const active=x.target===v;
     const card=btn('',()=>{x.target=v;x.status='manual';showPlan()},'cand-card'+(active?' selected':''));
     const left=el('div');
     left.append(el('div',v.title+' — '+v.artist,'s1-title'),el('div','专辑：'+(v.album||'未知专辑')+' · 时长 '+duration(v.seconds),'s1-sub'));
     const right=el('div','','batch-actions');
     right.append(el('span',v.manual?'手动填写':r.reason,'badge '+(r.exact?'b-success':'b-warn')),
      el('span',active?'✓ 已选用':'选用此版','btn btn-xs '+(active?'primary':'btn-soft')));
     card.append(left,right);cList.append(card);
    });
   }else{
    cList.append(el('small','当前暂无候选版本，可在下方在线搜索、手动指定，或按默认策略保留原歌名。'));
   }
   drawer.append(cList);

   const manualBox=el('div','','inline-manual');manualBox.hidden=true;
   const mName=el('input');mName.placeholder='目标歌名（含版本）';mName.maxLength=200;mName.value=t.title;
   const mArtist=el('input');mArtist.placeholder='目标歌手';mArtist.maxLength=200;mArtist.value=t.artist;
   const mApply=btn('应用此版本',()=>{
    if(!mName.value.trim()||!mArtist.value.trim()){notify('请填写歌名和歌手');return}
    const r={title:mName.value.trim(),artist:mArtist.value.trim(),manual:true};
    x.options.push(r);x.target=r;x.status='manual';showPlan();notify('已应用手动版本');
   },'btn primary btn-xs');
   manualBox.append(mName,mArtist,mApply);

   const actions=el('div','','inline-actions');
   if(['netease','qq'].includes(dest)){
    const find=btn('🔍 在'+destLabel+'搜同名版本',async()=>{
     find.disabled=true;find.textContent='正在查询…';
     try{
      const {songs}=await (await post('/catalog',{platform:dest,title:SongEngine.baseName(t.title)||t.title})).json();
      if(!songs.length){find.textContent='未搜到候选';return}
      for(const s of songs.sort((a,b)=>Bridge.rate(t,b).score-Bridge.rate(t,a).score))x.options.push(s);
      renderStep1Table();notify('已新增 '+songs.length+' 个在线候选');
     }catch(e){find.textContent=e.message;find.disabled=false}
    },'btn btn-soft btn-xs');
    actions.append(find);
   }
   actions.append(
    btn('✎ 手填替代版本',()=>{manualBox.hidden=!manualBox.hidden},'btn btn-secondary btn-xs'),
    btn(x.status==='skip'?'↺ 恢复此曲':'⊘ 单独跳过',()=>{
     if(x.status==='skip'){x.status=x.target?'manual':precheckEnabled&&+$('catalog').value>=0?(x.options.length?'review':'missing'):'unchecked'}
     else{x.target=null;x.status='skip'}
     showPlan();
    },'btn btn-ghost btn-xs')
   );
   if(x.target){
    actions.append(btn('清除手选',()=>{
     x.target=null;x.status=precheckEnabled&&+$('catalog').value>=0?(x.options.length?'review':'missing'):'unchecked';showPlan();
    },'btn btn-ghost btn-xs'));
   }
   const nextPending=plan.findIndex((p,j)=>j>idx&&(p.status==='review'||p.status==='missing'));
   if(nextPending>=0){
    actions.append(btn('下一首待核项 ↓',()=>{
     expandedPos=nextPending;
     s1Page=Math.floor(items.findIndex(it=>it.idx===nextPending)/perPage);
     if(s1Page<0){s1Filter='all';s1Page=Math.floor(nextPending/perPage)}
     renderStep1Table();
    },'btn btn-soft btn-xs'));
   }
   drawer.append(actions,manualBox);
   wrap.append(drawer);
  }
  box.append(wrap);
 }
 $('s1Count').textContent='展示 '+items.length+' / '+plan.length+' 首（此处筛选仅便于查看和选版，交接包含全部未跳过曲目）';
 $('s1Prev').disabled=!s1Page;$('s1Next').disabled=(s1Page+1)*perPage>=items.length;
 $('s1Page').textContent=(s1Page+1)+' / '+pages;
}

$('report').onclick=$('reportStep3').onclick=()=>{
 const lines=[['来源','原序号','歌名','歌手','目标平台','参考清单','核对结果','候选数','确认歌名','确认歌手','缺省处理','完整性'],
 ...plan.map(x=>[x.source.sourceName,x.source.position,x.source.title,x.source.artist,current.targetPlatform,
 library[+$('catalog').value]?.name||'',names[x.status],x.options.length,x.target?.title||'',x.target?.artist||'',
 x.target?'使用匹配结果':x.status==='skip'?'跳过':x.status==='unchecked'?'原名待搜索':$('policy').selectedOptions[0].text,routePreview.length?'预览':'仅按已导入数据'])];
 const a=el('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+lines.map(row=>row.map(csvQuote).join(',')).join('\r\n')],{type:'text/csv'}));
 a.download='SongPort-核对报告.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
};
const csvQuote=v=>'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"';

function openSourcePopover(anchor,d,i){
 const pop=$('srcPopover');pop.replaceChildren();
 pop.append(el('div',d.name+' · '+d.count+' 首','pop-title'));
 pop.append(btn('☰ 单独查看此单曲目',()=>{pop.hidden=true;chosen=i;setView('all')}));
 pop.append(btn('⇄ 设为搬家来源歌单',()=>{
  pop.hidden=true;$('fromList').value=String(i);chooseCatalog(-1);setView('transfer');
  if(window.setTransferStep)window.setTransferStep(1);
 }));
 if(library.length>1&&+$('fromList').value!==i){
  pop.append(btn('🔍 设为预检参考歌单',()=>{
   pop.hidden=true;precheckEnabled=true;syncPrecheckUI();
   if(![...$('catalog').options].some(o=>o.value===String(i)))$('catalog').add(new Option(d.name,i));
   $('catalog').value=String(i);setView('transfer');
   if(window.setTransferStep)window.setTransferStep(1);
  }));
 }
 pop.append(btn('⚓ 生成此单海港品味卡',()=>{
  pop.hidden=true;
  if(window.openSingleTaste)window.openSingleTaste(i);else setView('taste');
 }));
 const rect=anchor.getBoundingClientRect();
 pop.hidden=false;
 const left=Math.min(window.innerWidth-236,Math.max(12,rect.left));
 const top=Math.min(window.innerHeight-210,rect.bottom+6);
 pop.style.left=left+'px';pop.style.top=top+'px';
}

// Sources Strip (Context Role Badges + Quick Role Popover + Undo on Remove)
function renderSources(){
 $('num').textContent='('+library.length+' 份)';
 $('sources').replaceChildren();
 const fromIdx=+$('fromList').value,refIdx=precheckEnabled?+$('catalog').value:-1;
 const aIdx=+$('a').value,bIdx=+$('b').value;
 library.forEach((d,i)=>{
  const wrap=el('div','','source'+((view==='all'&&chosen===i)||(view==='transfer'&&fromIdx===i)?' active':''));
  const open=btn('',e=>{
   e.stopPropagation();
   if(view==='all'){chosen=chosen===i?-1:i;build()}
   else openSourcePopover(wrap,d,i);
  });
  const text=el('div');
  text.append(el('span',d.name,'src-title'),el('span',platformName(d)+' · '+d.count+' 首'+(d.status==='preview-only'?' · 预览':''),'src-sub'));
  open.append(el('span',String(i+1).padStart(2,'0'),'src-idx'),text);
  if(view==='transfer'){
   if(fromIdx===i)open.append(el('span','来源','badge b-brand'));
   else if(refIdx===i)open.append(el('span','参考','badge b-info'));
  }else if(view==='diff'){
   if(aIdx===i)open.append(el('span','A','badge b-brand'));
   else if(bIdx===i)open.append(el('span','B','badge b-warn'));
  }
  const remove=btn('×',()=>{
   if(busy)return;
   const removed=library.splice(i,1)[0];
   if(!library.length){clearFlow();resetView();notify('已移除「'+removed.name+'」',()=>{library.splice(i,0,removed);resetView()});return}
   const prevView=view;
   syncSourcesIncremental(0);
   if(prevView==='diff'&&library.length<2)setView('all');
   notify('已移除「'+removed.name+'」',()=>{
    library.splice(Math.min(i,library.length),0,removed);
    syncSourcesIncremental(1);
   });
  },'src-del');
  remove.setAttribute('aria-label','移除 '+d.name);
  wrap.append(open,remove);
  $('sources').append(wrap);
 });
}

function syncSourcesIncremental(addedCount){
 const prevFrom=$('fromList').value,prevCat=$('catalog').value,prevTarget=$('target').value;
 const prevA=$('a').value,prevB=$('b').value;
 $('fromList').replaceChildren(...library.map((d,i)=>new Option(d.name,i)));
 if(library.length>1)$('fromList').add(new Option('全部合并（排除参考清单）',-1));
 if([...$('fromList').options].some(o=>o.value===prevFrom))$('fromList').value=prevFrom;
 $('target').value=prevTarget||$('target').value;
 chooseCatalog(prevCat);
 for(const id of ['a','b'])$(id).replaceChildren(...library.map((d,i)=>new Option((id==='a'?'A':'B')+' · '+d.name,i)));
 if(library[+prevA])$('a').value=prevA;
 if(library[+prevB]&&prevB!==$('a').value)$('b').value=prevB;
 else $('b').selectedIndex=Math.min(1,library.length-1);
 $('demoBanner').hidden=library[0]?.platform!=='demo';
 renderSources();
 if(addedCount>0)notify('已增量添加 '+addedCount+' 份歌单，当前工作进度已保留');
 if(view==='transfer'){if(+$('fromList').value>=library.length)$('fromList').selectedIndex=0;replan()}
 else if(view==='taste'){if(window.renderTasteView)window.renderTasteView()}
 else build();
}

function resetView(){
 flowReset();
 $('try').hidden=!!library.length;
 $('samples').hidden=!!library.length;
 $('results').hidden=!library.length;
 $('headerModeSwitch').hidden=!library.length;
 document.body.classList.toggle('working',!!library.length);
 chosen=-1;keep.clear();picks.clear();$('sources').replaceChildren();
 if(!library.length){
  document.body.classList.remove('migrating','adding');
  $('demoBanner').hidden=true;
  $('message').textContent='';
  return;
 }
 $('demoBanner').hidden=library[0].platform!=='demo';
 setupRoute();
 for(const id of ['a','b']){
  $(id).replaceChildren(...library.map((d,i)=>new Option((id==='a'?'A':'B')+' · '+d.name,i)));
 }
 $('b').selectedIndex=Math.min(1,library.length-1);
 setView('all');
}

function setView(next){
 view=next;
 if(next!=='transfer'&&next!=='taste')lastWorkshopView=next;
 if(view!=='all')chosen=-1;
 $('search').value=$('filter').value='';$('sort').value='position';
 build();
}
$('btnAddSecondForDiff').onclick=()=>$('addMore').click();
$('sendWorkshopToTransfer').onclick=()=>{
 if(!list.length){notify('当前列表为空，无法送去搬家');return}
 const label=(current?.name||'整理结果').slice(0,40)+'（'+list.length+'首）';
 const tracks=list.map((r,i)=>({title:r.title,artist:r.artist,album:r.album||'',seconds:r.seconds||null,position:i+1,id:r.id||''}));
 const existingIdx=library.findIndex(d=>d.platform==='file'&&d.name===label);
 let idx;
 if(existingIdx>=0){library[existingIdx].tracks=tracks;library[existingIdx].count=tracks.length;idx=existingIdx}
 else{
  if(library.length>=12){notify('工作台已满 12 份，请先移除不需要的歌单');return}
  library.push({name:label,platform:'file',count:tracks.length,tracks,status:current?.status==='preview-only'?'preview-only':'file'});
  idx=library.length-1;
 }
 syncSourcesIncremental(0);
 $('fromList').value=String(idx);chooseCatalog(-1);setView('transfer');
 if(window.setTransferStep)window.setTransferStep(1);
 notify('已将当前 '+tracks.length+' 首结果设为搬家来源');
};

for(const t of document.querySelectorAll('#tabs [data-view]')){
 t.onclick=()=>{if(t.dataset.view===view&&chosen<0)return;chosen=-1;setView(t.dataset.view)};
}

let prevRule='smart';
$('rules').onchange=()=>{
 const nextRule=$('rules').value;
 if(keep.size||picks.size){
  modal('切换匹配规则？','你已手动复核了 '+(keep.size+picks.size)+' 组重复项，切换规则将重新分组并清空这些复核选择。');
  const actions=el('div','','inline-actions');
  actions.append(
   btn('取消',()=>{$('rules').value=prevRule;dialog.close()},'btn btn-secondary btn-sm'),
   btn('确认切换',()=>{prevRule=nextRule;keep.clear();picks.clear();dialog.close();build()},'btn primary btn-sm')
  );
  $('content').append(actions);
  return;
 }
 prevRule=nextRule;build();
};
$('prefer').onchange=()=>build();
for(const id of ['a','b'])$(id).onchange=()=>{
 const other=id==='a'?'b':'a';
 if($(id).value===$(other).value)$(other).selectedIndex=($(id).selectedIndex+1)%library.length;
 build();
};
$('swap').onclick=()=>{const a=$('a').value;$('a').value=$('b').value;$('b').value=a;build()};

function vennSvg(kind){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 40 24');svg.setAttribute('class','venn-icon');svg.setAttribute('aria-hidden','true');
 const c1=document.createElementNS(ns,'circle');c1.setAttribute('cx','14');c1.setAttribute('cy','12');c1.setAttribute('r','10');
 const c2=document.createElementNS(ns,'circle');c2.setAttribute('cx','26');c2.setAttribute('cy','12');c2.setAttribute('r','10');
 c1.setAttribute('fill',kind==='left'?'#097e68':'#cfe6df');c1.setAttribute('fill-opacity',kind==='left'?'0.85':'0.7');c1.setAttribute('stroke','#85b5a8');
 c2.setAttribute('fill',kind==='right'?'#097e68':'#cfe6df');c2.setAttribute('fill-opacity',kind==='right'?'0.85':'0.7');c2.setAttribute('stroke','#85b5a8');
 svg.append(c1,c2);
 if(kind==='both'){
  const mid=document.createElementNS(ns,'path');
  mid.setAttribute('d','M20 4a10 10 0 0 1 0 16a10 10 0 0 1 0-16z');mid.setAttribute('fill','#097e68');
  svg.append(mid);
 }
 return svg;
}

function build(){
 const isTransfer=view==='transfer',isTaste=view==='taste',diff=view==='diff',merging=view==='merge';
 document.body.classList.toggle('migrating',isTransfer);
 $('transfer').hidden=!isTransfer;
 $('tasteView').hidden=!isTaste;
 $('workshop').hidden=isTransfer||isTaste;
 const curMode=isTransfer?'transfer':isTaste?'taste':'workshop';
 for(const b of document.querySelectorAll('[data-mode]')){
  b.setAttribute('aria-pressed',String(b.dataset.mode===curMode));
 }
 document.querySelectorAll('#tabs [data-view]').forEach(t=>t.setAttribute('aria-pressed',String(t.dataset.view===view)));
 renderSources();
 if(isTransfer){replan();return}
 if(isTaste){if(window.renderTasteView)window.renderTasteView();return}

 const needMoreDiff=diff&&library.length<2;
 $('diffEmpty').hidden=!needMoreDiff;
 $('pair').hidden=!diff||needMoreDiff;
 $('vennGrid').hidden=!diff||needMoreDiff;
 $('statBar').hidden=diff;
 $('listing').hidden=needMoreDiff;
 $('tip').hidden=needMoreDiff;
 $('warning').hidden=needMoreDiff;
 if(needMoreDiff)return;
 $('mergeOptions').hidden=!merging;
 $('filter').hidden=view!=='all';

 const input=diff?[library[+$('a').value],library[+$('b').value]]:chosen<0?library:[library[chosen]];
 analysis=SongEngine.analyze(input,$('rules').value);
 const {groups,all}=analysis;
 const preview=input.filter(s=>s.status==='preview-only');
 $('warning').textContent=preview.map(d=>d.name+' 仅预览 '+d.count+' / '+(d.expected||'未知')+' 首。').join(' ')+(preview.length?' 比较与导出仅包含已获取的部分。':'');

 let rows,title;
 if(diff){
  const sets=SongEngine.compare(groups,0,1);
  const grid=$('vennGrid');grid.replaceChildren();
  for(const [key,label] of [['left','仅 A 有'],['both','共同歌曲'],['right','仅 B 有']]){
   const card=btn('',()=>{subset=key;build()},'venn-card'+(subset===key?' active':''));
   const left=el('div');
   left.append(el('small',(subset===key?'✓ ':'')+label),el('strong',String(sets[key].length)));
   card.append(left,vennSvg(key));
   grid.append(card);
  }
  rows=sets[subset];
  title={left:'仅A有',both:'共有',right:'仅B有'}[subset]+'-'+input.map(s=>s.name).join('-');
 }else{
  rows=merging?SongEngine.merge(groups,$('prefer').value,keep,picks):all.map(a=>a.item);
  title=merging?'合并结果':input.length===1?input[0].name:'全部歌单';
  const kpis=$('kpis');kpis.replaceChildren();
  const stats=[['原始曲目',all.length,false],[merging?'合并减少':'疑似重复项',all.length-(merging?rows.length:groups.length),false],[merging?'合并结果':'去重后',merging?rows.length:groups.length,true]];
  for(const [label,n,final] of stats){
   const item=el('div','','stat-item'+(final?' is-final':''));
   item.append(el('small',label),el('strong',String(n)));
   kpis.append(item);
  }
 }
 const dupCount=groups.filter(g=>g.members.length>1).length;
 $('review').disabled=!dupCount;
 $('review').textContent=dupCount?'复核重复组（'+dupCount+' 组）→':'暂无重复组';
 $('tip').textContent=(diff?'点击上方韦恩卡片切换对比分组，搜索与导出严格所见即所得。':merging?'可点击右侧「复核重复组」在抽屉中指定保留版本或整组保留。':'点选顶部歌单胶囊可单独查看某一份歌单。')+
  ({smart:' 智能模式保留不同版本和时长相差超过 3 秒的曲目。',strict:' 严格模式要求专辑与时长也相同。',text:' 仅比较歌名与歌手，可能合并不同录音。'})[$('rules').value];
 current={name:title,tracks:rows,count:rows.length,status:preview.length?'preview-only':'workspace'};
 update();
}

// Right Side Drawer / Mobile Bottom Sheet for Duplicate Review (Radio pick-one OR keep-all)
let dupOffset=0;
function renderDupDrawer(){
 const groups=analysis.groups.filter(g=>g.members.length>1);
 $('dupDrawerTitle').textContent='复核重复组（'+groups.length+' 组）';
 const box=$('dupDrawerBody');box.replaceChildren();
 const slice=groups.slice(dupOffset,dupOffset+12);
 for(const g of slice){
  const card=el('div','','dup-group');
  const head=el('div','','dup-group-head');
  head.append(el('strong',g.members[0].title+'（'+g.members.length+' 条）'));
  const keepLabel=el('label','','dup-keep-all');
  const keepCb=el('input');keepCb.type='checkbox';keepCb.checked=keep.has(g.index);
  keepCb.onchange=()=>{
   if(keepCb.checked)keep.add(g.index);else keep.delete(g.index);
   build();renderDupDrawer();
  };
  keepLabel.append(keepCb,'整组全部保留');
  head.append(keepLabel);
  card.append(head);

  const defaultWinner=SongEngine.merge([g],$('prefer').value)[0];
  const activeIdx=picks.has(g.index)?picks.get(g.index):g.members.findIndex(m=>m.sourceIndex===defaultWinner.sourceIndex&&m.position===defaultWinner.position);
  const cList=el('div','','cand-list');
  g.members.forEach((m,mi)=>{
   const isSelected=!keep.has(g.index)&&mi===activeIdx;
   const row=btn('',()=>{
    keep.delete(g.index);picks.set(g.index,mi);build();renderDupDrawer();
   },'cand-card'+(isSelected?' selected':''));
   const left=el('div');
   left.append(el('div',m.sourceName+' #'+m.position+' · '+m.artist,'s1-title'),
    el('div','专辑：'+(m.album||'未知专辑')+' · 时长 '+duration(m.seconds),'s1-sub'));
   const right=el('span',keep.has(g.index)?'✓ 整组保留':isSelected?'✓ 保留此版':'合并移除','badge '+(keep.has(g.index)||isSelected?'b-success':'b-neutral'));
   row.append(left,right);cList.append(row);
  });
  card.append(cList);
  box.append(card);
 }
 if(groups.length>12){
  const nav=el('div','','inline-actions');
  if(dupOffset)nav.append(btn('上一批',()=>{dupOffset-=12;renderDupDrawer()},'btn btn-secondary btn-xs'));
  if(dupOffset+12<groups.length)nav.append(btn('下一批',()=>{dupOffset+=12;renderDupDrawer()},'btn btn-secondary btn-xs'));
  box.append(nav);
 }
 $('drawerSummary').textContent='当前合并结果：'+current.count+' 首';
}
$('review').onclick=()=>{dupOffset=0;renderDupDrawer();$('dupDrawer').hidden=false};
$('closeDrawer').onclick=$('doneDrawer').onclick=()=>{$('dupDrawer').hidden=true};
$('dupDrawer').onclick=e=>{if(e.target===$('dupDrawer'))$('dupDrawer').hidden=true};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(!$('dupDrawer').hidden)$('dupDrawer').hidden=true;
  $('srcPopover').hidden=true;$('exportPopover').hidden=true;
 }
 if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&library.length){
  const targetSearch=view==='transfer'?$('s1Search'):view!=='taste'?$('search'):null;
  if(targetSearch&&!targetSearch.hidden){e.preventDefault();targetSearch.focus()}
 }
});

// Workshop WYSIWYG Table & Export Popover
function update(){
 if(view==='transfer')return;
 const term=$('search').value.trim().toLowerCase(),mode=$('filter').value,order=$('sort').value;
 let rows=current.tracks;
 if(view==='all'&&mode==='dup')rows=analysis.all.filter(a=>a.group.members.length>1).map(a=>a.item);
 if(view==='all'&&mode==='unique')rows=SongEngine.merge(analysis.groups);
 list=rows.filter(r=>[r.title,r.artist,r.album,r.sourceName].join(' ').toLowerCase().includes(term));
 if(order==='seconds')list.sort((a,b)=>(b.seconds||0)-(a.seconds||0));
 else if(order!=='position')list.sort((a,b)=>a[order].localeCompare(b[order],'zh-CN'));
 page=0;render();
}
$('search').oninput=$('sort').onchange=$('filter').onchange=update;
$('pageSize').onchange=()=>{limit=+$('pageSize').value||50;page=0;render()};

function appendHighlighted(parent,text,term){
 const str=String(text||'');
 if(!term){parent.append(str);return}
 const lower=str.toLowerCase();
 let pos=0,idx;
 while((idx=lower.indexOf(term,pos))>=0){
  if(idx>pos)parent.append(str.slice(pos,idx));
  parent.append(el('mark',str.slice(idx,idx+term.length),'hl'));
  pos=idx+term.length;
 }
 if(pos<str.length)parent.append(str.slice(pos));
}

function duration(n){if(!n)return '—';n=Math.round(n);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function render(){
 const box=$('tracks');box.replaceChildren();
 const term=$('search').value.trim().toLowerCase();
 const head=el('div','','row head');
 head.append(el('div','原序'),el('div','歌名'),el('div','歌手'),el('div','专辑'),el('div','时长'),el('div',''));
 box.append(head);
 for(const r of list.slice(page*limit,(page+1)*limit)){
  const item=el('div','','row');
  const cPos=el('div',String(r.position));
  const cTitle=el('div');appendHighlighted(cTitle,r.title||'留空',term);
  const note=el('small',r.sourceName+(r.otherName?' ∩ '+r.otherName:r.origins?.length>1?' · 合并 '+r.origins.length+' 条':''));
  cTitle.append(note);
  const cArtist=el('div');appendHighlighted(cArtist,r.artist,term);
  const cAlbum=el('div');appendHighlighted(cAlbum,r.album||'—',term);
  const cDur=el('div',duration(r.seconds));
  const cCopy=btn('📋',async()=>{
   const line=r.title+' - '+r.artist;
   try{await navigator.clipboard.writeText(line);notify('已复制单曲：'+line)}
   catch{notify('复制受限，请使用上方复制清单')}
  },'row-copy');
  cCopy.title='复制「歌名 - 歌手」';cCopy.setAttribute('aria-label','复制 '+r.title);
  item.append(cPos,cTitle,cArtist,cAlbum,cDur,cCopy);
  box.append(item);
 }
 $('count').textContent=list.length?'当前结果 '+list.length+' 首 · 导出包含全部筛选结果（按 / 键快速搜索）':'没有符合条件的歌曲';
 $('prev').disabled=!page;$('next').disabled=(page+1)*limit>=list.length;
 $('copy').disabled=$('exportBtn').disabled=$('sendWorkshopToTransfer').disabled=!list.length;
 $('page').textContent=(page+1)+' / '+Math.max(1,Math.ceil(list.length/limit));
}
for(const [id,step] of [['prev',-1],['next',1]])$(id).onclick=()=>{page+=step;render();$('listing').scrollIntoView({behavior:'smooth'})};

const asText=()=>list.map(r=>r.title?r.title+' - '+r.artist:'').join('\r\n');
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(asText());notify('已复制 '+list.length+' 首')}catch{modal('请手动复制');const t=el('textarea',asText());t.className='text-preview';$('content').append(t);t.select()}};

$('exportBtn').onclick=e=>{e.stopPropagation();$('srcPopover').hidden=true;$('exportPopover').hidden=!$('exportPopover').hidden};
document.addEventListener('click',()=>{$('exportPopover').hidden=true;$('srcPopover').hidden=true});
for(const b of $('exportPopover').querySelectorAll('[data-ext]')){
 b.onclick=()=>{$('exportPopover').hidden=true;download(b.dataset.ext)};
}

async function download(ext){
 const rows=[['原序号','歌名','歌手','专辑','时长','歌曲 ID','来源歌单'],...list.map(r=>[r.position,r.title,r.artist,r.album||'',duration(r.seconds),r.id||'',r.origins?.map(o=>o.name+' #'+o.position).join(' / ')||[r.sourceName,r.otherName].filter(Boolean).join(' ∩ ')])];
 const name=current.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)+(current.status==='preview-only'?'_预览':'')+'.'+ext;
 const csv=v=>'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"';
 try{
  const blob=ext==='xlsx'?await(await post('/excel',rows)).blob():new Blob([ext==='json'?JSON.stringify({...current,sourceCount:current.count,count:list.length,tracks:list},null,2):ext==='txt'?asText():'\uFEFF'+rows.map(r=>r.map(csv).join(',')).join('\r\n')],{type:'application/octet-stream'});
  const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }catch{notify('导出未完成，请重试或选择其他格式')}
}
