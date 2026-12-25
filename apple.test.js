const test=require('node:test');
const assert=require('node:assert/strict');
const direct=require('./web/apple.js');
const src={title:'First',artist:'A / B',seconds:221,album:'Original'};
const t={...src,id:'77',title:'First (feat. B)',artist:'A'};
test('Apple credits and versions',()=>{
 assert.equal(direct.rank(src,[t]).selected.id,'77');
 assert.equal(direct.rank(src,[{...t,artist:'A & B',title:'First'}]).selected.id,'77');
 for(const change of [{seconds:59},{title:'First (Live)'},{seconds:null},{album:'Live'},{artist:'C'}]){
  assert.equal(direct.rank(src,[{...t,...change}]).selected,null);
 }
 assert.equal(direct.rank(src,[t,t]).selected,null);
 assert.equal(direct.rank(src,[]).status,'无候选');
});
test('authorized storefront scopes queries and only confirmed matches reach write',async()=>{
 const calls=[];
 const api=async(path,body)=>{
  calls.push([path,body]);
  if(path.endsWith('/storefront'))return {data:[{id:'cn'}]};
  if(path.includes('/search?'))return {results:{songs:{data:[{id:'77',attributes:{
   name:t.title,artistName:t.artist,albumName:t.album,durationInMillis:221000}}]}}};
  if(body)return {data:[{id:'p.test'}]};
  return {data:[{attributes:{playParams:{catalogId:'77'}}}]};
 };
 const {tracks}=await direct.match(api,[src,{...src,title:'Other'}],direct.rank,()=>{});
 assert.ok(calls[1][0].startsWith('/v1/catalog/cn/search?'));
 assert.equal(calls.length,3);
 const created=await direct.create(api,'Demo',tracks);
 assert.deepEqual(calls[3][1].relationships.tracks.data,[{id:'77',type:'songs'}]);
 assert.equal(await direct.verify(api,created),true);
 assert.equal(await direct.verify(async()=>({data:[]}),created),false);
 assert.equal(await direct.verify(async()=>({next:'more',data:[]}),created),false);
});
test('never retry ambiguous write; reject invalid pilot sizes',async()=>{
 let n=0;
 const send=async()=>{n++;throw Error('network')};
 await assert.rejects(direct.create(send,'X',[]));
 await assert.rejects(direct.create(send,'X',Array(6).fill({selected:t})));
 assert.equal(n,0);
 await assert.rejects(direct.create(send,'X',[{selected:t}]));
 assert.equal(n,1);
});
