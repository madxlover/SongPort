const test=require('node:test'),assert=require('node:assert/strict');
const {extract,provider,isQQDownload,extractId,extractTitle,parseDuetInvite}=require('./web/shares.js');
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
test('QQ n3, scheme, unilink and download detection',()=>{
 const n3=extract('https://i2.y.qq.com/n3/other/pages/details/playlist.html?id=9280950805&redirect_from=node_v2&appshare=iphone_wx');
 assert.deepEqual(n3,['https://i2.y.qq.com/n3/other/pages/details/playlist.html?id=9280950805']);
 assert.equal(provider(n3[0]),'QQ 音乐');
 assert.equal(isQQDownload(n3[0]),false);

 const scheme='qqmusic://qq.com/ui/gedan?p=%7B%22id%22%3A9280950805%7D';
 assert.deepEqual(extract('打开 '+scheme),[scheme]);
 assert.equal(provider(scheme),'QQ 音乐');
 assert.equal(isQQDownload(scheme),false);

 const withScheme='https://music.qq.com/unilink/download.html?scheme='+encodeURIComponent(scheme);
 assert.equal(provider(withScheme),'QQ 音乐');
 assert.equal(isQQDownload(withScheme),false);

 const bare='https://music.qq.com/unilink/download.html';
 assert.equal(provider(bare),'QQ 音乐');
 assert.equal(isQQDownload(bare),true);

 const yyb='https://a.app.qq.com/o/simple.jsp?pkgname=com.tencent.qqmusic';
 assert.equal(provider(yyb),'QQ 音乐');
 assert.equal(isQQDownload(yyb),true);

 const yybWithId=yyb+'&android_schema='+encodeURIComponent(scheme);
 assert.equal(isQQDownload(yybWithId),false);

 assert.equal(isQQDownload('https://apps.apple.com/cn/app/qq-music/id414603431'),true);
 assert.equal(provider('https://apps.apple.com/cn/app/qq-music/id414603431'),'QQ 音乐');
});
test('smart ID, title fallback and duet invite parsing',()=>{
 assert.equal(extractId('9280950805'),'9280950805');
 assert.equal(extractId('1234'),null);
 assert.equal(extractId('https://y.qq.com/n/ryqq/playlist/9280950805'),null);
 assert.equal(extractTitle('分享歌单《海风电台》给好友'),'海风电台');
 assert.equal(extractTitle('「周末漫游」 https://music.qq.com/unilink/download.html'),'周末漫游');
 assert.equal(extractTitle('打开「QQ音乐」听歌'),null);
 assert.deepEqual(parseDuetInvite('?duet=qq:9280950805'),{platform:'qq',id:'9280950805'});
 assert.deepEqual(parseDuetInvite('?duet=netease:14060894592'),{platform:'netease',id:'14060894592'});
 assert.equal(parseDuetInvite('?duet=evil:123'),null);
 assert.equal(parseDuetInvite('?duet=qq:abc'),null);
 assert.equal(parseDuetInvite('?duet=qq:0'),null);
});
