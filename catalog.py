"""Explicit single-title lookups. Return only whitelisted metadata."""
import html
import json
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen

HEADERS = {
    'Referer': 'https://y.qq.com/',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
}


def _clean_text(value):
    return html.unescape(re.sub(r'<[^>]+>', '', str(value or ''))).strip()


def search(platform, title):
    if platform == 'netease':
        req = Request('https://music.163.com/api/search/get/web',
                      urlencode(dict(s=title, type=1, limit=10)).encode())
    elif platform == 'qq':
        query = {'req': {'module': 'music.search.SearchCgiService',
                         'method': 'DoSearchForQQMusicDesktop',
                         'param': dict(query=title, search_type=0, num_per_page=10, page_num=1)}}
        req = Request('https://u.y.qq.com/cgi-bin/musicu.fcg', json.dumps(query).encode(),
                      {'Content-Type':'application/json'})
    else:
        raise ValueError('unsupported platform')
    with urlopen(req, timeout=8) as response:
        data = json.load(response)
    if platform == 'netease':
        if data.get('code') != 200:
            raise ValueError('unavailable')
        songs = data['result'].get('songs', [])
    else:
        if data.get('code') != 0 or data['req'].get('code') != 0:
            raise ValueError('unavailable')
        songs = data['req']['data']['body']['song']['list']
    result = []
    for song in songs[:10]:
        artists = [a['name'] for a in (song.get('artists') or song.get('singer') or []) if a.get('name')]
        name = song.get('songname') or song.get('title') or song.get('name')
        if not artists or not name or not song.get('id'):
            continue
        result.append(dict(title=name, artist=' / '.join(artists), artists=artists,
                           id=str(song['id']), album=(song.get('album') or {}).get('name'),
                           seconds=song.get('interval') or (song.get('duration') or 0)/1000,
                           platform=platform))
    return result


def _qq_lists_musicu(title):
    query = {'req': {'module': 'music.search.SearchCgiService',
                     'method': 'DoSearchForQQMusicDesktop',
                     'param': dict(query=title, search_type=3, num_per_page=10, page_num=1)}}
    req = Request('https://u.y.qq.com/cgi-bin/musicu.fcg', json.dumps(query).encode(),
                  {'Content-Type':'application/json'})
    with urlopen(req, timeout=8) as response:
        data = json.load(response)
    if data.get('code') != 0 or data['req'].get('code') != 0:
        raise ValueError('unavailable')
    return [dict(id=str(r['dissid']),name=_clean_text(r.get('dissname')),count=r.get('song_count',0))
            for r in data['req']['data']['body']['songlist']['list'][:10]
            if str(r.get('dissid','')).isdigit()]


def _qq_lists_soso(title):
    qs = urlencode({
        'remoteplace': 'txt.yqq.playlist',
        'query': title,
        'page_no': 0,
        'num_per_page': 10,
        'format': 'json',
        'inCharset': 'utf8',
        'outCharset': 'utf-8',
    })
    req = Request('https://c.y.qq.com/soso/fcgi-bin/client_music_search_songlist?' + qs, headers=HEADERS)
    with urlopen(req, timeout=8) as response:
        data = json.loads(response.read().decode('utf-8', 'replace'))
    if data.get('code') != 0:
        raise ValueError('unavailable')
    return [dict(id=str(r['dissid']),name=_clean_text(r.get('dissname')),count=r.get('song_count',0))
            for r in data.get('data',{}).get('list',[])[:10]
            if str(r.get('dissid','')).isdigit()]


def qq_lists(title):
    last_error = None
    for fetcher in (_qq_lists_musicu, _qq_lists_soso):
        try:
            items = fetcher(title)
            if items:
                return items
        except Exception as exc:
            last_error = exc
    if last_error:
        raise last_error
    return []
