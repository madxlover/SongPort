'use strict';
const ShareText=(()=>{
 function extract(raw){
  const clean=raw.replace(/[\u200b-\u200d\ufeff]/g,'').replace(/&amp;/gi,'&').replace(/\\&/g,'&');
  const urls=clean.match(/https?:\/\/[^\s<>"“”‘’《》【】（）「」。，、；！【\]\u4e00-\u9fff]+/gi)||[];
  return Array.from(new Set(urls.map(u=>normalize(u.replace(/[).,;!?'"：:]+$/g,'').replace(/^http:/i,'https:')))))
 }
 function normalize(input){
  try{
   const u=new URL(input);
   if(u.username||u.password||u.port)return input;
   const q=u.searchParams;
   if(['h5app.kuwo.cn','bodian.kuwo.cn'].includes(u.hostname)&&u.pathname==='/m/bodian/collection.html'){
    const ids=['playlistId','playListId','pid'].flatMap(k=>q.getAll(k));
    if(ids.length===1&&/^[1-9][0-9]*$/.test(ids[0]))return 'https://h5app.kuwo.cn/m/bodian/collection.html?playlistId='+ids[0];
   }
   if(/^(m2|m3ws|m|www|activity)\.kugou\.com$/.test(u.hostname)&&['/share/zlist.html','/share/index.html'].includes(u.pathname)&&q.getAll('specialid').length===1&&/^[1-9][0-9]*$/.test(q.get('specialid')))return 'https://www.kugou.com/yy/special/single/'+q.get('specialid')+'.html';
   if(['163cn.tv','163cn.com','qishui.douyin.com','t.kuwo.cn'].includes(u.hostname)){u.search='';return u.href}
   for(const key of [...q.keys()])if(/^(userid|creatorid|uid|uct2|sec_sharer_id|shareuid|adtag|sharer|hosteuin|from)$/i.test(key))q.delete(key);
   return u.href
  }catch{return input}
 }
 function provider(link){
  try{
   const host=new URL(link).hostname;
   for(const [pattern,name] of [
    [/(^|\.)music\.163\.com$|^163cn\.(tv|com)$/,'网易云音乐'],
    [/(^|\.)y\.qq\.com$/,'QQ 音乐'],
    [/^(music|qishui)\.douyin\.com$/,'汽水音乐'],
    [/^(h5app|bodian)\.kuwo\.cn$/,'波点音乐'],
    [/(^|\.)kuwo\.cn$/,'酷我音乐'],
    [/(^|\.)kugou\.com$/,'酷狗音乐'],
    [/(^|\.)migu\.cn$/,'咪咕音乐']
   ])if(pattern.test(host))return name;
  }catch{}
  return '未识别平台'
 }
 function isShort(link){
  try{
   const u=new URL(link);
   return ['163cn.tv','163cn.com','c6.y.qq.com','qishui.douyin.com','t.kuwo.cn'].includes(u.hostname);
  }catch{return false}
 }
 return {extract,provider,isShort}
})();
if(typeof module!=='undefined')module.exports=ShareText;

const chipColors={
 '网易云音乐':['#ef4146','◎'],
 'QQ 音乐':['#16b776','♫'],
 '咪咕音乐':['#eb487c','M'],
 '波点音乐':['#111e27','∿'],
 '酷我音乐':['#ffad11','酷'],
 '酷狗音乐':['#198dee','K'],
 '汽水音乐':['#2a243d','♪'],
 '未识别平台':['#9a5108','!']
};

function showDetected(){
 const field=document.getElementById('link');
 const status=document.getElementById('detected');
 const chips=document.getElementById('detectedChips');
 if(!field||!status)return;
 const txt=field.value;
 const urls=ShareText.extract(txt);
 if(chips){
  chips.replaceChildren();
  urls.slice(0,12).forEach(url=>{
   const name=ShareText.provider(url);
   const short=ShareText.isShort(url);
   const unknown=name==='未识别平台';
   const [bg,mark]=chipColors[name]||chipColors['未识别平台'];
   const chip=document.createElement('span');
   chip.className='url-chip'+(unknown?' is-unknown':short?' is-short':'');
   const dot=document.createElement('span');
   dot.className='plat-dot';dot.style.backgroundColor=bg;dot.textContent=mark;
   const label=document.createElement('span');
   label.className='chip-text';
   label.textContent=name+(short?' · 短链自动展开':'');
   label.title=url;
   const rm=document.createElement('button');
   rm.type='button';rm.textContent='×';rm.setAttribute('aria-label','移除链接 '+name);
   rm.onclick=()=>{
    const remaining=urls.filter(u=>u!==url);
    field.value=remaining.join('\n');
    showDetected();
   };
   chip.append(dot,label,rm);
   chips.append(chip);
  });
 }
 if(!txt.trim()){
  status.textContent='';status.classList.remove('is-warn');return;
 }
 if(!urls.length){
  status.textContent='未发现链接，请从音乐 App 歌单分享菜单复制，或直接拖入本地文件';
  status.classList.add('is-warn');return;
 }
 const unknownCount=urls.filter(u=>ShareText.provider(u)==='未识别平台').length;
 const providers=Array.from(new Set(urls.map(ShareText.provider)));
 status.classList.toggle('is-warn',unknownCount>0||urls.length>12);
 status.textContent=urls.length>12
  ?'已识别 '+urls.length+' 个链接，单次最多支持 12 个，请精简后再解析'
  :'识别到 '+urls.length+' 个链接 · '+providers.join('、')+(unknownCount?'（含未识别域名，解析可能失败）':'');
}

if(typeof document!=='undefined'){
 const field=document.getElementById('link');
 if(field){
  field.addEventListener('input',showDetected);
  document.getElementById('paste')?.addEventListener('click',async()=>{
   try{
    const text=await navigator.clipboard.readText();
    if(!ShareText.extract(text).length)throw Error();
    field.value=(field.value.trim()?field.value.trim()+'\n':'')+text;
    showDetected();
   }catch{
    field.focus();
    const status=document.getElementById('detected');
    if(status){status.textContent='请长按输入框，选择「粘贴」';status.classList.add('is-warn')}
   }
  });
 }
}
