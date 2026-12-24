"""Temporary user-confirmed handoff, never an account write."""
import json
import re
import time
from urllib.request import HTTPRedirectHandler, Request, build_opener

DESTINATIONS = {'qq':'qqmusic','netease':'neteasemusic','apple':'applemusicapp','spotify':'spotify'}
ENDPOINT = 'https://soundiiz.com/go/import-playlist'


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def field(value, limit=512):
    if not isinstance(value, str) or not 0 < len(value.strip()) <= limit:
        raise ValueError()
    return value.strip()


def payload(data):
    if not isinstance(data, dict) or data.get('consent') is not True:
        raise ValueError()
    rows = data.get('tracks')
    if not isinstance(rows, list) or not 1 <= len(rows) <= 200:
        raise ValueError()
    tracks = []
    for r in rows:
        artists = r['artists']
        if not isinstance(artists,list) or not 1 <= len(artists) <= 50:
            raise ValueError()
        item = dict(title=field(r['title']), artists=[field(x) for x in artists])
        if r.get('album'):
            item['album'] = field(r['album'])
        tracks.append(item)
    return dict(title=field(data['title'],120), destination=DESTINATIONS[data['target']], tracklist=tracks)


def create(body):
    request = Request(ENDPOINT, json.dumps(body,ensure_ascii=False).encode(),
                      {'Content-Type':'application/json','User-Agent':'SongPort/0.5'})
    with build_opener(NoRedirect).open(request,timeout=15) as response:
        d = json.loads(response.read(65536))
    if not isinstance(d,dict) or d.get('status')!='success' or d.get('nbTracks')!=len(body['tracklist']):
        raise ValueError()
    url = d.get('shareUrl')
    if not isinstance(url,str) or not re.fullmatch(re.escape(ENDPOINT)+r'/[a-zA-Z0-9_-]+',url):
        raise ValueError()
    expires = int(d['expiresAt'])
    if expires<=time.time():
        raise ValueError()
    return dict(shareUrl=url,expiresAt=expires,nbTracks=d['nbTracks'])
