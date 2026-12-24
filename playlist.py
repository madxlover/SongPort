"""Public playlist adapters. Only fetch metadata from fixed HTTPS hosts."""
import argparse
import html
import json
import re
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from urllib.request import Request, urlopen
import netease
import extra


def numeric(query, key):
    ids = parse_qs(query).get(key, [])
    if len(ids) != 1 or not re.fullmatch('[0-9]{1,20}', ids[0]):
        raise ValueError('Invalid playlist id')
    return ids[0]


def source(link):
    u = urlsplit(link)
    if u.scheme != 'https':
        raise ValueError('HTTPS playlist URL required')
    if u.netloc in ('music.163.com', 'y.music.163.com'):
        return 'netease', netease.playlist_id(link)
    if u.netloc == 'h5app.kuwo.cn' and u.path == '/m/bodian/collection.html':
        return 'bodian', numeric(u.query, 'playlistId')
    if u.netloc == 'www.kugou.com':
        match = re.fullmatch(r'/yy/special/single/([0-9]{1,20})[.]html', u.path)
        if match:
            return 'kugou', match[1]
    if u.netloc == 'music.migu.cn' and u.path == '/v5/' and u.fragment:
        route = urlsplit(u.fragment)
        if route.path == '/playlist':
            return 'migu', numeric(route.query, 'playlistId')
    if u.netloc == 'music.douyin.com' and u.path == '/qishui/share/playlist':
        return 'qishui', numeric(u.query, 'playlist_id')
    if u.netloc == 'y.qq.com':
        m = re.fullmatch(r'/n/ryqq(?:_v2)?/playlist/([0-9]{1,20})/?', u.path)
        if m:
            return 'qq', m[1]
    if u.netloc == 'www.kuwo.cn':
        m = re.fullmatch(r'/playlist_detail/([0-9]{1,20})/?', u.path)
        if m:
            return 'kuwo', m[1]
        if u.path == '/newh5/playlist/content':
            ids = parse_qs(u.query).get('pid', [])
            if len(ids)==1 and re.fullmatch('[0-9]{1,20}',ids[0]):
                return 'kuwo', ids[0]
    raise ValueError('Unsupported playlist URL')


def qq(pid, payload):
    if payload['code'] != 0:
        raise ValueError('QQ unavailable')
    p = payload['cdlist'][0]
    if str(p['disstid']) != pid or len(p['songlist']) != int(p['songnum']):
        raise ValueError('QQ identity or count mismatch')
    rows = []
    for i, s in enumerate(p['songlist'],1):
        artists = [html.unescape(a['name']) for a in s['singer'] if a.get('name')]
        if not artists or not s['songname'] or not s['songid']:
            raise ValueError(f'Incomplete track {i}')
        rows.append(dict(position=i,id=str(s['songid']),title=html.unescape(s['songname']),
                         baseTitle=html.unescape(s.get('songorig') or s['songname']),
                         artists=artists,artist=' / '.join(artists),
                         album=html.unescape(s.get('albumname') or ''),seconds=s.get('interval')))
    return dict(name=html.unescape(p['dissname']),tracks=rows)


def kuwo(pid, page):
    name = re.search(r'data-pid="'+pid+r'"\s+data-ptitle="([^"]+)"',page)
    blocks = re.findall(r'<li class="singBox"([^>]*>.*?)</li>',page,re.S)
    if not name or not blocks or len(blocks)!=page.count('class="singBox"'):
        raise ValueError('Unrecognized Kuwo page')
    rows = []
    for i, block in enumerate(blocks,1):
        mid = re.search(r'\bmid="([0-9]+)"',block)
        title = re.search(r'<p>([^<]+)</p>',block)
        label = re.search(r'<p class="singName">([^<]+)</p>',block)
        if not (mid and title and label):
            raise ValueError(f'Incomplete Kuwo row {i}')
        t = html.unescape(title[1]).strip()
        credit, _, _ = html.unescape(label[1]).partition('-')
        rows.append(dict(position=i,id=mid[1],title=t,artist=credit.strip(),
                         artists=None,album=None,seconds=None,
                         rawCredit=html.unescape(label[1])))
    return dict(name=html.unescape(name[1]),tracks=rows)


def resolve(link, progress=None):
    platform, pid = source(link)
    if platform=='netease':
        data=netease.resolve(pid, progress=progress)
    elif platform in ('bodian','kugou'):
        data=extra.browser_list(platform,pid)
    elif platform in ('migu','qishui'):
        data = extra.migu(pid, progress=progress) if platform=='migu' else extra.qishui(pid)
    elif platform=='qq':
        url='https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid='+pid+'&format=json'
        with urlopen(Request(url,headers={'Referer':'https://y.qq.com/'}),timeout=15) as r:
            data=qq(pid,json.load(r))
    else:
        with urlopen('https://www.kuwo.cn/newh5/playlist/content?pid='+pid,timeout=15) as r:
            data=kuwo(pid,r.read().decode())
    data.update(platform=platform,id=pid,count=len(data['tracks']),
                status='preview-only' if platform in ('kuwo','qishui','kugou') else 'source-count-matched')
    return data


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('link')
    cli.add_argument('--out',type=Path)
    cli.add_argument('--compare',type=Path)
    args=cli.parse_args()
    try:
        result=resolve(args.link)
        print(result['platform'],result['count'],result.get('expected'),result['status'])
        diff=netease.compare(result,args.compare) if args.compare else []
        if args.compare:
            print('Differences:',diff)
        if args.out:
            args.out.parent.mkdir(parents=True,exist_ok=True)
            args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
        raise SystemExit(2 if diff else 3 if result['status']=='preview-only' else 0)
    except (ValueError,KeyError,TypeError,AttributeError,IndexError,OSError) as e:
        raise SystemExit(f'Stopped: {e}')
