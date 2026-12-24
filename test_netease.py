import unittest
import json
from netease import resolve,playlist_id


class ResolverTest(unittest.TestCase):
    def test_link(self):
        self.assertEqual(playlist_id('https://music.163.com/#/playlist?id=12&uct2=x'),'12')
        with self.assertRaises(ValueError):
            playlist_id('https://other.example/playlist?id=12')

    def sample(self, count=52, drop=False):
        def request(path, **fields):
            if 'playlist' in path:
                return {'playlist':dict(id=12,name='sample',trackCount=count,
                    trackIds=[{'id':k} for k in [*range(51),0]],tracks=[])}
            batch=json.loads(fields['c'])
            self.assertLessEqual(len(batch),50)
            return {'songs':[dict(id=x['id'],name='sample',ar=[dict(name='artist')])
                             for x in reversed(batch) if not drop or x['id']!=20]}
        return resolve('12',request)

    def test_order_and_repeats(self):
        self.assertEqual([int(r['id']) for r in self.sample()['tracks']],[*range(51),0])

    def test_count(self):
        with self.assertRaisesRegex(ValueError,'count mismatch'):
            self.sample(count=53)

    def test_missing(self):
        with self.assertRaisesRegex(ValueError,'21'):
            self.sample(drop=True)
