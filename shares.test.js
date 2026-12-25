const test=require('node:test'),assert=require('node:assert/strict');
const {extract,provider}=require('./web/shares.js');
test('mobile prose, punctuation and repeated links',()=>{
 const input='分享「我的歌单」（https://163cn.tv/abc），复制打开。 https://163cn.tv/abc  https://i.y.qq.com/n2/m/share/details/taoge.html?foo=1&amp;id=22。';
 const urls=extract(input);
 assert.equal(urls.length,2);assert.deepEqual(urls.map(provider),['网易云音乐','QQ 音乐']);
 assert.equal(urls[1].split('?')[1],'foo=1&id=22');
});
test('http and zero-width separators',()=>{
 assert.deepEqual(extract('http://music.163.com/\u200bplaylist?id=20点击打开'),['https://music.163.com/playlist?id=20']);
 assert.deepEqual(extract('只有文字'),[]);
});
test('strip identity metadata and canonicalize numeric shares',()=>{
 assert.deepEqual(extract('https://y.music.163.com/m/playlist?id=22&userid=1&uct2=example'),['https://y.music.163.com/m/playlist?id=22']);
 assert.deepEqual(extract('https://m3ws.kugou.com/share/zlist.html?specialid=123'),['https://www.kugou.com/yy/special/single/123.html']);
});
