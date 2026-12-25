import unittest
from sharelinks import parse,canonical,ShareError

class ShareTests(unittest.TestCase):
    def test_direct(self):
        cases=[
         ('http://y.music.163.com/m/playlist?app_version=8&id=77&userid=2','netease'),
         ('https://i.y.qq.com/n2/m/share/details/taoge.html?ADTAG=x&id=77','qq'),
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

    def test_short(self):
        links={'https://163cn.tv/abc':'https://y.music.163.com/m/playlist?id=42',
               'https://c6.y.qq.com/base/fcgi-bin/u?__=token':'https://i.y.qq.com/n2/m/share/details/taoge.html?id=42',
               'https://qishui.douyin.com/s/abcd/':'https://music.douyin.com/qishui/share/playlist?playlist_id=42'}
        for link in links:
            self.assertEqual(parse(link,links.__getitem__)[1],'42')

    def test_reject(self):
        for bad in ['https://example.org/x','https://127.0.0.1/','https://music.163.com@other.example/x',
                    'https://music.163.com:1234/playlist?id=1','https://music.163.com/song?id=44',
                    'https://y.qq.com/n/ryqq/playlist/5','https://163cn.tv/abc','https://music.163.com/playlist?id=1&id=2']:
            with self.subTest(bad=bad),self.assertRaises(ValueError):
                parse('https://163cn.tv/abc',lambda _:bad)
