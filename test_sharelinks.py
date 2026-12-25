import json
import unittest
from urllib.parse import quote
from sharelinks import parse,canonical,ShareError,QQ_DOWNLOAD_ERR

class ShareTests(unittest.TestCase):
    def test_direct(self):
        cases=[
         ('http://y.music.163.com/m/playlist?app_version=8&id=77&userid=2','netease'),
         ('https://i.y.qq.com/n2/m/share/details/taoge.html?ADTAG=x&id=77','qq'),
         ('https://i2.y.qq.com/n3/other/pages/details/playlist.html?id=77&redirect_from=node_v2','qq'),
         ('https://y.qq.com/n3/other/pages/details/playlist.html?disstid=77','qq'),
         ('https://y.qq.com/n/yqq/playlist/77.html','qq'),
         ('https://m.kuwo.cn/newh5app/playlist_detail/77','kuwo'),
         ('https://music.migu.cn/v3/music/playlist/77','migu'),
         ('https://m.kugou.com/songlist/77/','kugou'),
         ('https://m3ws.kugou.com/share/zlist.html?specialid=77','kugou'),
         ('https://h5app.kuwo.cn/m/bodian/collection.html?pid=77','bodian'),
         ('https://h5app.kuwo.cn/m/bodian/collection.html?playlistId=77','bodian'),
         ('https://music.douyin.com/qishui/share/playlist?playlist_id=77','qishui')]
        for url,name in cases:
            with self.subTest(url=url):
                self.assertEqual(parse(url),(name,'77'))
                self.assertEqual(parse(canonical(name,'77')),(name,'77'))

    def test_qq_download_and_scheme(self):
        inner_source = quote('https://y.qq.com/n3/other/pages/details/playlist.html?id=9280950805', safe='')
        scheme_src = f'qqmusic://qq.com/ui/openUrl?source={inner_source}'
        self.assertEqual(parse(scheme_src), ('qq', '9280950805'))
        self.assertEqual(parse('https://music.qq.com/unilink/download.html?scheme=' + quote(scheme_src, safe='')), ('qq', '9280950805'))

        p_json = quote(json.dumps({'id': 9280950805, 'type': 'playlist'}), safe='')
        scheme_p = f'qqmusic://qq.com/ui/gedan?p={p_json}'
        self.assertEqual(parse(scheme_p), ('qq', '9280950805'))
        self.assertEqual(parse('https://music.qq.com/unilink/download.html?scheme=' + quote(scheme_p, safe='')), ('qq', '9280950805'))

        yyb = 'https://a.app.qq.com/o/simple.jsp?pkgname=com.tencent.qqmusic&android_schema=' + quote(scheme_p, safe='')
        self.assertEqual(parse(yyb), ('qq', '9280950805'))

        self.assertEqual(parse('https://c6.y.qq.com/base/fcgi-bin/u?__=abc', lambda _: 'https://i2.y.qq.com/n3/other/pages/details/playlist.html?id=42'), ('qq', '42'))
        self.assertEqual(parse('https://c6.y.qq.com/base/fcgi-bin/u?__=abc', lambda _: 'https://music.qq.com/unilink/download.html?scheme=' + quote(scheme_src, safe='')), ('qq', '9280950805'))

        for bare in [
            'https://music.qq.com/unilink/download.html',
            'https://music.qq.com/unilink/download.html?scheme=qqmusic%3A%2F%2Fqq.com%2Fui%2FopenUrl',
            'https://y.qq.com/download/download.html',
            'https://y.qq.com/m/client/intro/index.html',
            'https://a.app.qq.com/o/simple.jsp?pkgname=com.tencent.qqmusic',
            'https://apps.apple.com/cn/app/qq%E9%9F%B3%E4%B9%90/id414603431',
        ]:
            with self.subTest(bare=bare), self.assertRaisesRegex(ShareError, '下载页'):
                parse(bare, lambda _: (_ for _ in ()).throw(AssertionError('must not fetch')))

    def test_short(self):
        links={'https://163cn.tv/abc':'https://y.music.163.com/m/playlist?id=42',
               'https://c6.y.qq.com/base/fcgi-bin/u?__=token':'https://i.y.qq.com/n2/m/share/details/taoge.html?id=42',
               'https://qishui.douyin.com/s/abcd/':'https://music.douyin.com/qishui/share/playlist?playlist_id=42'}
        for link in links:
            self.assertEqual(parse(link,links.__getitem__)[1],'42')

    def test_reject(self):
        for bad in ['https://example.org/x','https://127.0.0.1/','https://music.163.com@other.example/x',
                    'https://music.163.com:1234/playlist?id=1','https://music.163.com/song?id=44',
                    'https://y.qq.com/n/ryqq/playlist/5','https://163cn.tv/abc','https://music.163.com/playlist?id=1&id=2',
                    'https://a.app.qq.com/o/simple.jsp?pkgname=com.example.other',
                    'https://music.qq.com/unilink/download.html?scheme=qqmusic%3A%2F%2Fqq.com%2Fui%2Fsong%3Fid%3D123']:
            with self.subTest(bad=bad),self.assertRaises(ValueError):
                parse('https://163cn.tv/abc',lambda _:bad)
        with self.assertRaises(ShareError):
            parse('https://a.app.qq.com/o/simple.jsp?pkgname=com.example.other')
        with self.assertRaises(ShareError):
            parse('qqmusic://qq.com/ui/song?id=123')
