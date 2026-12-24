"""SongPort: public playlist metadata only, Python 3.10+."""
import argparse
import json
import re
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import urlopen


def playlist_id(value):
    if re.fullmatch('[0-9]{1,20}', value):
        return value
    u = urlsplit(value)
    if u.scheme != 'https' or u.netloc not in ('music.163.com', 'y.music.163.com'):
        raise ValueError('Invalid NetEase URL')
    page = urlsplit(u.fragment) if u.path == '/' and u.fragment else u
    ids = parse_qs(page.query).get('id', [])
    if page.path not in ('/playlist', '/m/playlist') or len(ids) != 1 or not re.fullmatch('[0-9]{1,20}', ids[0]):
        raise ValueError('Invalid playlist ID')
    return ids[0]


def fetch(path, **fields):
    with urlopen('https://music.163.com/api/' + path, urlencode(fields).encode(), timeout=15) as response:
        data = json.load(response)
    if data.get('code') != 200:
        raise ValueError(f"NetEase response {data.get('code')}")
    return data


def resolve(link, request=fetch, progress=None):
    pid = playlist_id(link)
    p = request('v6/playlist/detail', id=pid, n=100)['playlist']
    ids = [str(item['id']) for item in p['trackIds']]
    if str(p['id']) != pid or len(ids) != p['trackCount']:
        raise ValueError('Playlist identity or count mismatch')
    records = {}

    def collect(songs):
        for song in songs:
            artists = [a['name'] for a in (song.get('ar') or song.get('artists') or []) if a.get('name')]
            if not artists or not song.get('name'):
                continue
            key = str(song['id'])
            records[key] = dict(id=key, title=song['name'], artist=' / '.join(artists),
                                artists=artists, album=(song.get('al') or song.get('album') or {}).get('name'),
                                seconds=(song.get('dt') or song.get('duration') or 0)/1000 or None)

    collect(p.get('tracks') or [])
    needed = list(dict.fromkeys(k for k in ids if k not in records))
    if progress: progress(len(ids)-len(needed),len(ids))
    for start in range(0,len(needed),50):
        batch = [{'id':int(k)} for k in needed[start:start+50]]
        collect(request('v3/song/detail', c=json.dumps(batch,separators=(',',':')))['songs'])
        if progress: progress(sum(k in records for k in ids),len(ids))
    missing = [i for i,k in enumerate(ids,1) if k not in records]
    if missing:
        raise ValueError(f'Missing positions: {missing}')
    return dict(id=pid, name=p['name'], count=len(ids), fetched=len(needed),
                tracks=[dict(position=i, **records[k]) for i,k in enumerate(ids,1)])


def compare(data, path):
    ref = Path(path).read_text(encoding='utf-8-sig').splitlines()
    lines = [r['title']+' - '+r['artist'] for r in data['tracks']]
    return [i+1 for i in range(max(len(ref),len(lines))) if ref[i:i+1]!=lines[i:i+1]]


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('link')
    cli.add_argument('--out',type=Path)
    cli.add_argument('--compare',nargs='+',default=[])
    args=cli.parse_args()
    try:
        data=resolve(args.link)
        print({k:v for k,v in data.items() if k!='tracks'})
        failed=False
        for path in args.compare:
            diff=compare(data,path)
            print(path,'different positions:',diff)
            failed |= bool(diff)
        if args.out:
            args.out.parent.mkdir(parents=True,exist_ok=True)
            args.out.write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
        sys.exit(2 if failed else 0)
    except (OSError,ValueError,KeyError,TypeError,AttributeError) as exc:
        sys.exit(f'Import stopped: {exc}')
