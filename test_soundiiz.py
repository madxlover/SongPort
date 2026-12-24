import json
import time
import unittest
from unittest.mock import patch
import soundiiz


class HandoffTests(unittest.TestCase):
    def setUp(self):
        self.data=dict(target='qq',title='test',consent=True,
                       tracks=[dict(title='Demo',artists=['A'],id=123,sourceName='private')])

    def test_minimal(self):
        self.assertEqual(soundiiz.payload(self.data),dict(destination='qqmusic',title='test',
                         tracklist=[dict(title='Demo',artists=['A'])]))
        self.assertEqual(soundiiz.payload(dict(self.data,target='netease'))['destination'],'neteasemusic')

    def test_invalid(self):
        for override in [dict(consent=False),dict(tracks=[]),dict(tracks=self.data['tracks']*201),dict(title='')]:
            with self.assertRaises(ValueError):
                soundiiz.payload(dict(self.data,**override))

    @patch('soundiiz.build_opener')
    def test_bad_links(self,opener):
        body=soundiiz.payload(self.data)
        base=dict(status='success',nbTracks=1,expiresAt=int(time.time())+300,
                  shareUrl='https://soundiiz.com/go/import-playlist/test')
        for override in [dict(nbTracks=0),dict(expiresAt=1),dict(shareUrl='https://example.com/')]:
            opener.return_value.open.return_value.__enter__.return_value.read.return_value=json.dumps(dict(base,**override)).encode()
            with self.assertRaises(ValueError):
                soundiiz.create(body)
