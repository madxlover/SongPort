const test=require('node:test'),a=require('node:assert/strict');
const {parse,match,appendChecked}=require('./core');
test('preserve duplicates, flag ambiguous rows',()=>{
 const {rows,errors}=parse('\uFEFF甲 - 乙\r\n甲\t乙\n错误\nA - B - C');
 a.deepEqual(errors,[3,4]);a.deepEqual(rows.map(r=>r.title),['甲','甲']);
});
const song={title:'样本',artist:'甲',isrc:'test',seconds:180};
test('same recording',()=>a.equal(match(song,[song]),'strong'));
test('no identifier needs confirmation',()=>a.equal(match({...song,isrc:null},[song]),'candidate'));
test('conflicts and ambiguity',()=>{
 for(const change of [{artist:'乙'},{title:'样本 Live'},{title:'样本 (伴奏)'},{seconds:210},{isrc:'other'}])
 a.equal(match(song,[{...song,...change}]),'review');
 a.equal(match(song,[song,song]),'review');
});
for(const mode of ['ok','lostResponse','lostRequest','extra','reorder','occupied']){
 test(mode,async()=>{
 const ids=Array.from({length:3000},(_,i)=>String(i%777));
 const state=mode==='occupied'?['old']:[];let calls=0;
 const result=await appendChecked({read:async()=>state.slice(),append:async b=>{
 calls++;
 if(mode==='lostRequest')throw Error();
 state.push(...b);
 if(mode==='lostResponse')throw Error();
 if(mode==='extra')state.push(b[0]);
 if(mode==='reorder')state.reverse();
 }},ids);
 if(['ok','lostResponse'].includes(mode)){a.equal(result,'verified');a.deepEqual(state,ids);a.equal(calls,60)}
 else{a.equal(result,'pause');a.ok(calls<=1)}
 });
}
test('page logic',()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const html=fs.readFileSync('index.html','utf8');
 const ctx=vm.createContext({document:{},saveList:{},preview:{},songs:{value:'甲 - 乙\n甲 - 乙\n错'},total:{value:'3',valueAsNumber:3},report:{}});
 vm.runInContext(fs.readFileSync('core.js','utf8'),ctx);
 vm.runInContext(html.split('<script>')[1].split('</script>')[0],ctx);
 a.match(ctx.report.textContent,/识别 2 行，疑似重复 1 行。需检查第 3 行。与原首数相差 1 首/);
});

test('numbered list with album and duration',()=>{
 const rows=Array.from({length:75},(_,i)=>(i+1)+'\t歌手A\t歌'+i+'\tA\t03:45');
 const x=parse(['序号\t歌手\t歌曲标题\t专辑\t时长',...rows].join('\n'));
 a.equal(x.rows.length,75);a.equal(x.rows[74].title,'歌74');a.deepEqual(x.sequence,[]);
 a.deepEqual(parse('01\t甲\t乙\n03\t丙\t丁').sequence,[2]);
 a.deepEqual(parse('https://music.163.com/playlist?id=123 - test').errors,[1]);
});
