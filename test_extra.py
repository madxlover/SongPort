import json
import unittest
from unittest.mock import patch
import extra
import playlist


class ExtraTest(unittest.TestCase):
    def test_migu_pages(self):
        def fetch(url):
            if 'pageNo' not in url:
                data=dict(musicListId=1,musicNum=51,title='A')
            else:
                indices=range(50) if 'pageNo=1' in url else [50]
                data=dict(totalCount=51,songList=[dict(songId=i+1,songName='X',singerList=[dict(name='Y')]) for i in indices])
            return json.dumps(dict(code='000000',data=data))
        self.assertEqual(extra.migu('1',fetch)['tracks'][-1]['position'],51)
        with self.assertRaises(ValueError):
            extra.migu('1',lambda url:fetch(url.replace('pageNo=2','pageNo=1')))

    def test_bodian(self):
        s='歌单\n全部单曲(1)\n歌曲\n歌手\n收藏歌单'
        self.assertEqual(extra.visible('bodian',s)['expected'],1)
        with self.assertRaises(ValueError):
            extra.visible('bodian',s.replace('(1)','(2)'))

    def test_kugou(self):
        s='名称：歌单\n全选\n01\n歌手 - 歌曲\n打开客户端'
        with patch('extra.browser_list',return_value=extra.visible('kugou',s)):
            self.assertEqual(playlist.resolve('https://www.kugou.com/yy/special/single/123.html')['status'],'preview-only')
        with self.assertRaises(ValueError):
            extra.visible('kugou',s.replace('01','02'))

    def test_qishui(self):
        song=dict(id=5,name='Song',artists=[dict(name='A')],duration=2500)
        page=dict(playlistInfo=dict(id='1',title='T',count_tracks=825),medias=[dict(entity=dict(track=song))])
        result=extra.qishui('1',lambda url:'_ROUTER_DATA = '+json.dumps(dict(loaderData=dict(playlist_page=page)))+';')
        self.assertEqual(result['expected'],825)
        self.assertEqual(result['tracks'][0]['seconds'],2.5)
        with patch('extra.qishui',return_value=result):
            self.assertEqual(playlist.resolve('https://music.douyin.com/qishui/share/playlist?playlist_id=1')['status'],'preview-only')
