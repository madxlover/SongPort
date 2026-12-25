const test=require('node:test'), assert=require('node:assert/strict');
const {analyze,merge,compare,textRows}=require('./mini/engine.js');
const {csv,table,read}=require('./web/files.js');
const a={title:'STAR',artist:'A / B',seconds:200};
const b={title:'Ｓｔａｒ',artist:'b、a',album:'Record',seconds:203};
const data=(...tracks)=>tracks.map((t,i)=>({name:'list'+i,tracks:t}));
test('versions, normalized artist order, duration and modes',()=>{
 const lists=data([a],[b,{...a,seconds:205},{...a,title:'Star (Live)'},{...a,album:'Live'}]);
 assert.equal(analyze(lists).groups.length,4);
 assert.equal(analyze(lists,'strict').groups.length,5);
 assert.equal(analyze(lists,'text').groups.length,2);
});
test('merge order and provenance, rich choice, member pick and keep override',()=>{
 const {groups}=analyze(data([a],[b]));
 assert.equal(merge(groups)[0].title,'STAR');
 assert.equal(merge(groups,'rich')[0].album,'Record');
 assert.equal(merge(groups,'first',new Set(),new Map([[0,1]]))[0].album,'Record');
 assert.equal(merge(groups)[0].origins.length,2);
 assert.equal(merge(groups,'rich',new Set([0])).length,2);
});
test('set comparison collapses repeated tracks without changing input',()=>{
 const lists=data([a,a,{...a,title:'one'}],[b,{...a,title:'two'}]);
 const {groups}=analyze(lists);
 const result=compare(groups,0,1);
 assert.deepEqual([result.both.length,result.left.length,result.right.length],[1,1,1]);
 assert.equal(compare(groups,1,0).left[0].title,'two');
 assert.equal(lists[0].tracks.length,3);
});
test('csv and text parsing',()=>{
 const r=table(csv('歌名,歌手,时长\r\n"A, ""B""",Jane,2:03'));
 assert.equal(r[0].title,'A, "B"');assert.equal(r[0].seconds,123);
 assert.equal(textRows('A - B - C')[0].title,'A - B');
 assert.throws(()=>textRows('missing'));
 assert.throws(()=>csv('"bad'));
});
test('invalid JSON rows rejected',async()=>{
 await assert.rejects(read({name:'bad.json',text:async()=>'[{"title":"A"}]'}));
});
test('mini program demo and clipboard with mocked wx',()=>{
 let page,copied;
 global.Page=p=>{page=p};global.wx={setClipboardData:o=>{copied=o.data}};
 require('./mini/pages/home/home.js');
 page.setData=o=>Object.assign(page.data,o);
 page.onLoad();page.demo();assert.equal(page.data.count,3);
 page.change({currentTarget:{dataset:{i:2}}});page.copy();
 assert.equal(copied,'星光 - 蓝鲸');
 delete global.Page;delete global.wx;
});
test('transfer preserves variants until chosen, includes blank positions',()=>{
 const e=require('./mini/engine.js');
 const rows=[a,{...a,title:'missing'}];
 const plan=e.plan(rows,[{...a,title:'Star (Live)'}]);
 assert.deepEqual(plan.map(x=>x.status),['review','missing']);
 assert.equal(e.transferRows(plan,'skip').length,0);
 assert.equal(e.transferRows(plan,'blank')[1].title,'');
 plan[0].target=plan[0].options[0];plan[0].status='manual';
 assert.equal(e.transferRows(plan,'original')[0].title,'Star (Live)');
 assert.equal(e.plan([a],[a,a])[0].status,'review');
 assert.equal(e.plan([a],[b])[0].status,'matched');
 assert.equal(e.plan([a],[{...a,artist:'Other'}])[0].status,'review');
 assert.equal(e.plan([a],null)[0].status,'unchecked');
});
