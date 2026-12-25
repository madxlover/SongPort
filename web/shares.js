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
 return {extract,provider}
})();
if(typeof module!=='undefined')module.exports=ShareText;
function showDetected(){
 const txt=document.getElementById('link').value;
 const urls=ShareText.extract(txt);
 const tip=document.getElementById('detected');
 tip.classList.add('bad');
 if(urls.some(link=>/\/(?:song|songdetail|album|albumdetail|track)(?:[/?#.]|$)/i.test(link))){
  tip.textContent='这是单曲或专辑链接。请回到有整份歌曲列表的歌单页，再点分享。';return
 }
 if(urls.some(link=>ShareText.provider(link)==='未识别平台')){
  tip.textContent='包含不支持的网址。请用网易云、QQ 音乐等支持平台的歌单链接，或选文件导入。';return
 }
 tip.classList.toggle('bad',!urls.length);
 tip.textContent=!txt.trim()?'':urls.length?
   '识别到 '+urls.length+' 个链接 · '+Array.from(new Set(urls.map(ShareText.provider))).join('、'):'未发现链接，请从歌单分享菜单复制';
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
