'use strict';
function saveText(name,text){
 const link=el('a');
 link.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
 link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
function batches(rows){
 const chunks=Bridge.batches(rows);
 modal('导入 '+current.targetPlatform,'按迁移清单顺序生成，忽略空行与跳过项，不受下方搜索及排序影响。请先核对版本，勿重复提交。');
 const box=$('content');
 chunks.forEach((text,i)=>{
  const area=el('textarea');area.value=text;area.readOnly=true;area.className='batch';
  const label='第 '+(i+1)+' / '+chunks.length+' 批 · '+text.split('\n').length+' 首';
  box.append(el('strong',label),area,btn('复制本批',async()=>{
   try{await navigator.clipboard.writeText(text);notify('已复制 '+label)}
   catch{area.focus();area.select();notify('请手动复制选中内容')}
  }),btn('下载本批 TXT',()=>saveText('SongPort-'+(i+1)+'.txt',text)))
 })
}
$('prepare').onclick=()=>batches(current.tracks);
$('findLists').onclick=()=>{
 const source=library[+$('fromList').value];
 modal('寻找公开参考清单','查询会将此歌单标题发送给 QQ 音乐。同名歌单可能含其他录音，仅供选取候选，不是导入凭证。');
 const box=$('content'),search=btn('搜索「'+source.name+'」',async()=>{
  search.disabled=true;
  try{
   const {lists}=await (await post('/catalog',{platform:'qq',kind:'playlist',title:source.name})).json();
   if(!dialog.open||!search.isConnected)return;
   search.textContent=lists.some(d=>d.name.trim()===source.name.trim())?'选择一份作为核对参考':'没有精确同名结果，可手动导入参考清单';
   for(const d of lists.filter(d=>d.name.trim()===source.name.trim()))box.append(btn(d.name+' · '+d.count+' 首 · '+d.id,async()=>{
    const prev=+$('fromList').value;
    dialog.close();
    const url='https://y.qq.com/n/ryqq/playlist/'+d.id;
    if(!library.some(l=>l.platform==='qq'&&l.id===d.id))await load(url);
    const index=library.findIndex(l=>l.platform==='qq'&&l.id===d.id);
    if(index<0||index===prev)return;
    $('fromList').value=String(prev);$('target').value='qq';chooseCatalog(index);setView('transfer')
   }))
  }catch(e){search.disabled=false;search.textContent=e.message+' · 重试'}
 });
 box.append(search)
};
$('verify').onclick=()=>{
 const target=$('target').value,expected=plan.map(x=>x.target||x.source);
 modal('核对目标歌单','请使用导入后新建的目标歌单公开完整链接，或选择从目标端导出的文件。按全部来源行核对，含主动跳过项。结果只说明清单相似度。');
 const input=el('input');input.placeholder='粘贴目标歌单分享文字或链接';input.className='dest';
 const file=el('input');file.type='file';file.accept='.txt,.csv,.json,.xlsx';file.className='dest';
 const scope=el('select');
 scope.add(new Option('全部来源 · '+expected.length+' 首','all'));
 if(flow?.rows.length){
  const n=flow.part;
  const rows=flow.rows.slice(200*n,200*n+200);
  scope.add(new Option('仅本批 · '+rows.length+' 首','part'));
  if(flow.opened.includes(n))scope.value='part'
 }
 const msg=el('small'),box=$('content');
 const go=btn('开始核对',async()=>{
  go.disabled=true;msg.textContent='正在核对…';
  try{
   const url=ShareText.extract(input.value)[0]||input.value.trim();
   if(!!file.files.length===!!url)throw Error('请选择一种输入方式');
   let data;
   if(url){
    const {job}=await (await post('/resolve',{url})).json();
    for(;;){
     if(!go.isConnected||!dialog.open)return;
     const response=await fetch('/jobs/'+job);
     data=await response.json();
     if(!response.ok)throw Error(data.error||'读取失败');
     if(response.status===200)break;
     await new Promise(done=>setTimeout(done,1200))
    }
    if(data.platform!==target&&target!=='other')throw Error('链接与所选目标平台不符');
   }else data=await SongFiles.read(file.files[0]);
   if(!go.isConnected||!dialog.open)return;
   const partial=scope.value==='part';
   const result=Bridge.audit(partial?flow.rows.slice(200*flow.part,200*flow.part+200):expected,data.tracks);
   result.partial=partial
   dialog.close();displayAudit(data,result);finishCheck(result)
  }catch(e){msg.textContent=e.message}
  finally{go.disabled=false}
 });
 box.append(scope,input,file,go,msg)
};
function displayAudit(data,{matched,extra,hits,partial:batchOnly}){
 const area=$('outcome'),partial=data.status==='preview-only'||routePreview.length;
 const skipped=i=>!batchOnly&&plan[i-1].status==='skip';
 const missing=matched.filter(x=>!x.hit&&!skipped(x.no));
 const output=[['源序','预期歌名','预期歌手','预期秒数','目标序','目标歌名','目标歌手','目标秒数','状态','原因','相对次序','主动跳过','覆盖范围']];
 const scope=partial?'部分预览':'所提供清单';
 for(const row of matched){
  const c=row.hit||row.alternative,t=c?.track;
  output.push([row.no,row.source.title,row.source.artist,row.source.seconds||'',t?t.slot+1:'',t?.title||'',t?.artist||'',t?.seconds||'',row.status,c?.reason||'无候选',row.moved?'逆序':'',skipped(row.no)?'是':'',scope])
 }
 extra.forEach(t=>output.push(['','','','',t.position,t.title,t.artist,t.seconds||'','目标未配对','','','',scope]));
 const header=el('strong',scope+' · '+data.name+' · 来源 '+matched.length+' / 目标 '+data.tracks.length);
 const text=el('p','匹配 '+hits+'，待核对 '+(matched.length-hits)+'，目标未配对 '+extra.length+'，发现逆序 '+matched.filter(x=>x.moved).length+' 处。未配对不代表曲库无歌。');
 const report=btn('下载逐首核验 CSV',()=>saveText('SongPort-目标核验.csv','\uFEFF'+output.map(r=>r.map(csvQuote).join(',')).join('\r\n')));
 const fix=btn('复核缺项与替代版本（'+missing.length+'）',()=>{
  modal('待核对项','相似版本可能已在目标歌单中。确认缺失后再勾选补单，防止重复。');
  const selected=new Map(),box=$('content');
  const send=btn('生成勾选项的补单文本',()=>{dialog.close();batches([...selected].sort((a,b)=>a[0]-b[0]).map(x=>x[1]))});
  send.disabled=true;
  for(const r of missing){
   const line=el('label','','decision'),check=el('input');check.type='checkbox';
   line.append(check,' #'+r.no+' '+r.source.title+' — '+r.source.artist);
   check.onchange=()=>{if(check.checked)selected.set(r.no,r.source);else selected.delete(r.no);send.disabled=!selected.size};
   const v=r.alternative?.track;
   box.append(line,el('small',v?'目标候选：'+v.title+' / '+v.artist+' · '+r.alternative.reason:'未找到同名候选'))
  }
  box.append(send)
 });
 fix.disabled=!missing.length;
 area.replaceChildren(header,text,report,fix)
}
// Keep third-party authentication in its own origin. No polling of the external window.
const resumeKey='songport:pending:1';
let flow=null;
function flowReset(){
 if(window.appleReset)window.appleReset(null);
 flow=null;
 $('agree').checked=false;
 $('outcome').replaceChildren();
}
function purgeCheckpoint(){
 try{
  const s=JSON.parse(sessionStorage.getItem(resumeKey));
  if(s&&!(s.expires>Date.now())){sessionStorage.removeItem(resumeKey);$('resume').hidden=true}
 }catch{}
}
setInterval(purgeCheckpoint,60000);
function clearFlow(){
 flowReset();
 try{sessionStorage.removeItem(resumeKey)}catch{}
 $('resume').hidden=true;
}
function markStep(n){
 [...$('steps').children].forEach((item,i)=>{
  item.className=i<n?'done':i===n?'active':'';
  if(i===n)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current')
 })
}
function checkpoint(task){
 if(task!==flow)return;
 const rows=task.rows.map(({title,artist,album,seconds,position})=>({title,artist,album,seconds,position}));
 const snapshot={target:task.target,title:task.title,rows,opened:task.opened,
  expires:task.expires,part:task.part,preview:task.preview};
 try{
  sessionStorage.removeItem(resumeKey);
  sessionStorage.setItem(resumeKey,JSON.stringify(snapshot));
  return true
 }catch{return false}
}
function handoffUI(){
 const id=$('target').value,src=library[+$('fromList').value];
 const rows=current.tracks.filter(r=>r.title&&r.artist);
 const online=['qq','netease','apple','spotify'].includes(id);
 const name=src&&src.platform!=='file'?src.name:'SongPort · '+current.targetPlatform;
 const title=name.slice(0,100);
 const signature=JSON.stringify([id,$('fromList').value,$('catalog').value,rows.map(r=>[r.title,r.artist,r.album,r.seconds,r.position]),routePreview.length]);
 if(!flow||signature!==flow.signature){
  flowReset();
  flow={target:id,rows,signature,title,opened:[],part:0,links:[],preview:!!routePreview.length};
  $('transferName').value=title;
 }
 $('fast').hidden=!online;
 $('moreTools').open=!online;
 $('applePanel').hidden=id!=='apple';
 if(window.appleReset)window.appleReset(id);
 $('findLists').hidden=id!=='qq'||!src||src.platform==='file';
 const sourceLabel=src?platformName(src):'合并清单';
 const artistCount=new Set(rows.map(r=>r.artist)).size;
 const detail=$('sourceDetail');
 detail.replaceChildren(el('div','','cover art1'));
 const description=el('div',src?.name||'多份歌单');
 description.append(el('small',sourceLabel+' · '+rows.length+' 首 · '+artistCount+' 组艺人'));
 detail.append(description);
 $('direction').textContent=online?'迁移到 '+current.targetPlatform:'导出到 '+current.targetPlatform;
 $('handoffCount').textContent=rows.length+' / '+plan.length+' 首';
 $('warningRoute').textContent=[
  routePreview.length?'含不完整的预览清单。':'',
  rows.length!==plan.length?'本次不发送 '+(plan.length-rows.length)+' 个空位或跳过项。':'',
  !online?'此目标仅支持文本交接，请在目标 App 中自行导入。':''
 ].join('');
 $('refBadge').textContent=+$('catalog').value>=0?'使用参考歌单':'可选';
 $('prepare').disabled=!rows.length;
 const partCount=Math.ceil(rows.length/200);
 $('split').replaceChildren();
 if(partCount>1){
  const picker=el('select');picker.setAttribute('aria-label','选择迁移批次');
  for(let i=0;i<partCount;i++)
   picker.add(new Option('第 '+(i+1)+' 批 · '+(i*200+1)+'–'+Math.min(rows.length,(i+1)*200)+' 首'+(flow.opened.includes(i)?' · 已打开':''),i));
  picker.selectedIndex=flow.part;
  picker.onchange=()=>{flow.part=picker.selectedIndex;flow.message='';flow.checked='';$('outcome').replaceChildren();$('agree').checked=false;paintFlow()};
  $('split').append(picker,el('small','每批最多 200 首，逐批确认，可能生成多个歌单。'))
 }
 paintFlow()
}
function paintFlow(){
 if(!flow)return;
 const task=flow,i=task.part;
 const link=task.links[i];
 if(task.links[i]&&task.links[i].expiresAt*1000<=Date.now()){
  task.links[i]=null;
  $('agree').checked=false;
  task.message='链接已过期。若已导入可直接核验，未导入请重新确认。'
 }
 const valid=link&&link.expiresAt*1000>Date.now();
 const opened=task.opened.includes(i);
 const title=$('transferName').value.trim();
 const batch=task.rows.slice(i*200,i*200+200);
 markStep(task.checked?3:opened||valid?2:1);
 $('moreTools').open=opened||!!task.checked||$('fast').hidden;
 $('guide').textContent='将在新窗口打开 Soundiiz，授权后返回此页核验。';
 $('online').disabled=!!task.pending||!batch.length||!title||(!valid&&!$('agree').checked);
 $('online').textContent=task.pending?'准备中…':valid?'继续在 Soundiiz 确认 ↗':'发送 '+batch.length+' 首并继续 ↗';
 $('transferName').disabled=!!task.pending||task.links.some(Boolean)||task.opened.length>0;
 $('agree').disabled=!!task.pending||!!valid;
 $('split').querySelectorAll('select').forEach(s=>s.disabled=!!task.pending);
 $('flowState').textContent=task.message||'';
 $('jumpCheck').hidden=!opened&&!valid;
 const card=$('returnCard');
 $('jumpCheck').textContent=task.rows.length>200?'核验本批结果':'我已导入，去核验';
 card.hidden=!(valid||opened||task.checked);
 card.replaceChildren();
 if(!card.hidden){
  const status=task.checked?'已核对本次清单':opened?'已打开授权页 · 等待核验':'链接已准备 · 待打开';
  card.append(el('strong',status),el('p',task.checked?task.checked:
   'SongPort 不会收到写入回执。已在目标平台确认？请用新歌单链接或文件核验，勿重复导入。'));
  if(valid){
   const a=el('a','手动打开 Soundiiz ↗');a.href=link.shareUrl;a.target='_blank';a.rel='noopener noreferrer';
   a.onclick=()=>{openedPart(task,i);setTimeout(()=>{if(flow===task)paintFlow()},0)};
   card.append(a,el('small',' 有效至 '+new Date(link.expiresAt*1000).toLocaleString()))
  }
  if(task.rows.length>200)card.append(el('small','核验时请选择对应批次，切换批次不会自动发送。'));
 }
}
function openedPart(task,i){
 if(task!==flow)return;
 $('resume').hidden=true;
 if(!task.opened.includes(i))task.opened.push(i);
 task.expires=Date.now()+86400000;
 task.message=checkpoint(task)?'进度已暂存在此标签页。':'存储空间不足，请勿刷新此页。';
 const opt=$('split').querySelector('select')?.options[i];
 if(opt&&!opt.text.includes('已打开'))opt.text+=' · 已打开';
}
function finishCheck(result){
 if(!flow)return;
 flow.checked='匹配 '+result.hits+' / '+result.matched.length+' 首。详情见下方核验报告。';
 if(flow.rows.length<=200){try{sessionStorage.removeItem(resumeKey)}catch{}}
 paintFlow();$('outcome').scrollIntoView({block:'center'})
}
$('transferName').oninput=$('agree').onchange=paintFlow;
$('jumpCheck').onclick=()=>$('verify').click();
$('online').onclick=async()=>{
 const task=flow;
 if(!task||task.pending)return;
 const i=task.part;
 let link=task.links[i];
 const reuse=link&&link.expiresAt*1000>Date.now();
 if(!reuse&&link){task.links[i]=null;$('agree').checked=false;task.message='链接已过期，请重新确认后再发送。';paintFlow();return}
 if(!reuse&&!$('agree').checked){paintFlow();return}
 const title=$('transferName').value.trim();
 if(!title)return;
 const batch=task.rows.slice(i*200,i*200+200);
 if(!batch.length)return;
 const features=matchMedia('(min-width: 800px)').matches?
  'popup,width=560,height=740,left='+Math.max(0,Math.round(screenX+(outerWidth-560)/2))+
  ',top='+Math.max(0,Math.round(screenY+(outerHeight-740)/2)):'';
 let popup;
 try{
  popup=window.open('about:blank','_blank',features);
  if(popup){
   popup.opener=null;
   popup.document.title='SongPort · 正在准备';
   popup.document.body.textContent='正在准备 Soundiiz 导入页，请稍候…';
  }
 }catch{popup?.close();popup=null}
 task.pending=true;task.message='';task.title=title;paintFlow();
 try{
  if(!reuse){
   const tracks=batch.map(t=>({title:t.title,artists:t.artists?.length?t.artists:t.artist.split(' / '),album:t.album||''}));
   link=await (await post('/handoff',{consent:true,target:task.target,
    title:title+(task.rows.length>200?' '+(i+1):''),tracks})).json();
   task.links[i]=link;
   if(flow===task)$('agree').checked=false;
  }
  if(flow!==task){popup?.close();return}
  if(popup&&!popup.closed){
   popup.location.replace(link.shareUrl);
   openedPart(task,i)
  }else task.message='窗口没有打开，请点下方链接继续，无需重新发送。'
 }catch(e){
  popup?.close();task.message=e.message||'暂时无法连接，请尝试文本导入。'
 }finally{
  task.pending=false;
  if(task===flow)paintFlow()
 }
};
window.addEventListener('focus',()=>{if(flow&&view==='transfer')paintFlow()});
function resumePrompt(){
 let saved;
 try{saved=JSON.parse(sessionStorage.getItem(resumeKey))}catch{return}
 if(!saved)return;
 if(!(saved.expires>Date.now())||!Array.isArray(saved.rows)||!saved.rows.length||
    !['qq','netease','apple','spotify'].includes(saved.target)){clearFlow();return}
 const banner=$('resume');
 const resume=btn('恢复并核对',()=>{
  if(saved.expires<=Date.now()){purgeCheckpoint();return}
  if(busy||library.length){notify('请在空工作台恢复');return}
  const data={name:saved.title,platform:'file',tracks:saved.rows,count:saved.rows.length,
   status:saved.preview?'preview-only':'file'};
  add(data);resetView();$('target').value=saved.target;chooseCatalog(-1);setView('transfer');
  Object.assign(flow,{title:saved.title,opened:saved.opened,part:saved.part,expires:saved.expires});
  $('transferName').value=saved.title;
  flow.message='已恢复待核验曲目。为保护隐私，未保存外部链接。';
  handoffUI();banner.hidden=true;$('handoff').scrollIntoView({block:'center'});
 });
 banner.append(el('span','有一份待核验清单 · '+saved.rows.length+' 首'),resume,btn('忘记',()=>{sessionStorage.removeItem(resumeKey);banner.hidden=true}));
 banner.hidden=false;
}
resumePrompt();
