'use strict';
function saveText(name,text){
 const link=el('a');
 link.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
 link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}

// ===== 3-Step Transfer Wizard Controller =====
const resumeKey='songport:pending:1';
let flow=null,transferStep=1,handoffChannel='online',verifyMode='url';
let copiedTextBatches=new Set(),openTextBatches=new Set();
let auditState=null,auditFilter='all',auditChecked=new Map();

function setTransferStep(n){
 transferStep=n;
 [1,2,3].forEach(i=>{
  $('step'+i+'View').hidden=i!==n;
  const li=$('steps').querySelector('button[data-step="'+i+'"]').parentElement;
  li.className=i<n?'done':i===n?'active':'';
  const num=li.querySelector('.step-num');
  if(num)num.textContent=i<n?'✓':String(i);
  if(i===n)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
 });
 $('stepSep1').classList.toggle('done',n>1);
 $('stepSep2').classList.toggle('done',n>2);
 if(n===3)syncVerifyScope();
}
window.setTransferStep=setTransferStep;

for(const b of $('steps').querySelectorAll('[data-step]')){
 b.onclick=()=>setTransferStep(Number(b.dataset.step));
}
$('toStep2').onclick=()=>{setTransferStep(2);$('steps').scrollIntoView({behavior:'smooth'})};
$('backStep1').onclick=()=>{setTransferStep(1);$('steps').scrollIntoView({behavior:'smooth'})};
$('toStep3').onclick=$('jumpCheck').onclick=()=>{setTransferStep(3);$('steps').scrollIntoView({behavior:'smooth'})};
$('backStep2').onclick=()=>{setTransferStep(2);$('steps').scrollIntoView({behavior:'smooth'})};

// ===== Channel Switcher (Step 2) =====
function setHandoffChannel(ch){
 const id=$('target').value;
 const onlineSupported=['qq','netease','apple','spotify'].includes(id);
 if(ch==='online'&&!onlineSupported)ch='text';
 handoffChannel=ch;
 if(window.appleReset&&ch!=='apPreview'&&ch!=='apDirect')window.appleReset();
 for(const b of $('channelTabs').querySelectorAll('[data-ch]')){
  b.setAttribute('aria-pressed',String(b.dataset.ch===ch));
 }
 $('fast').hidden=ch!=='online';
 $('textPanel').hidden=ch!=='text';
 $('apBody').hidden=ch!=='apPreview'&&ch!=='apDirect';
 if(ch==='apPreview'&&window.openApplePreview)window.openApplePreview();
 if(ch==='apDirect'&&window.openAppleDirect)window.openAppleDirect();
 if(ch==='text')renderTextBatches();
 if(ch==='online'&&flow)paintFlow();
}
window.setHandoffChannel=setHandoffChannel;

for(const b of $('channelTabs').querySelectorAll('[data-ch]')){
 b.onclick=()=>{if(!b.disabled)setHandoffChannel(b.dataset.ch)};
}

// ===== QQ Reference Discovery =====
$('findLists').onclick=()=>{
 const source=library[+$('fromList').value];
 if(!source)return;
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
    $('fromList').value=String(prev);$('target').value='qq';chooseCatalog(index);
    precheckEnabled=true;syncPrecheckUI();setView('transfer');setTransferStep(1);
   },'list-item'));
  }catch(e){search.disabled=false;search.textContent=e.message+' · 重试'}
 },'btn primary btn-sm');
 box.append(search);
};

// ===== Local Text Batches (In-Page with Platform Cheat Sheet & Copied Tracking) =====
const textAppGuides={
 qq:['QQ 音乐手机导入 3 步小抄','① 复制下方批次文本 → ② 打开手机 QQ 音乐「我的」→「导入外部歌单」→「文字导入」→ ③ 粘贴并确认新建歌单。'],
 netease:['网易云音乐手机导入 3 步小抄','① 复制下方批次文本 → ② 打开网易云音乐「我的」→ 歌单区右上角「···」→「导入外部歌单」→「文字导入」→ ③ 粘贴并确认。'],
 apple:['Apple Music 提示','Apple Music 手机端暂不支持直接粘贴文字建单，推荐点击上方「⚡ Soundiiz 免复制」或「 Apple 官方直连」。'],
 spotify:['Spotify 提示','Spotify 客户端不支持直接粘贴纯文本，推荐点击上方「⚡ Soundiiz 免复制」自动导入。']
};
function renderTextBatches(){
 const targetId=$('target').value;
 const [gTitle,gDesc]=textAppGuides[targetId]||['目标 App 导入通用小抄','① 复制下方批次文本 → ② 打开目标 App 的「导入外部歌单 / 文字导入」入口 → ③ 粘贴并核对识别结果（若不支持粘贴，可下载 TXT 备份）。'];
 const gBox=$('textPlatformGuide');
 gBox.replaceChildren(el('strong',gTitle+'：'),gDesc);
 const rows=flow?.rows||[];
 const chunks=Bridge.batches(rows);
 const listBox=$('textBatchList');listBox.replaceChildren();
 const copiedN=chunks.filter((_,i)=>copiedTextBatches.has(i)).length;
 $('textCopySummary').textContent=chunks.length
  ?'每批最多 100 首（约 3500 字），已复制 '+copiedN+' / '+chunks.length+' 批'
  :'暂无可导出的曲目';
 const nextIdx=chunks.findIndex((_,i)=>!copiedTextBatches.has(i));
 $('copyNextBatch').disabled=nextIdx<0||!chunks.length;
 $('copyNextBatch').textContent=nextIdx>=0?'📋 一键复制下一批（第 '+(nextIdx+1)+' 批）':'✓ 全部 '+chunks.length+' 批均已复制';
 $('downloadAllText').disabled=!chunks.length;

 chunks.forEach((text,i)=>{
  const linesCount=text.split('\n').length;
  const copied=copiedTextBatches.has(i);
  const isOpen=openTextBatches.has(i);
  const card=el('div','','batch-card'+(copied?' is-done':''));
  const top=el('div','','batch-top');
  const left=el('div');
  left.append(el('strong','第 '+(i+1)+' / '+chunks.length+' 批 · '+linesCount+' 首'),
   el('span',copied?'✓ 已复制':'未复制','badge '+(copied?'b-success':'b-neutral')));
  const actions=el('div','','batch-actions');
  actions.append(
   btn(isOpen?'收起预览 ▲':'预览文本 ▼',()=>{
    if(isOpen)openTextBatches.delete(i);else openTextBatches.add(i);renderTextBatches();
   },'btn btn-ghost btn-xs'),
   btn(copied?'再次复制':'📋 复制本批',async()=>{
    try{
     await navigator.clipboard.writeText(text);
     copiedTextBatches.add(i);renderTextBatches();
     notify('已复制第 '+(i+1)+' 批（'+linesCount+' 首）');
    }catch{
     openTextBatches.add(i);renderTextBatches();
     notify('请手动展开并复制本批内容');
    }
   },'btn btn-sm '+(copied?'btn-secondary':'primary')),
   btn('↓ TXT',()=>saveText('SongPort-'+(i+1)+'.txt',text),'btn btn-secondary btn-sm')
  );
  top.append(left,actions);card.append(top);
  if(isOpen)card.append(el('pre',text,'text-preview'));
  listBox.append(card);
 });
}
$('copyNextBatch').onclick=async()=>{
 const chunks=Bridge.batches(flow?.rows||[]);
 const nextIdx=chunks.findIndex((_,i)=>!copiedTextBatches.has(i));
 if(nextIdx<0)return;
 try{
  await navigator.clipboard.writeText(chunks[nextIdx]);
  copiedTextBatches.add(nextIdx);renderTextBatches();
  notify('已复制第 '+(nextIdx+1)+' 批');
 }catch{notify('复制受限，请展开该批手动复制')}
};
$('downloadAllText').onclick=()=>{
 const chunks=Bridge.batches(flow?.rows||[]);
 if(!chunks.length)return;
 saveText('SongPort-全部文本.txt',chunks.join('\r\n'));
 notify('已下载完整导入文本');
};

// ===== Step 3: Mutually Exclusive Verification & Side-by-Side Audit Diff =====
function setVerifyMode(mode){
 verifyMode=mode;
 $('vmUrlBtn').setAttribute('aria-pressed',String(mode==='url'));
 $('vmFileBtn').setAttribute('aria-pressed',String(mode==='file'));
 $('vmUrl').hidden=mode!=='url';
 $('verifyUrlTip').hidden=mode!=='url';
 $('vmFile').hidden=mode!=='file';
 $('verifyMsg').textContent='';
}
$('vmUrlBtn').onclick=()=>setVerifyMode('url');
$('vmFileBtn').onclick=()=>setVerifyMode('file');

function syncVerifyScope(){
 const expected=plan.map(x=>x.target||x.source);
 const scope=$('verifyScope');scope.replaceChildren();
 scope.add(new Option('全部来源 · '+expected.length+' 首','all'));
 if(flow?.rows.length&&flow.rows.length>200){
  const n=flow.part;
  const rows=flow.rows.slice(200*n,200*n+200);
  scope.add(new Option('仅核验第 '+(n+1)+' 批 · '+rows.length+' 首','part'));
  if(flow.opened.includes(n))scope.value='part';
 }else if(flow?.rows.length){
  scope.add(new Option('仅本批 · '+flow.rows.length+' 首','part'));
  if(flow.opened.includes(flow.part))scope.value='part';
 }
}

async function runVerification(mode){
 const target=$('target').value;
 const expected=plan.map(x=>x.target||x.source);
 const msg=$('verifyMsg');
 const trigger=$(mode==='url'?'runVerifyUrl':'runVerifyFile');
 trigger.disabled=true;msg.textContent='正在读取并逐首核验…';
 try{
  let data;
  if(mode==='url'){
   const raw=$('verifyUrl').value.trim();
   const url=ShareText.extract(raw)[0]||raw;
   if(!url)throw Error('请先粘贴目标歌单的分享文字或完整链接');
   const {job}=await (await post('/resolve',{url})).json();
   for(;;){
    const response=await fetch('/jobs/'+job);
    data=await response.json();
    if(!response.ok)throw Error(data.error||'读取失败');
    if(response.status===200)break;
    await new Promise(done=>setTimeout(done,1200));
   }
   if(data.platform!==target&&target!=='other')throw Error('链接与所选目标平台不符');
  }else{
   const f=$('verifyFile').files[0];
   if(!f)throw Error('请先选择目标端导出的歌单文件');
   data=await SongFiles.read(f);
  }
  const partial=$('verifyScope').value==='part';
  const result=Bridge.audit(partial?flow.rows.slice(200*flow.part,200*flow.part+200):expected,data.tracks);
  result.partial=partial;
  msg.textContent='';
  displayAudit(data,result);
  finishCheck(result);
 }catch(e){msg.textContent=e.message}
 finally{trigger.disabled=false}
}
$('runVerifyUrl').onclick=()=>runVerification('url');
$('runVerifyFile').onclick=()=>runVerification('file');

function displayAudit(data,result){
 const {matched,extra,hits,partial:batchOnly}=result;
 const partial=data.status==='preview-only'||routePreview.length;
 const skipped=i=>!batchOnly&&plan[i-1]?.status==='skip';
 const scope=partial?'部分预览':'所提供清单';
 const output=[['源序','预期歌名','预期歌手','预期秒数','目标序','目标歌名','目标歌手','目标秒数','状态','原因','相对次序','主动跳过','覆盖范围']];
 for(const row of matched){
  const c=row.hit||row.alternative,t=c?.track;
  output.push([row.no,row.source.title,row.source.artist,row.source.seconds||'',t?t.slot+1:'',t?.title||'',t?.artist||'',t?.seconds||'',row.status,c?.reason||'无候选',row.moved?'逆序':'',skipped(row.no)?'是':'',scope]);
 }
 extra.forEach(t=>output.push(['','','','',t.position,t.title,t.artist,t.seconds||'','目标未配对','','','',scope]));

 auditChecked.clear();
 const rows=[];
 for(const row of matched){
  const isSkip=skipped(row.no);
  const kind=row.hit?'hit':isSkip?'skip':row.alternative?'review':'miss';
  const fixable=!row.hit&&!isSkip;
  if(kind==='miss')auditChecked.set(row.no,row.source);
  rows.push({row,kind,fixable,isSkip});
 }
 extra.forEach(t=>rows.push({extra:t,kind:'extra',fixable:false}));

 auditState={data,result,scope,output,rows,hits,matchedCount:matched.length,extraCount:extra.length,movedCount:matched.filter(x=>x.moved).length};
 auditFilter='all';
 renderAuditDashboard();
}

function renderAuditDashboard(){
 const area=$('outcome');area.replaceChildren();
 $('verifyGuide').hidden=!!auditState;
 if(!auditState)return;
 const {data,scope,output,rows,hits,matchedCount,extraCount,movedCount}=auditState;

 const top=el('div','','bar');
 const titleWrap=el('div');
 titleWrap.append(
  el('strong',scope+' · '+data.name+' · 来源 '+matchedCount+' / 目标 '+data.tracks.length),
  el('small','匹配 '+hits+' 首，待复核 '+rows.filter(r=>r.kind==='review').length+' 首，疑似缺失 '+rows.filter(r=>r.kind==='miss').length+' 首，逆序 '+movedCount+' 处，目标未配对 '+extraCount+' 首。')
 );
 const csvBtn=btn('↓ 下载逐首核验 CSV',()=>saveText('SongPort-目标核验.csv','\uFEFF'+output.map(r=>r.map(csvQuote).join(',')).join('\r\n')),'btn btn-secondary btn-sm');
 top.append(titleWrap,csvBtn);
 area.append(top);

 const kpis=el('div','','audit-kpis');
 const kpiDefs=[
  ['all','全部核验行',rows.length,''],
  ['hit','✓ 精确匹配',rows.filter(r=>r.kind==='hit').length,'k-success'],
  ['review','⚠ 待复核（版本/时长）',rows.filter(r=>r.kind==='review').length,'k-warn'],
  ['miss','✕ 疑似缺失 & 多余',rows.filter(r=>r.kind==='miss'||r.kind==='extra').length,'k-danger']
 ];
 for(const [key,label,n,cls] of kpiDefs){
  const k=btn('',()=>{auditFilter=key;renderAuditDashboard()},'kpi-btn '+cls);
  k.setAttribute('aria-pressed',String(auditFilter===key));
  k.append(el('small',label),el('strong',String(n)));
  kpis.append(k);
 }
 area.append(kpis);

 const filtered=rows.filter(r=>{
  if(auditFilter==='all')return true;
  if(auditFilter==='miss')return r.kind==='miss'||r.kind==='extra';
  return r.kind===auditFilter;
 });
 const table=el('div','','diff-table');
 const head=el('div','','diff-head');
 head.append(el('span',''),el('span','源歌单预期'),el('span','核验状态与原因'),el('span','目标歌单实际'));
 table.append(head);

 for(const item of filtered.slice(0,200)){
  const line=el('div','','diff-row');
  const cbWrap=el('div');
  if(item.fixable){
   const cb=el('input');cb.type='checkbox';cb.checked=auditChecked.has(item.row.no);
   cb.setAttribute('aria-label','勾选补单 '+item.row.source.title);
   cb.onchange=()=>{
    if(cb.checked)auditChecked.set(item.row.no,item.row.source);
    else auditChecked.delete(item.row.no);
    renderAuditFixBar();
   };
   cbWrap.append(cb);
  }
  if(item.extra){
   const t=item.extra;
   line.append(cbWrap,el('div','— 源歌单无此曲','s1-sub'),
    el('div','','d-status'),
    el('div','#'+t.position+' '+t.title+' · '+t.artist+' ('+duration(t.seconds)+')','d-target'));
   line.children[2].append(el('span','目标未配对','badge b-neutral'));
  }else{
   const r=item.row,c=r.hit||r.alternative,t=c?.track;
   const srcDiv=el('div');
   srcDiv.append(el('div','#'+r.no+' '+r.source.title+' · '+r.source.artist,'s1-title'),
    el('div','原时长 '+duration(r.source.seconds),'s1-sub'));
   const stDiv=el('div','','d-status');
   const stLabel=item.isSkip?'⊘ 已主动跳过':r.hit?(r.moved?'✓ 匹配 · ⇄ 逆序':'✓ '+r.status):r.alternative?'⚠ 待复核 · '+c.reason:'✕ 疑似缺失';
   const stCls=item.isSkip?'b-neutral':r.hit?(r.moved?'b-info':'b-success'):r.alternative?'b-warn':'b-danger';
   stDiv.append(el('span',stLabel,'badge '+stCls));
   const tgtDiv=el('div',t?'#'+(t.slot+1)+' '+t.title+' · '+t.artist+' ('+duration(t.seconds)+')':'— 目标清单未找到同名候选','d-target');
   line.append(cbWrap,srcDiv,stDiv,tgtDiv);
  }
  table.append(line);
 }
 if(filtered.length>200){
  table.append(el('div','当前预览前 200 条，完整逐首对照请点击上方下载 CSV 核验报告。','diff-row'));
 }
 area.append(table);

 const fixBar=el('div','','sticky-fix-bar');fixBar.id='auditFixBar';
 area.append(fixBar);
 renderAuditFixBar();
}

function renderAuditFixBar(){
 const bar=$('auditFixBar');if(!bar||!auditState)return;
 const fixableMissing=auditState.rows.filter(r=>r.kind==='miss'&&r.fixable);
 const selectedList=[...auditChecked].sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
 bar.hidden=!selectedList.length&&!fixableMissing.length;
 bar.replaceChildren();
 const left=el('div','','batch-actions');
 left.append(el('span','已勾选 '+selectedList.length+' 首补单曲目'),
  btn('全选疑似缺失（'+fixableMissing.length+'）',()=>{
   fixableMissing.forEach(r=>auditChecked.set(r.row.no,r.row.source));renderAuditDashboard();
  },'btn btn-xs btn-dim'));
 const right=el('div','','batch-actions');
 const copyFix=btn('📋 复制补单文本',async()=>{
  const chunks=Bridge.batches(selectedList);
  try{await navigator.clipboard.writeText(chunks.join('\r\n'));notify('已复制 '+selectedList.length+' 首补单文本')}
  catch{modal('补单文本',chunks.join('\r\n'))}
 },'btn btn-sm btn-light');
 copyFix.disabled=!selectedList.length;
 const resendFix=btn('⚡ 载入 Step 2 补发 →',()=>{
  flow={...flow,rows:selectedList,opened:[],links:[],part:0,checked:'',message:'已切换为 '+selectedList.length+' 首补单清单。'};
  copiedTextBatches.clear();openTextBatches.clear();
  setTransferStep(2);paintFlow();renderTextBatches();
  notify('已载入 '+selectedList.length+' 首补单清单');
 },'btn primary btn-sm');
 resendFix.disabled=!selectedList.length;
 right.append(copyFix,resendFix);
 bar.append(left,right);
}

// ===== Soundiiz Session State & Checkpoint Recovery =====
function flowReset(){
 if(window.appleReset)window.appleReset();
 flow=null;auditState=null;auditChecked.clear();
 copiedTextBatches.clear();openTextBatches.clear();
 $('agree').checked=false;
 $('outcome').replaceChildren();
 $('verifyGuide').hidden=false;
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

function checkpoint(task){
 if(task!==flow)return;
 const rows=task.rows.map(({title,artist,album,seconds,position})=>({title,artist,album,seconds,position}));
 const snapshot={target:task.target,title:task.title,rows,opened:task.opened,
  expires:task.expires,part:task.part,preview:task.preview};
 try{
  sessionStorage.removeItem(resumeKey);
  sessionStorage.setItem(resumeKey,JSON.stringify(snapshot));
  return true;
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
 $('findLists').hidden=id!=='qq'||!src||src.platform==='file';
 $('apTransfer').disabled=!online;
 $('apPreview').hidden=id!=='apple';
 $('apDirect').hidden=id!=='apple';
 $('direction').textContent=online?'迁移到 '+current.targetPlatform:'文本交接到 '+current.targetPlatform;
 const partCount=Math.ceil(rows.length/200);
 $('handoffCount').textContent=rows.length+' / '+plan.length+' 首'+(partCount>1?' · 分 '+partCount+' 批':'');
 $('warningRoute').textContent=[
  routePreview.length?'来源或参考含预览歌单，清单可能不完整。':'',
  rows.length!==plan.length?'本次交接已排除 '+(plan.length-rows.length)+' 个空位或跳过项。':'',
  !online?'此目标平台不支持 Soundiiz 在线交接，将在下一步默认使用纯本地文本分批。':''
 ].filter(Boolean).join(' ');

 // Build hidden/accessible #split select + visual Batch Task Cards
 $('split').replaceChildren();
 if(partCount>1){
  const picker=el('select');picker.setAttribute('aria-label','选择迁移批次');
  for(let i=0;i<partCount;i++)
   picker.add(new Option('第 '+(i+1)+' 批 · '+(i*200+1)+'–'+Math.min(rows.length,(i+1)*200)+' 首'+(flow.opened.includes(i)?' · 已打开':''),i));
  picker.selectedIndex=flow.part;
  picker.onchange=()=>{flow.part=picker.selectedIndex;flow.message='';flow.checked='';$('agree').checked=false;paintFlow()};
  $('split').append(picker,el('small','每批最多 200 首，多批需分别确认，不能保证平台自动追加到同一歌单。'));
 }

 if(!online&&handoffChannel==='online')setHandoffChannel('text');
 else if(online&&(handoffChannel==='apPreview'||handoffChannel==='apDirect')&&id!=='apple')setHandoffChannel('online');
 else{paintFlow();if(handoffChannel==='text')renderTextBatches()}
 syncVerifyScope();
}

function paintFlow(){
 if(!flow)return;
 const task=flow,i=task.part;
 const link=task.links[i];
 if(link&&link.expiresAt*1000<=Date.now()){
  task.links[i]=null;$('agree').checked=false;
  task.message='链接已过期。若已导入可直接核验，未导入请重新确认。';
 }
 const valid=task.links[i]&&task.links[i].expiresAt*1000>Date.now();
 const opened=task.opened.includes(i);
 const title=$('transferName').value.trim();
 const batch=task.rows.slice(i*200,i*200+200);
 const locked=!!task.pending||task.links.some(Boolean)||task.opened.length>0;
 $('transferName').disabled=locked;
 $('nameLockHint').hidden=!locked;
 $('guide').textContent='将在独立新窗口打开 Soundiiz，授权确认后返回此页进入 Step 3 核验结果。';
 $('online').disabled=!!task.pending||!batch.length||!title||(!valid&&!$('agree').checked);
 const multi=task.rows.length>200;
 $('online').textContent=task.pending?'准备中…':valid?'继续在 Soundiiz 确认 ↗':multi?'发送第 '+(i+1)+' 批（'+batch.length+' 首）并打开授权页 ↗':'发送到 Soundiiz 并打开授权页（'+batch.length+' 首）↗';
 $('agree').disabled=!!task.pending||!!valid;
 $('split').querySelectorAll('select').forEach(s=>{s.disabled=!!task.pending;s.selectedIndex=i});
 $('flowState').textContent=task.message||(!valid&&!$('agree').checked?'⚠ 请先勾选上方数据传输确认以启用发送按钮':'');
 $('jumpCheck').hidden=!opened&&!valid;
 $('jumpCheck').textContent=task.rows.length>200?'核验第 '+(i+1)+' 批结果 →':'我已导入，去核验 →';

 // Visual Batch Task Cards (>200 tracks)
 const bGrid=$('onlineBatches');bGrid.replaceChildren();
 const partCount=Math.ceil(task.rows.length/200);
 if(partCount>1){
  for(let p=0;p<partCount;p++){
   const start=p*200+1,end=Math.min(task.rows.length,(p+1)*200);
   const isCur=p===i,isOpen=task.opened.includes(p);
   const card=el('div','','batch-card'+(isCur?' is-active':'')+(isOpen?' is-done':''));
   const top=el('div','','batch-top');
   const left=el('div');
   left.append(el('strong','批次 '+(p+1)+' · 第 '+start+'–'+end+' 首（'+(end-start+1)+' 首）'),
    el('span',isOpen?'已打开授权页':isCur?'当前待发送':'待发送','badge '+(isOpen?'b-info':isCur?'b-brand':'b-neutral')));
   const right=el('div','','batch-actions');
   if(!isCur){
    right.append(btn('切换到此批',()=>{
     task.part=p;task.message='';$('agree').checked=false;paintFlow();
    },'btn btn-secondary btn-xs'));
   }else if(isOpen){
    right.append(btn('去核验此批 →',()=>{setTransferStep(3)},'btn btn-soft btn-xs'));
   }
   top.append(left,right);card.append(top);bGrid.append(card);
  }
 }

 const card=$('returnCard');
 card.hidden=!(valid||opened||task.checked);
 card.replaceChildren();
 if(!card.hidden){
  const status=task.checked?'已核对本次清单':opened?'已打开授权页 · 等待核验':'链接已准备 · 待手动打开';
  card.append(el('strong',status),el('p',task.checked||
   'SongPort 不会收到外部写入回执。在 Soundiiz 确认完成后，请点击「去核验」用目标歌单链接或文件逐首检查，勿重复提交。'));
  if(valid){
   const a=el('a','手动打开 Soundiiz 授权页 ↗');a.href=task.links[i].shareUrl;a.target='_blank';a.rel='noopener noreferrer';
   a.onclick=()=>{openedPart(task,i);setTimeout(()=>{if(flow===task)paintFlow()},0)};
   card.append(a,el('small','临时链接有效至 '+new Date(task.links[i].expiresAt*1000).toLocaleString()));
  }
 }
}

function openedPart(task,i){
 if(task!==flow)return;
 $('resume').hidden=true;
 if(!task.opened.includes(i))task.opened.push(i);
 task.expires=Date.now()+86400000;
 task.message=checkpoint(task)?'进度已暂存在本标签页（不保存外部链接）。':'存储空间不足，请勿刷新此页。';
 const opt=$('split').querySelector('select')?.options[i];
 if(opt&&!opt.text.includes('已打开'))opt.text+=' · 已打开';
}

function finishCheck(result){
 if(!flow)return;
 flow.checked='匹配 '+result.hits+' / '+result.matched.length+' 首。详情见下方核验看板。';
 if(flow.rows.length<=200){try{sessionStorage.removeItem(resumeKey)}catch{}}
 paintFlow();
 $('outcome').scrollIntoView({behavior:'smooth'});
}

$('transferName').oninput=$('agree').onchange=paintFlow;
$('online').parentElement.addEventListener('click',e=>{
 if(e.target===$('jumpCheck'))return;
 if($('online').disabled&&!$('agree').checked){
  const box=$('consentBox');box.classList.remove('pulse');void box.offsetWidth;box.classList.add('pulse');
 }
});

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
   openedPart(task,i);
  }else task.message='窗口没有打开，请点下方链接继续，无需重新发送。';
 }catch(e){
  popup?.close();task.message=e.message||'暂时无法连接，请切换至「本地文本分批复制」。';
 }finally{
  task.pending=false;
  if(task===flow)paintFlow();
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
 const actions=el('div','','resume-actions');
 const resume=btn('恢复并核对',()=>{
  if(saved.expires<=Date.now()){purgeCheckpoint();return}
  if(busy||library.length){notify('请在空工作台恢复');return}
  const data={name:saved.title,platform:'file',tracks:saved.rows,count:saved.rows.length,
   status:saved.preview?'preview-only':'file'};
  add(data);resetView();$('target').value=saved.target;chooseCatalog(-1);setView('transfer');
  Object.assign(flow,{title:saved.title,opened:saved.opened,part:saved.part,expires:saved.expires});
  $('transferName').value=saved.title;
  flow.message='已恢复待核验曲目。为保护隐私，未保存外部链接。';
  handoffUI();setTransferStep(2);banner.hidden=true;
  $('steps').scrollIntoView({behavior:'smooth'});
 },'btn primary btn-sm');
 const forget=btn('忘记',()=>{sessionStorage.removeItem(resumeKey);banner.hidden=true},'btn btn-ghost btn-sm');
 actions.append(resume,forget);
 banner.replaceChildren(el('span','有一份待核验清单：「'+saved.title+'」· '+saved.rows.length+' 首'),actions);
 banner.hidden=false;
}
resumePrompt();
