const test=require('node:test'), assert=require('node:assert/strict');
const SongTaste=require('./web/taste.js');

test('low sample stays factual without archetype inflation or tags',()=>{
 const r=SongTaste.analyze([
  {title:'海岸线',artist:'岛屿电台',seconds:210},
  {title:'潮汐',artist:'蓝鲸',seconds:200}
 ],{title:'私人歌单'});
 assert.equal(r.lowSample,true);
 assert.equal(r.harbor.id,'starter');
 assert.equal(r.tags.length,0);
 assert.equal(r.trackCount,2);
 assert.equal(r.uniqueArtistCount,2);
});

test('collector archetype and normalized feat/collab artist counts',()=>{
 const tracks=[
  {title:'青花瓷',artist:'周杰伦',seconds:239},
  {title:'稻香',artist:'周杰伦',seconds:223},
  {title:'珊瑚海',artist:'周杰伦 / 梁心颐',seconds:256},
  {title:'屋顶 (feat. 温岚)',artist:'周杰伦',seconds:319},
  {title:'夜曲',artist:'周杰伦',seconds:226},
  {title:'晴天',artist:'周杰伦',seconds:269},
  {title:'红豆',artist:'王菲',seconds:255},
  {title:'十年',artist:'陈奕迅',seconds:205}
 ];
 const r=SongTaste.analyze(tracks,{title:'我的华语收藏'});
 assert.equal(r.harbor.id,'collector');
 assert.equal(r.topArtists[0].name,'周杰伦');
 assert.equal(r.topArtists[0].count,6);
 assert.equal(r.collabCount,2);
 assert.ok(r.tags.some(t=>t.id==='top-artist'&&t.reason.includes('周杰伦')));
});

test('explorer archetype for wide artist diversity and missing duration safety',()=>{
 const tracks=Array.from({length:10},(_,i)=>({title:'Track '+i,artist:'Artist '+i}));
 const r=SongTaste.analyze(tracks,{preview:true});
 assert.equal(r.harbor.id,'explorer');
 assert.equal(r.uniqueArtistCount,10);
 assert.equal(r.durationCount,0);
 assert.equal(r.totalText,'缺少时长');
 assert.equal(r.avgText,'—');
 assert.ok(r.tags.some(t=>t.id==='no-duration'));
});

test('live version detection triggers live archetype and version counts',()=>{
 const tracks=[
  {title:'Song A (Live)',artist:'Band 1',seconds:240},
  {title:'Song B',artist:'Band 2',album:'2024 演唱会现场',seconds:260},
  {title:'Song C (Remix)',artist:'Band 3',seconds:200},
  {title:'Song D',artist:'Band 4',seconds:210},
  {title:'Song E',artist:'Band 5',seconds:220},
  {title:'Song F (伴奏)',artist:'Band 6',seconds:215}
 ];
 const r=SongTaste.analyze(tracks);
 assert.equal(r.harbor.id,'live');
 assert.ok(r.versions.some(v=>v.id==='live'&&v.count===2));
 assert.ok(r.versions.some(v=>v.id==='remix'&&v.count===1));
 assert.ok(r.versions.some(v=>v.id==='inst'&&v.count===1));
});

test('summaryText hides private playlist title by default and respects preview notice',()=>{
 const tracks=Array.from({length:6},(_,i)=>({title:'S'+i,artist:'A'+i,seconds:200}));
 const r=SongTaste.analyze(tracks,{title:'私密深夜歌单',preview:true});
 const defaultText=SongTaste.summaryText(r,{showTitle:false,showTopArtists:true});
 assert.ok(!defaultText.includes('私密深夜歌单'));
 assert.ok(defaultText.includes('预览清单'));
 const namedText=SongTaste.summaryText(r,{showTitle:true,showTopArtists:false});
 assert.ok(namedText.includes('私密深夜歌单'));
});

test('dual compareTaste computes synced overlap, shared artists and privacy-safe summary',()=>{
 const a={name:'我的私有歌单A',tracks:[
  {title:'海岸线',artist:'岛屿电台',seconds:210},
  {title:'潮汐',artist:'蓝鲸',seconds:200},
  {title:'青色信号',artist:'岛屿电台',seconds:210},
  {title:'回到港口',artist:'岛屿电台',seconds:210}
 ]};
 const b={name:'好友歌单B',tracks:[
  {title:'潮汐',artist:'蓝鲸',seconds:200},
  {title:'海岸线',artist:'岛屿电台',seconds:210},
  {title:'青色信号',artist:'岛屿电台',seconds:210},
  {title:'未读来信',artist:'海风乐队',seconds:215}
 ]};
 const r=SongTaste.compareTaste(a,b);
 assert.equal(r.sharedCount,3);
 assert.equal(r.onlyACount,1);
 assert.equal(r.onlyBCount,1);
 assert.equal(r.unionCount,5);
 assert.equal(r.relation.id,'synced');
 assert.equal(r.sharedArtistCount,2);
 const hidden=SongTaste.dualSummaryText(r,{showTitle:false,showTopArtists:true});
 assert.ok(!hidden.includes('我的私有歌单A'));
 assert.ok(hidden.includes('共同曲目 3 首'));
 const shown=SongTaste.dualSummaryText(r,{showTitle:true,showTopArtists:false});
 assert.ok(shown.includes('我的私有歌单A'));
});

test('dual compareTaste detects same-artist-different-songs echo and parallel harbors',()=>{
 const a={name:'A',tracks:[
  {title:'Song 1',artist:'周杰伦',seconds:200},
  {title:'Song 2',artist:'王菲',seconds:210},
  {title:'Song 3',artist:'陈奕迅',seconds:220}
 ]};
 const b={name:'B',tracks:[
  {title:'Song 4',artist:'周杰伦',seconds:200},
  {title:'Song 5',artist:'王菲',seconds:210},
  {title:'Song 6',artist:'林俊杰',seconds:220}
 ]};
 const echo=SongTaste.compareTaste(a,b);
 assert.equal(echo.sharedCount,0);
 assert.equal(echo.sharedArtistCount,2);
 assert.equal(echo.relation.id,'echo');

 const c={name:'C',tracks:[
  {title:'Track X',artist:'Artist X',seconds:200},
  {title:'Track Y',artist:'Artist Y',seconds:210},
  {title:'Track Z',artist:'Artist Z',seconds:220}
 ]};
 const parallel=SongTaste.compareTaste(a,c);
 assert.equal(parallel.sharedCount,0);
 assert.equal(parallel.sharedArtistCount,0);
 assert.equal(parallel.relation.id,'parallel');
});
