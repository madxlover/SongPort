'use strict';
const ShareText=(()=>{
 function extract(raw){
  const clean=raw.replace(/[\u200b-\u200d\ufeff]/g,'').replace(/&amp;/gi,'&').replace(/\\&/g,'&');
  const urls=clean.match(/(?:https?:\/\/|qqmusic:\/\/)[^\s<>"“”‘’《》【】（）「」。，、；！【\]\u4e00-\u9fff]+/gi)||[];
  return Array.from(new Set(urls.map(u=>normalize(u.replace(/[).,;!?'"：:]+$/g,'').replace(/^http:/i,'https:')))))
 }
 function normalize(input){
  try{
   if(/^qqmusic:\/\//i.test(input))return input;
   const u=new URL(input);
   if(u.username||u.password||u.port)return input;
   const q=u.searchParams;
   if(['h5app.kuwo.cn','bodian.kuwo.cn'].includes(u.hostname)&&u.pathname==='/m/bodian/collection.html'){
    const ids=['playlistId','playListId','pid'].flatMap(k=>q.getAll(k));
    if(ids.length===1&&/^[1-9][0-9]*$/.test(ids[0]))return 'https://h5app.kuwo.cn/m/bodian/collection.html?playlistId='+ids[0];
   }
   if(/^(m2|m3ws|m|www|activity)\.kugou\.com$/.test(u.hostname)&&['/share/zlist.html','/share/index.html'].includes(u.pathname)&&q.getAll('specialid').length===1&&/^[1-9][0-9]*$/.test(q.get('specialid')))return 'https://www.kugou.com/yy/special/single/'+q.get('specialid')+'.html';
   if(['163cn.tv','163cn.com','qishui.douyin.com','t.kuwo.cn'].includes(u.hostname)){u.search='';return u.href}
   for(const key of [...q.keys()])if(/^(userid|creatorid|uid|uct2|sec_sharer_id|shareuid|adtag|sharer|hosteuin|from|redirect_from|appshare|_wv|appversion|openinqqmusic|g_f)$/i.test(key))q.delete(key);
   return u.href
  }catch{return input}
 }
 function provider(link){
  try{
   const u=new URL(link),host=u.hostname.toLowerCase();
   if(u.protocol==='qqmusic:'&&host==='qq.com')return 'QQ 音乐';
   if(host==='a.app.qq.com'&&/com\.tencent\.qqmusic|qqmusic/i.test(link))return 'QQ 音乐';
   if(host==='apps.apple.com'&&u.pathname.includes('414603431'))return 'QQ 音乐';
   for(const [pattern,name] of [
    [/(^|\.)music\.163\.com$|^163cn\.(tv|com)$/,'网易云音乐'],
    [/(^|\.)(y|music)\.qq\.com$/,'QQ 音乐'],
    [/^(music|qishui)\.douyin\.com$/,'汽水音乐'],
    [/^(h5app|bodian)\.kuwo\.cn$/,'波点音乐'],
    [/(^|\.)kuwo\.cn$/,'酷我音乐'],
    [/(^|\.)kugou\.com$/,'酷狗音乐'],
    [/(^|\.)migu\.cn$/,'咪咕音乐']
   ])if(pattern.test(host))return name;
  }catch{}
  return '未识别平台'
 }
 function hasQQPlaylistHint(val,depth=0){
  if(!val||depth>2)return false;
  let text=String(val);
  try{text=decodeURIComponent(text)}catch{}
  if(/(?:disstid|dissid|playlistid|playlist_id|tid)=[1-9][0-9]*/i.test(text))return true;
  if(/\/(?:n\/(?:ryqq(?:_v2)?|yqq)\/playlist\/[1-9][0-9]*|details\/(?:playlist|taoge)\.html)/i.test(text)&&/[?&]id=[1-9][0-9]*/i.test(text))return true;
  if(/(?:ui\/gedan|media\/playsonglist|ui\/playlist)/i.test(text)&&/[?&]id=[1-9][0-9]*/i.test(text))return true;
  if(/"(?:disstid|dissid|playlistId|playlist_id|tid)"\s*:\s*"?[1-9][0-9]*/i.test(text))return true;
  if(/(?:ui\/gedan|media\/playsonglist|ui\/playlist)/i.test(text)&&/"id"\s*:\s*"?[1-9][0-9]*/i.test(text))return true;
  if(depth<2){
   try{
    const u=new URL(text);
    for(const k of ['scheme','android_schema','ios_scheme','source','url','surl','redirect','redirect_url','target_url','p']){
     for(const v of u.searchParams.getAll(k))if(hasQQPlaylistHint(v,depth+1))return true;
    }
   }catch{}
  }
  return false
 }
 function isQQDownload(link){
  try{
   const u=new URL(link),host=u.hostname.toLowerCase(),path=u.pathname.toLowerCase();
   const isStore=(host==='a.app.qq.com'&&/com\.tencent\.qqmusic|qqmusic/i.test(link))||(host==='apps.apple.com'&&path.includes('414603431'));
   const isLanding=(host==='music.qq.com'&&(/\/unilink\//.test(path)||/\/download/.test(path)))||
    (/(^|\.)y\.qq\.com$/.test(host)&&(/\/download/.test(path)||path.startsWith('/m/client/intro')));
   if(!isStore&&!isLanding)return false;
   if(host==='apps.apple.com')return true;
   const q=u.searchParams;
   for(const k of ['disstid','dissid','playlistId','playlist_id','tid']){
    if(q.getAll(k).some(v=>/^[1-9][0-9]*$/.test(v)))return false;
   }
   const ids=q.getAll('id');
   if(ids.length===1&&/^[1-9][0-9]*$/.test(ids[0])&&ids[0]!=='414603431')return false;
   for(const k of ['scheme','android_schema','ios_scheme','source','url','surl','redirect','redirect_url','target_url','p']){
    if(q.getAll(k).some(v=>hasQQPlaylistHint(v)))return false;
   }
   return true
  }catch{return false}
 }
 function extractId(raw){
  if(extract(raw).length)return null;
  const s=String(raw||'').trim();
  return /^[1-9][0-9]{4,19}$/.test(s)?s:null;
 }
 const GENERIC_NAMES=new Set(['QQ音乐','网易云音乐','汽水音乐','酷狗音乐','酷我音乐','咪咕音乐','波点音乐','歌单','我的歌单']);
 function extractTitle(raw){
  const text=String(raw||'');
  const m=text.match(/《([^《》\r\n]{1,60})》/)||text.match(/「([^「」\r\n]{1,60})」/);
  if(!m)return null;
  const title=m[1].trim();
  if(!title||GENERIC_NAMES.has(title))return null;
  return title;
 }
 function parseDuetInvite(search){
  try{
   const val=new URLSearchParams(search||'').get('duet')||'';
   const m=val.match(/^(netease|qq|migu|bodian|kuwo|kugou|qishui):([1-9][0-9]{0,19})$/);
   return m?{platform:m[1],id:m[2]}:null;
  }catch{return null}
 }
 return {extract,provider,isQQDownload,extractId,extractTitle,parseDuetInvite}
})();
if(typeof module!=='undefined')module.exports=ShareText;
function showDetected(){
 const txt=document.getElementById('link').value;
 const urls=ShareText.extract(txt);
 const tip=document.getElementById('detected');
 const smart=document.getElementById('smartHint');
 if(smart)smart.replaceChildren();
 const mkBtn=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b};
 const addTitleFallback=()=>{
  if(!smart)return;
  const title=ShareText.extractTitle(txt);
  if(title)smart.append(mkBtn('直接搜 QQ 公开歌单「'+title+'」→',()=>{window.searchQQInline&&window.searchQQInline(title)}));
 };
 tip.classList.add('bad');
 if(urls.some(ShareText.isQQDownload)){
  tip.textContent='这是 QQ 音乐自动跳去下载 App 后的页面链接，歌单编号已丢失。请直接粘贴 App 复制的分享文字，或切到「搜 QQ 歌单」按名字导入。';
  addTitleFallback();return
 }
 if(urls.some(link=>!/^qqmusic:\/\//i.test(link)&&!/\/unilink\/download/i.test(link)&&/\/(?:song|songdetail|album|albumdetail|track)(?:[/?#.]|$)/i.test(link))){
  tip.textContent='这是单曲或专辑链接。请回到有整份歌曲列表的歌单页，再点分享。';return
 }
 if(urls.some(link=>ShareText.provider(link)==='未识别平台')){
  tip.textContent='包含不支持的网址。请用网易云、QQ 音乐等支持平台的歌单链接，或选文件导入。';return
 }
 if(!urls.length){
  const pid=ShareText.extractId(txt);
  if(pid){
   tip.classList.remove('bad');
   tip.textContent='识别到纯数字编号 '+pid+'，请选择平台直接导入：';
   if(smart){
    const go=url=>{
     document.getElementById('link').value=url;
     showDetected();
     window.importLink&&window.importLink();
    };
    smart.append(
     mkBtn('按 QQ 歌单导入',()=>go('https://y.qq.com/n/ryqq/playlist/'+pid)),
     mkBtn('按网易云歌单导入',()=>go('https://music.163.com/playlist?id='+pid))
    );
   }
   return
  }
  tip.classList.toggle('bad',!!txt.trim());
  tip.textContent=!txt.trim()?'':'未发现链接，请从歌单分享菜单复制，或切到「搜 QQ 歌单」';
  addTitleFallback();
  return
 }
 tip.classList.remove('bad');
 tip.textContent='识别到 '+urls.length+' 个链接 · '+Array.from(new Set(urls.map(ShareText.provider))).join('、');
}
if(typeof document!=='undefined'){
 const field=document.getElementById('link');
 field.addEventListener('input',showDetected);
 document.getElementById('paste').onclick=async()=>{
  try{
   const text=await navigator.clipboard.readText();
   if(!ShareText.extract(text).length)throw Error();
   field.value=(field.value.trim()?field.value.trim()+'\n':'')+text;
   showDetected();
  }catch{
   field.focus();document.getElementById('detected').textContent='请长按输入框，选择「粘贴」';
  }
 }
}
