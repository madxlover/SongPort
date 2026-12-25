const test=require('node:test'),a=require('node:assert/strict'),{analyze}=require('./web/taste.js');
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
