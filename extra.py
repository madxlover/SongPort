"""Read-only public metadata for Migu and Qishui."""
import json
from urllib.request import urlopen


def read(url):
    with urlopen(url, timeout=15) as r:
        return r.read().decode('utf8')


def track(row, pos, migu):
    key = row['songId' if migu else 'id']
    title = row['songName' if migu else 'name']
    artists = [a['name'] for a in row['singerList' if migu else 'artists'] if a.get('name')]
    if not key or not title or not artists:
        raise ValueError(f'Incomplete row {pos}')
    album = row.get('album')
    if isinstance(album, dict):
        album = album.get('name')
    duration = float(row.get('duration') or 0)
    return dict(position=pos, id=str(key), title=title, artists=artists,
                artist=' / '.join(artists), album=album,
                seconds=duration/(1 if migu else 1000) or None)


def migu(pid, fetch=read, progress=None):
    def data(path):
        d = json.loads(fetch('https://app.c.nf.migu.cn/'+path))
        if d.get('code') != '000000':
            raise ValueError('Migu unavailable')
        return d['data']
    meta = data('resource/playlist/v2.0?playlistId='+pid)
    total = int(meta['musicNum'])
    if str(meta['musicListId']) != pid or not 0 <= total <= 20000:
        raise ValueError('Unexpected playlist or count')
    rows, pages = [], set()
    for start in range(0, total, 50):
        page = data(f'MIGUM3.0/resource/playlist/song/v2.0?playlistId={pid}&pageNo={start//50+1}&pageSize=50')
        songs = page['songList']
        if int(page['totalCount']) != total or len(songs) != min(50,total-start):
            raise ValueError('Migu count changed or page truncated')
        signature = tuple(str(s['songId']) for s in songs)
        if signature in pages:
            raise ValueError('Repeated page; verify source')
        pages.add(signature)
        rows.extend(track(s,start+i,True) for i,s in enumerate(songs,1))
        if progress: progress(len(rows),total)
    return dict(name=meta['title'],expected=total,tracks=rows)


def qishui(pid, fetch=read):
    html = fetch('https://music.douyin.com/qishui/share/playlist?playlist_id='+pid)
    payload = html.partition('_ROUTER_DATA = ')[2]
    page = json.JSONDecoder().raw_decode(payload.lstrip())[0]['loaderData']['playlist_page']
    meta = page['playlistInfo']
    if str(meta['id']) != pid:
        raise ValueError('Wrong playlist')
    rows = [track(item['entity']['track'],i,False) for i,item in enumerate(page['medias'],1)]
    return dict(name=meta['title'],expected=int(meta['count_tracks']),tracks=rows)

def visible(platform, text):
    import re
    lines = [s.strip() for s in text.splitlines() if s.strip()]
    if platform == 'bodian':
        start = next((i for i,s in enumerate(lines) if re.fullmatch(r'全部单曲[（(]\d+[）)]',s)),None)
        if start is None:
            raise ValueError('No public track count')
        count = int(re.search(r'\d+',lines[start])[0])
        end = lines.index('收藏歌单',start)
        fields = lines[start+1:end]
        if not fields or len(fields)!=2*count:
            raise ValueError('Incomplete or ambiguous Bodian list')
        pairs = list(zip(fields[::2],fields[1::2]))
        title = lines[0]
    else:
        title = next((s[3:] for s in lines if s.startswith('名称：')),None)
        if not title:
            raise ValueError('No public playlist title')
        count = None
        pairs = []
        i = lines.index('全选')+1
        while i < len(lines) and lines[i].isdigit():
            if int(lines[i])!=len(pairs)+1 or i+1>=len(lines):
                raise ValueError('Unexpected song index')
            artist,sep,name = lines[i+1].partition(' - ')
            if not sep or not artist or not name:
                raise ValueError('Unexpected song format')
            pairs.append((name,artist))
            i+=2
        if not pairs:
            raise ValueError('No songs visible')
    return dict(name=title,expected=count,tracks=[
        dict(position=i,title=name,artist=artist,id=None,album=None,artists=None,seconds=None)
        for i,(name,artist) in enumerate(pairs,1)])


def browser_list(platform,pid):
    try:
        from playwright.sync_api import sync_playwright, Error
    except ImportError:
        raise ValueError('Browser adapters require Playwright and Chrome') from None
    url = ('https://h5app.kuwo.cn/m/bodian/collection.html?playlistId='+pid+'&source=5'
           if platform=='bodian' else 'https://www.kugou.com/yy/special/single/'+pid+'.html')
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel='chrome',args=['--disable-gpu'])
            page = browser.new_page(service_workers='block')
            page.route('**/*',lambda r:r.abort() if r.request.resource_type in ('media','image','font') else r.continue_())
            page.goto(url,wait_until='domcontentloaded',timeout=20000)
            marker = '全部单曲' if platform=='bodian' else '全选'
            page.get_by_text(marker).first.wait_for(timeout=8000)
            page.wait_for_timeout(1500)
            text = page.locator('body').inner_text()
            browser.close()
            return visible(platform,text)
    except Error as e:
        raise ValueError('Browser could not load public list') from e
