'use strict';
function saveText(name,text){
 const link=el('a');
 link.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
 link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
function handoffUI(){
 const qq=$('target').value==='qq';
 $('direction').textContent='转到 '+current.targetPlatform;
 $('findLists').hidden=!qq||$('fromList').value==='-1'||library[+$('fromList').value]?.platform==='file';
 $('guide').textContent=qq?'手机 QQ 音乐 → 我的 → 导入外部歌单 → 链接 / 文字。粘贴后核对识别结果，选择新建歌单。实际入口随客户端版本变化。':'复制曲目，按目标 App 支持的方式导入或逐曲添加。没有账号写入权限。';
 $('outcome').replaceChildren();
 $('prepare').disabled=!Bridge.lines(current.tracks).length;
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
 const input=el('input');input.placeholder='目标歌单完整链接';input.className='dest';
 const file=el('input');file.type='file';file.accept='.txt,.csv,.json,.xlsx';file.className='dest';
 const msg=el('small'),box=$('content');
 const go=btn('开始核对',async()=>{
  go.disabled=true;msg.textContent='正在核对…';
  try{
   const url=input.value.trim();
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
   const result=Bridge.audit(expected,data.tracks);
   dialog.close();displayAudit(data,result)
  }catch(e){msg.textContent=e.message}
  finally{go.disabled=false}
 });
 box.append(input,file,go,msg)
};
function displayAudit(data,{matched,extra,hits}){
 const area=$('outcome'),partial=data.status==='preview-only'||routePreview.length;
 const skipped=i=>plan[i-1].status==='skip';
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
