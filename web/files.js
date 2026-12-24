'use strict';
const SongFiles=(()=>{
  function csv(text){
    const rows=[];let row=[],field='',quoted=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(c==='"'){
        if(quoted&&text[i+1]==='"'){field+='"';i++}
        else quoted=!quoted;
      }else if(!quoted&&(c===','||c==='\n'||c==='\r')){
        row.push(field);field='';
        if(c!==','){
          if(row.some(x=>x.trim()))rows.push(row);
          row=[];
          if(c==='\r'&&text[i+1]==='\n')i++;
        }
      }else field+=c
    }
    if(quoted)throw Error('CSV 引号没有闭合');
    if(field||row.length)rows.push([...row,field]);
    return rows;
  }
  function table(rows){
    if(!rows.length)throw Error('表格为空');
    const head=rows[0].map(x=>String(x).trim().toLowerCase());
    function col(...names){return head.findIndex(h=>names.includes(h))}
    const title=col('歌名','歌曲','歌曲标题','歌曲名','title','song','name');
    const artist=col('歌手','艺人','artist','歌手名');
    const album=col('专辑','album'),id=col('id','歌曲 id'),duration=col('时长','seconds','duration');
    if(title<0||artist<0)throw Error('首行需要「歌名」「歌手」列名');
    return rows.slice(1).map(r=>{
      const t=String(r[duration]||'').split(':');
      return {title:r[title],artist:r[artist],album:r[album],id:r[id],seconds:t.reduce((s,n)=>s*60+Number(n),0)||null}
    });
  }
  // Read just the first worksheet and string table, without evaluating workbook code.
  async function xlsx(file){
    const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
    const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
    let end=bytes.length-22;
    while(end>=0&&u32(end)!==0x06054b50)end--;
    if(end<0||u16(end+10)>500)throw Error('不支持的工作簿');
    const xml={},decoder=new TextDecoder();let budget=20000000;
    for(let p=u32(end+16),i=0;i<u16(end+10);i++){
      if(u32(p)!==0x02014b50)throw Error('工作簿目录损坏');
      const name=decoder.decode(bytes.slice(p+46,p+46+u16(p+28)));
      const size=u32(p+20),offset=u32(p+42),method=u16(p+10);
      p+=46+u16(p+28)+u16(p+30)+u16(p+32);
      if(!['xl/worksheets/sheet1.xml','xl/sharedStrings.xml'].includes(name))continue;
      const start=offset+30+u16(offset+26)+u16(offset+28);
      let stream=file.slice(start,start+size).stream();
      if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
      else if(method!==0)throw Error('不支持该压缩格式');
      const reader=stream.getReader(),chunks=[];
      while(true){
        const {done,value}=await reader.read();if(done)break;
        budget-=value.length;if(budget<0){await reader.cancel();throw Error('展开后超过 20 MB')}
        chunks.push(value);
      }
      const raw=await new Blob(chunks).text();
      if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('不支持的 XML');
      const doc=new DOMParser().parseFromString(raw,'application/xml');
      if(doc.querySelector('parsererror'))throw Error('表格解析失败');
      xml[name]=doc;
    }
    const sheet=xml['xl/worksheets/sheet1.xml'];
    if(!sheet)throw Error('未找到 sheet1，请另存为 CSV');
    const strings=Array.from(xml['xl/sharedStrings.xml']?.querySelectorAll('si')||[],s=>s.textContent);
    return Array.from(sheet.querySelectorAll('sheetData row'),node=>{
      const row=[];
      for(const c of node.querySelectorAll('c')){
        const ref=c.getAttribute('r')||'';
        if(!/^[A-Z]\d+$/.test(ref))continue;
        const v=c.querySelector('v')?.textContent;
        row[ref.charCodeAt(0)-65]=c.getAttribute('t')==='s'?strings[Number(v)]:(v??c.querySelector('is')?.textContent??'');
      }
      return row;
    }).filter(row=>row.some(Boolean));
  }
  async function read(file){
    if(file.size>8000000)throw Error('单个文件请控制在 8 MB 内');
    const ext=file.name.split('.').pop().toLowerCase();
    let rows,preview=file.name.includes('_预览.');
    if(ext==='xlsx')rows=table(await xlsx(file));
    else{
      const text=(await file.text()).replace(/^\uFEFF/,'');
      if(ext==='csv')rows=table(csv(text));
      else if(ext==='txt')rows=SongEngine.textRows(text);
      else if(ext==='json'){
        const d=JSON.parse(text);rows=Array.isArray(d)?d:d.tracks;preview=preview||d.status==='preview-only';
      }else throw Error('支持 TXT、CSV、XLSX 或 JSON');
    }
    if(!Array.isArray(rows)||!rows.length||rows.length>25000)throw Error('需要 1 至 25000 首歌曲');
    const tracks=rows.map((r,i)=>{
      if(typeof r.title!=='string'||!r.title.trim()||typeof r.artist!=='string'||!r.artist.trim())
        throw Error('第 '+(i+1)+' 条歌曲缺少歌名或歌手');
      return {title:r.title.trim(),artist:r.artist.trim(),position:i+1,id:String(r.id??''),
        album:String(r.album??''),seconds:Number(r.seconds)>0&&Number.isFinite(+r.seconds)?+r.seconds:null};
    });
    return {name:file.name,platform:'file',count:tracks.length,tracks,status:preview?'preview-only':'file'};
  }
  return {csv,table,read};
})();
if(typeof module!=='undefined')module.exports=SongFiles;
