import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock,patch

from fastapi.testclient import TestClient
from server import app
from jobs import Jobs

LINK='https://music.163.com/playlist?id=123'


class WebTest(unittest.TestCase):
    def setUp(self):
        folder=self.enterContext(tempfile.TemporaryDirectory())
        self.enterContext(patch.dict(os.environ,DATA_DIR=folder,BROWSER_ENABLED='0',PUBLIC_ORIGIN='https://songs.example'))
        self.mock=self.enterContext(patch('jobs.resolve_child',new_callable=AsyncMock))
        self.mock.return_value=b'{"count":1}'
        self.c=self.enterContext(TestClient(app))

    def post(self,link=LINK,**kwargs):
        return self.c.post('/resolve',json={'url':link},**kwargs)

    def test_security(self):
        self.assertEqual(self.post(headers={'origin':'https://wrong.example'}).status_code,403)
        self.assertEqual(self.post(headers={'origin':'https://songs.example'}).status_code,202)
        self.assertEqual(self.post('https://other.example/').status_code,400)
        self.assertEqual(self.post('x'*9000).status_code,413)
        self.assertEqual(self.c.get('/jobs/invalid').status_code,404)
        self.assertEqual(self.c.get('/healthz').json()['browser'],False)
        self.assertEqual(self.c.get('/healthz').json()['version'],'1.0')
        self.assertNotIn('support',self.c.get('/healthz').json())
        with patch.dict(os.environ,SUPPORT_URL='https://afdian.com/a/example'):
            self.assertEqual(self.c.get('/healthz').json().get('support'),'https://afdian.com/a/example')
        for bad_support in ('javascript:alert(1)','http://insecure.example'):
            with patch.dict(os.environ,SUPPORT_URL=bad_support):
                self.assertNotIn('support',self.c.get('/healthz').json())
        self.assertEqual(self.post('https://www.kugou.com/yy/special/single/123.html').status_code,503)

    def test_event_and_stats(self):
        headers={'origin':'https://songs.example'}
        self.assertEqual(self.c.post('/event',json={'name':'invalid_evt'},headers=headers).status_code,400)
        self.assertEqual(self.c.post('/event',json={'name':'poster_solo'},headers=headers).status_code,204)
        self.assertEqual(self.c.post('/event',json={'name':'invite_duet'},headers=headers).status_code,204)
        # /stats is hidden (404) without configured STATS_TOKEN
        self.assertEqual(self.c.get('/stats').status_code,404)
        with patch.dict(os.environ,STATS_TOKEN='secret-token-123'):
            self.assertEqual(self.c.get('/stats').status_code,404)
            self.assertEqual(self.c.get('/stats',headers={'x-stats-token':'wrong'}).status_code,404)
            res=self.c.get('/stats',headers={'x-stats-token':'secret-token-123'})
            self.assertEqual(res.status_code,200)
            totals=res.json()['totals']
            self.assertEqual(totals['poster_solo'],1)
            self.assertEqual(totals['invite_duet'],1)
        # Verify /event rate bucket is isolated from /resolve POST limit
        with patch('server.time.time',return_value=9000):
            for _ in range(15):
                self.assertEqual(self.c.post('/event',json={'name':'poster_save'},headers=headers).status_code,204)
            self.assertEqual(self.post(headers=headers).status_code,202)

    def test_catalog(self):
        import catalog
        with patch('catalog.search', return_value=[{'title':'A'}]) as lookup:
            r=self.c.post('/catalog', json={'platform':'netease','title':'A'})
            self.assertEqual(r.json()['songs'][0]['title'],'A')
            self.assertEqual(self.c.post('/catalog',json={'platform':'other','title':'A'}).status_code,400)
            lookup.assert_called_once()
        with patch('catalog._qq_lists_musicu', side_effect=OSError('blocked')), \
             patch('catalog._qq_lists_soso', return_value=[{'id':'123','name':catalog._clean_text('<em>周杰伦</em> &amp; 精选'),'count':99}]):
            res=catalog.qq_lists('周杰伦')
            self.assertEqual(res,[{'id':'123','name':'周杰伦 & 精选','count':99}])
        with patch('catalog.qq_lists', side_effect=ValueError('unavailable')):
            r=self.c.post('/catalog', json={'platform':'qq','kind':'playlist','title':'周杰伦'})
            self.assertEqual(r.status_code,502)
            self.assertIn('QQ 歌单搜索暂不可用',r.json()['error'])

    def test_handoff_consent_and_limit(self):
        data=dict(title='test',target='qq',tracks=[dict(title='Test',artists=['Example'])])
        headers={'origin':'https://songs.example'}
        with patch('soundiiz.create',return_value={'nbTracks':1}) as create:
            self.assertEqual(self.c.post('/handoff',json=data).status_code,403)
            self.assertEqual(self.c.post('/handoff',json=data,headers=headers).status_code,400)
            create.assert_not_called()
            data['consent']=True
            for _ in range(10):
                self.assertEqual(self.c.post('/handoff',json=data,headers=headers).status_code,200)
            self.assertEqual(self.c.post('/handoff',json=data,headers=headers).status_code,429)
            self.assertEqual(create.call_count,10)

    def test_render_origin(self):
        with patch.dict(os.environ,PUBLIC_ORIGIN='',RENDER_EXTERNAL_URL='https://test.onrender.com'):
            r=self.post(headers={'origin':'https://test.onrender.com'})
            self.assertEqual(r.status_code,202)

    def test_mobile_canonical_dedup(self):
        r=self.post('https://y.music.163.com/m/playlist?id=123&userid=excluded')
        self.assertEqual(r.json(),self.post().json())

    def test_limit(self):
        with patch('server.time.time',return_value=3000):
            for _ in range(12):
                self.assertEqual(self.post('bad').status_code,400)
            self.assertEqual(self.post().status_code,429)

    def test_duplicate(self):
        a=self.post().json()
        self.assertEqual(a,self.post(LINK+'&tracking=removed').json())


class TaskTest(unittest.IsolatedAsyncioTestCase):
    async def test_recovery(self):
        path=Path(self.enterContext(tempfile.TemporaryDirectory()))
        j=Jobs(path)
        token=j.submit('netease','123',LINK)
        j.db.execute("UPDATE jobs SET state='running'")
        j.db.close()
        j=Jobs(path)
        self.addCleanup(j.db.close)
        self.assertEqual(j.get(token)['state'],'queued')
        with patch('jobs.resolve_child',side_effect=[ConnectionError(),b'{}']) as worker:
            await j.run_one(0)
            self.assertEqual(worker.call_count,2)
        self.assertEqual(j.get(token)['state'],'ready')
        self.assertEqual(j.summary(7)['totals'].get('resolve_ok:netease'),1)
        self.assertEqual(j.submit('netease','123',LINK),token)
        j.db.execute("UPDATE jobs SET expires=0")
        j.clean()
        self.assertIsNone(j.get(token))

    async def test_bounds(self):
        j=Jobs(Path(self.enterContext(tempfile.TemporaryDirectory())))
        self.addCleanup(j.db.close)
        for i in range(12):
            j.submit('netease',str(i),LINK)
        with self.assertRaises(OverflowError):
            j.submit('qq','13',LINK)
        with patch('jobs.resolve_child',side_effect=ValueError()) as worker:
            await j.run_one(0)
            self.assertEqual(worker.call_count,1)
