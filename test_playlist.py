import unittest
from playlist import source, qq, kuwo


class PlaylistTest(unittest.TestCase):
    def test_domains(self):
        self.assertEqual(source('https://y.qq.com/n/ryqq_v2/playlist/123?extra=1'),('qq','123'))
        self.assertEqual(source('https://www.kuwo.cn/newh5/playlist/content?pid=1'),('kuwo','1'))
        self.assertEqual(source('https://music.163.com/#/playlist?id=2'),('netease','2'))
        with self.assertRaises(ValueError):
            source('https://fake.example/n/ryqq/playlist/123')

    def test_qq(self):
        s=dict(songid=1,songname='Test (Live)',songorig='Test',singer=[dict(name='A'),dict(name='B')])
        p=dict(disstid='2',songlist=[s,s],songnum=2,dissname='Test')
        payload=dict(code=0,cdlist=[p])
        rows=qq('2',payload)['tracks']
        self.assertEqual(len(rows),2)
        self.assertEqual(rows[1]['baseTitle'],'Test')
        self.assertEqual(rows[0]['title'],'Test (Live)')
        self.assertEqual(rows[0]['artist'],'A / B')
        p['songnum']=3
        with self.assertRaises(ValueError):
            qq('2',payload)

    def test_kuwo(self):
        html='<a data-pid="1" data-ptitle="T"></a><li class="singBox" mid="3"><p>A</p><p class="singName">B-C</p></li>'
        self.assertEqual(kuwo('1',html)['tracks'][0]['artist'],'B')
        with self.assertRaises(ValueError):
            kuwo('1',html+'<li class="singBox">')
