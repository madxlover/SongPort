const test=require('node:test'),a=require('node:assert/strict'),{analyze,duet}=require('./web/taste.js');
function sample(n,fn){return Array.from({length:n},(_,i)=>({title:'Song'+i,artist:'A'+i,...fn(i)}))}
test('repeat rows and duplicate credits count once',()=>{
 const rows=sample(10,i=>({artists:['A'+i,'A'+i],seconds:120}));
 const d=analyze([{tracks:rows},{tracks:rows,status:'preview-only'}]);
 a.equal(d.n,10);a.equal(d.total,20);a.equal(d.seconds,1200);a.equal(d.collabs,0);a.ok(d.partial);
 a.equal(d.label,'远航探索者')
});
test('small collections and missing credits',()=>{
 a.equal(analyze([{tracks:sample(7,()=>({}))}]).label,'海边序曲');
 a.equal(analyze([{tracks:sample(10,()=>({artist:'unknown'}))}]).top,0)
});
test('profile rules',()=>{
 for(const [expected,fn] of [['港湾收藏家',()=>({artist:'A'})],['现场追光者',()=>({album:'Live'})],['节拍重塑者',()=>({album:'Remix'})],['和声搭档',i=>({artist:'A'+i+' / B'+i})],['潮汐漫游者',i=>({artist:'A'+i%4})]]){
  a.equal(analyze([{tracks:sample(12,fn)}]).label,expected)
 }
});
test('extended dimensions, languages, albums, duration and tags',()=>{
 const tracks=[
  ...Array.from({length:6},(_,i)=>({title:'晴天'+i,artist:'周杰伦',album:'叶惠美',seconds:280+i*5})),
  ...Array.from({length:4},(_,i)=>({title:'Track '+i,artist:'Band'+i,album:'Album'+i,seconds:200})),
  {title:'夜の歌',artist:'Aimer',album:'Sleepless',seconds:240},
  {title:'봄날',artist:'BTS',album:'YNWA',seconds:260}
 ];
 const d=analyze([{tracks}]);
 a.equal(d.axes.length,5);
 a.ok(d.axes.every(x=>x.value>=0&&x.value<=100));
 a.equal(d.lang.counts.zh,6);
 a.equal(d.lang.counts.en,4);
 a.equal(d.lang.counts.ja,1);
 a.equal(d.lang.counts.ko,1);
 a.equal(d.topAlbum.name,'叶惠美');
 a.equal(d.topAlbum.n,6);
 a.ok(d.avgSeconds>200);
 a.ok(d.tags.length>=1&&d.tags.length<=3);
 a.ok(d.tags.includes('整专收藏家'));
 a.ok(d.longest.seconds>=d.shortest.seconds);
 a.ok(d.insight.length>0);
});
test('duet scoring, ordering, tags and bridge recommendations',()=>{
 const shared=Array.from({length:6},(_,i)=>({title:'共享'+i,artist:'共同歌手',album:'A',seconds:210}));
 const left={name:'L',tracks:[...shared,
  {title:'L1',artist:'左边歌手',album:'X',seconds:200},
  {title:'L2',artist:'左边歌手',album:'X',seconds:200},
  {title:'L3',artist:'左边二号',album:'Y',seconds:200},
  {title:'L4',artist:'共同歌手',album:'A',seconds:200}]};
 const right={name:'R',tracks:[...shared,
  {title:'R1',artist:'右边歌手',album:'Z',seconds:220},
  {title:'R2',artist:'右边歌手',album:'Z',seconds:220},
  {title:'R3',artist:'右边二号',album:'W',seconds:220},
  {title:'R4',artist:'共同歌手',album:'A',seconds:220}]};
 const res=duet(left,right);
 a.equal(res.duet,true);
 a.equal(res.songs.length,6);
 a.equal(res.artists[0].name,'共同歌手');
 a.equal(res.artists[0].aCount,7);
 a.equal(res.artists[0].bCount,7);
 a.equal(res.score,49);
 a.equal(res.label,'交错航线');
 a.ok(res.tags.includes('同款本命'));
 a.ok(res.sharedLang.includes('华语'));
 a.equal(res.bridgeA.length,3);
 a.equal(res.bridgeB.length,3);
 a.ok(res.bridgeA.every(r=>r.title.startsWith('L')&&r.title!=='L4'));

 const tiny=duet({name:'A',tracks:sample(3,()=>({}))},{name:'B',tracks:sample(3,()=>({}))});
 a.equal(tiny.score,null);
 a.equal(tiny.label,'初遇序曲');
});
