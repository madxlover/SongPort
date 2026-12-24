const test=require('node:test'),a=require('node:assert/strict'),bridge=require('./web/bridge');
const song={title:'Night',artist:'A / B',seconds:200,album:'Day'};
test('target rows are consumed once; duplicates and extras remain visible',()=>{
 const alt={...song,title:'Morning'};
 const r=bridge.audit([song,song],[song,alt]);
 a.equal(r.hits,1);a.equal(r.extra.length,1);a.equal(r.matched[1].status,'未匹配');
});
test('versions are candidates only, not auto matches',()=>{
 for(const suffix of [' (Live)',' (Explicit)',' (feat. B)',' (Remix)',' (伴奏)',' (From "Frozen"/Soundtrack Version)']){
  const t={...song,title:song.title+suffix};
  a.equal(bridge.base(t.title),'night');
  a.equal(bridge.audit([song],[t]).hits,0);
  a.equal(bridge.pick(song,[t]).ranked.length,1);
 }
 a.equal(bridge.pick(song,[{...song,seconds:59}]).selected,null);
 a.equal(bridge.pick(song,[{...song,artist:'other'}]).selected,null);
 a.equal(bridge.pick(song,[song,song]).selected,null);
 a.equal(bridge.pick(song,[{...song,artist:'B / A'}]).selected.artist,'B / A');
});
test('ignore blanks and split without losing rows',()=>{
 const groups=bridge.batches([{},...Array(201).fill(song)]);
 a.equal(groups.length,3);a.equal(groups.join('\n').split('\n').length,201)
});
test('separate metadata, text only and order mismatches',()=>{
 const other={...song,title:'Evening'};
 const r=bridge.audit([song,other],[other,{...song,seconds:null}]);
 a.equal(r.hits,2);a.equal(r.matched[0].status,'文本相符');a.ok(r.matched[1].moved)
});
test('preflight accepts one target ID once and flags ambiguous releases',()=>{
 const prepare=require('./preflight');
 const candidate={...song,id:'a'};
 a.equal(prepare([song],[candidate,candidate])[0].selected.id,'a');
 a.equal(prepare([song],[candidate,{...candidate,id:'b'}])[0].selected,null);
 a.equal(bridge.base('Sun (Explicit)'),'sun');
});
