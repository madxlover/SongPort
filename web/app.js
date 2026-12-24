'use strict';
const $=id=>document.getElementById(id), dialog=document.querySelector('dialog');
const sources={netease:['网易云音乐','#ef4146','◎'],qq:['QQ 音乐','#16b776','♫'],migu:['咪咕音乐','#eb487c','M'],bodian:['波点音乐','#111e27','∿'],kuwo:['酷我音乐','#ffad11','酷'],kugou:['酷狗音乐','#198dee','K'],qishui:['汽水音乐','#2a243d','♪']};
const demos=[
 ['netease','全球播放量最高的75首欧美金曲','https://music.163.com/playlist?id=14060894592'],
 ['migu','周杰伦正序：青春从“Jay”开始','https://music.migu.cn/v5/#/playlist?playlistId=231760782'],
 ['qq','1000首火爆全网的车载DJ（持更）','https://y.qq.com/n/ryqq/playlist/7847748444']];
function el(tag,text,cls){const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;return n}
function btn(text,fn){const b=el('button',text);b.onclick=fn;return b}
let current,list=[],page=0,busy=false,timer,dups;
const limit=50,storage='songport-v1';
function notify(s){clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,3000)}
function modal(title,text=''){$('modalTitle').textContent=title;$('content').textContent=text;dialog.showModal()}
$('close').onclick=()=>dialog.close();
$('help').onclick=()=>modal('使用指南','1. 复制公开歌单的完整网页地址，粘贴后点击解析。短链接请先在浏览器打开，复制跳转后的地址。\n\n2. 网易云、QQ、咪咕和波点按来源数量核对。酷我、酷狗和汽水仅提供预览，可能不完整。酷狗请使用电脑端精选辑地址。无需提供登录信息。\n\n3. 按歌名、歌手或专辑搜索。查重依据为相同歌名和歌手，版本不同会保留。导出包含所有符合筛选的结果，不限当前页。\n\n解析时服务会短期保存任务和结果，默认成功后缓存 5 分钟。历史记录仅在本浏览器保存最近 10 个歌单的标题和入口。封面为示意插画。当前版本不写入 Apple Music。');
fetch('/healthz').then(r=>r.json()).then(h=>{
 if(!h.browser){
  for(const id of ['kugou','bodian'])document.getElementById('src-'+id)?.remove();
 }
}).catch(()=>{});
for(const [id,[name,color,mark]] of Object.entries(sources)){
 const s=el('span'),i=el('i',mark);s.id='src-'+id;i.style.backgroundColor=color;s.append(i,name);$('platforms').append(s);
}
demos.forEach(([id,name,url],idx)=>{
 const b=btn('',()=>load(url,idx)),t=el('div',name);b.className='card';t.append(el('small',sources[id][0]));b.append(el('div','','cover art'+idx),t,el('b','↗'));$('cards').append(b)
});
$('back').onclick=()=>{$('results').hidden=true;$('samples').hidden=false;$('link').value='';$('link').focus();window.scrollTo(0,0)};
function recent(){try{return JSON.parse(localStorage.getItem(storage))||[]}catch{return []}}
$('hist').onclick=()=>{
 const rows=recent();modal('历史记录',rows.length?'':'暂无历史记录，成功解析后会显示在这里。');
 rows.forEach(r=>$('content').append(btn(r.name+' · '+r.count+' 首',()=>{dialog.close();load(r.url,r.idx)})));
 if(rows.length)$('content').append(btn('清空本机记录',()=>{localStorage.removeItem(storage);dialog.close()}))
};
function clean(url,d){
 const p=new URL(url),id=d.id;
 return {netease:'https://music.163.com/playlist?id='+id,qq:'https://y.qq.com/n/ryqq/playlist/'+id,migu:'https://music.migu.cn/v5/#/playlist?playlistId='+id,bodian:'https://h5app.kuwo.cn/m/bodian/collection.html?playlistId='+id,qishui:'https://music.douyin.com/qishui/share/playlist?playlist_id='+id,kuwo:'https://www.kuwo.cn/playlist_detail/'+id}[d.platform]||p.origin+p.pathname
}
const key=r=>[r.title,r.artist].map(s=>s.normalize('NFKC').trim().toLowerCase()).join('\0');
async function post(path,data){
 const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!res.ok)throw Error((await res.json()).error||'处理失败');return res
}
async function load(raw,idx=0){
 if(busy)return;
 const url=raw.match(/https:\/\/[^\s\u3000，。；、）】」<>"]+/i)?.[0];
 if(!url){$('message').textContent='请粘贴以 https:// 开头的歌单链接。';return}
 busy=true;$('link').value=url;$('link').readOnly=true;$('submit').disabled=true;$('submit').textContent='解析中…';$('message').textContent='正在读取公开曲目信息，大歌单需要一些时间。';
 $('results').hidden=true;window.scrollTo(0,0);
 try{
 const {job}=await (await post('/resolve',{url})).json();
 const bar=$('progress');bar.hidden=false;bar.removeAttribute('value');
 let d;
 for(;;){
  const response=await fetch('/jobs/'+job);
  const state=await response.json();
  if(!response.ok)throw Error(state.error||'解析失败');
  if(response.status===200){d=state;break}
  if(state.total){
   bar.max=state.total;bar.value=state.done;
   $('message').textContent='正在核对歌曲信息 · '+state.done+' / '+state.total+' 首';
  }else{
   bar.removeAttribute('value');
   $('message').textContent=state.state==='queued'?'已排队，等待解析…':'正在读取公开曲目…';
  }
  await new Promise(resolve=>setTimeout(resolve,1100));
 }
 current=d;
 const seen=new Set();dups=new Set();
 for(const r of d.tracks){const k=key(r);if(seen.has(k))dups.add(k);seen.add(k)}
 const preview=d.status==='preview-only';
 $('cover').className='cover art'+idx;$('title').textContent=d.name;$('platform').textContent=sources[d.platform][0]+' · '+(preview?'仅预览':'来源数量一致');
 $('stats').textContent=d.count+' 首 · '+(d.count-seen.size)+' 条疑似重复';
 $('warning').textContent=preview?'仅获取 '+d.count+' 首'+(d.expected?'，平台标示 '+d.expected+' 首':'，无法确认完整数量')+'。导出仅包含已获取的曲目。':'';
 $('search').value=$('filter').value='';$('sort').value='position';$('message').textContent='';$('results').hidden=false;$('samples').hidden=true;
 update();
 try{const entry={name:d.name,count:d.count,url:clean(url,d),idx};localStorage.setItem(storage,JSON.stringify([entry,...recent().filter(r=>r.url!==entry.url)].slice(0,10)))}catch{}
 $('results').scrollIntoView({block:'start'});
 }catch(e){$('message').textContent=e.message;$('samples').hidden=false}
 finally{$('progress').hidden=true;busy=false;$('link').readOnly=false;$('submit').disabled=false;$('submit').textContent='解析歌单　→'}
}
document.querySelector('form').onsubmit=e=>{e.preventDefault();load($('link').value)};
function update(){
 const term=$('search').value.trim().toLowerCase(),mode=$('filter').value,order=$('sort').value,seen=new Set();
 list=current.tracks.filter(r=>{
 if(![r.title,r.artist,r.album].join(' ').toLowerCase().includes(term))return false;
 const k=key(r);if(mode==='dup')return dups.has(k);
 if(mode==='unique'&&seen.has(k))return false;seen.add(k);return true
 });
 if(order==='seconds')list.sort((a,b)=>(b.seconds||0)-(a.seconds||0));
 else if(order!=='position')list.sort((a,b)=>a[order].localeCompare(b[order],'zh-CN'));
 page=0;render()
}
$('search').oninput=$('sort').onchange=$('filter').onchange=update;
function duration(n){if(!n)return '—';n=Math.round(n);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')}
function render(){
 const box=$('tracks');box.replaceChildren();
 const row=(arr,c)=>{const item=el('div','',c);item.append(...arr.map(v=>el('div',String(v))));box.append(item)};
 row(['#','歌名','歌手','专辑','时长'],'row head');
 for(const r of list.slice(page*limit,(page+1)*limit))row([r.position,r.title,r.artist,r.album||'—',duration(r.seconds)],'row');
 $('count').textContent=list.length?'当前结果 '+list.length+' 首 · 导出包含全部结果':'没有符合条件的歌曲';
 $('prev').disabled=!page;$('next').disabled=(page+1)*limit>=list.length;
 $('copy').disabled=$('exportBtn').disabled=!list.length;$('page').textContent=(page+1)+' / '+Math.max(1,Math.ceil(list.length/limit))
}
for(const [id,step] of [['prev',-1],['next',1]])$(id).onclick=()=>{page+=step;render();$('results').scrollIntoView()};
const asText=()=>list.map(r=>r.title+' - '+r.artist).join('\r\n');
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(asText());notify('已复制 '+list.length+' 首')}catch{modal('请手动复制');const t=el('textarea',asText());$('content').append(t);t.select()}};
$('exportBtn').onclick=()=>{
 modal('导出 '+list.length+' 首',current.status==='preview-only'?'仅导出已获取的预览内容':'按当前筛选和排序导出');
 for(const [ext,label] of Object.entries({txt:'TXT · 歌名 - 歌手',xlsx:'Excel · 电子表格',csv:'CSV · 通用表格',json:'JSON · 结构化数据'}))$('content').append(btn(label,()=>download(ext)));
};
async function download(ext){
 dialog.close();
 const rows=[['原序号','歌名','歌手','专辑','时长','歌曲 ID'],...list.map(r=>[r.position,r.title,r.artist,r.album||'',duration(r.seconds),r.id||''])];
 const name=current.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,80)+(current.status==='preview-only'?'_预览':'')+'.'+ext;
 const csv=v=>'"'+String(v).replace(/^\s*[=+@-]/,"'$&").replaceAll('"','""')+'"';
 try{
 const blob=ext==='xlsx'?await(await post('/excel',rows)).blob():new Blob([ext==='json'?JSON.stringify({...current,sourceCount:current.count,count:list.length,tracks:list},null,2):ext==='txt'?asText():'\uFEFF'+rows.map(r=>r.map(csv).join(',')).join('\r\n')],{type:'application/octet-stream'});
 const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }catch{notify('导出未完成，请重试或选择其他格式')}
}
