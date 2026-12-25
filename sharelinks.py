"""Mobile share text to a canonical public playlist. No arbitrary redirect fetches."""
import json
import re
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, unquote, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

BASE = {
    'netease':'https://music.163.com/playlist?id=',
    'qq':'https://y.qq.com/n/ryqq/playlist/',
    'qishui':'https://music.douyin.com/qishui/share/playlist?playlist_id=',
    'migu':'https://music.migu.cn/v5/#/playlist?playlistId=',
    'bodian':'https://h5app.kuwo.cn/m/bodian/collection.html?playlistId=',
    'kuwo':'https://www.kuwo.cn/playlist_detail/',
    'kugou':'https://www.kugou.com/yy/special/single/',
}
HOSTS = {
    'netease':'music.163.com y.music.163.com m.music.163.com 163cn.tv 163cn.com',
    'qq':'y.qq.com i.y.qq.com i2.y.qq.com c6.y.qq.com c.y.qq.com u.y.qq.com u6.y.qq.com music.qq.com',
    'qishui':'music.douyin.com qishui.douyin.com',
    'migu':'music.migu.cn app.c.nf.migu.cn',
    'bodian':'h5app.kuwo.cn bodian.kuwo.cn',
    'kuwo':'kuwo.cn www.kuwo.cn m.kuwo.cn t.kuwo.cn',
    'kugou':'www.kugou.com m.kugou.com m2.kugou.com m3ws.kugou.com kugou.com t.kugou.com t1.kugou.com activity.kugou.com',
}
PROVIDERS={host:name for name,hosts in HOSTS.items() for host in hosts.split()}
TOKEN=r'[a-zA-Z0-9_-]{3,128}'
URL=re.compile(r'https?://[^\s<>，。、；【】「」《》“”"（）\u200b\ufeff]+',re.I)
DESKTOP_UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
QQ_DOWNLOAD_ERR='这是 QQ 音乐自动跳转后的下载页链接，歌单编号已在跳转时丢失。请不要在浏览器中打开，直接粘贴 App 分享文字；或点「QQ 音乐歌单查找」用歌单名/ID 导入。'
QQ_HTML_URL=re.compile(r'https?://(?:[a-z0-9-]+\.)?(?:y|music)\.qq\.com/[^\s"\'<>]+',re.I)
QQ_NESTED_KEYS=('scheme','android_schema','ios_scheme','source','url','surl','redirect','redirect_url','target_url')
QQ_PLAYLIST_KEYS=('disstid','dissid','playlistId','playlist_id','tid')
QQ_APP_ID='414603431'


class ShareError(ValueError):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None


def redirect(url):
    req=Request(url,headers={'User-Agent':DESKTOP_UA})
    try:
        with build_opener(NoRedirect).open(req,timeout=5) as resp:
            u=urlsplit(url)
            if resp.status==200 and u.netloc.lower() in ('c6.y.qq.com','c.y.qq.com'):
                body=resp.read(16384).decode('utf8','ignore')
                m=QQ_HTML_URL.search(body)
                if m:
                    return m.group(0).replace('&amp;','&')
            raise ShareError('短链没有跳转，请在 App 内重新分享公开歌单或使用完整链接。')
    except HTTPError as exc:
        with exc:
            if exc.code in (301,302,303,307,308) and exc.headers.get('Location'):
                return urljoin(url,exc.headers['Location'])
        raise ShareError('短链不可用，请重新分享歌单。') from None
    except (URLError,OSError):
        raise ShareError('短链访问失败，请稍后重试或改用完整链接。') from None


def canonical(platform,pid):
    return BASE[platform]+pid+('.html' if platform=='kugou' else '')


def _id(query,*keys):
    values=[v for k in keys for v in query.get(k,[])]
    if len(values)==1 and values[0].strip('0') and re.fullmatch('[0-9]{1,20}',values[0]):
        return values[0]
    raise ShareError('歌单编号缺失或重复，请重新复制分享链接。')


def _is_qq_app_store(u,q):
    host=u.netloc.lower()
    path=u.path.lower()
    if host=='a.app.qq.com':
        if 'com.tencent.qqmusic' in q.get('pkgname',[]):
            return True
        return any('qqmusic://' in v.lower() for vals in q.values() for v in vals)
    if host=='apps.apple.com' and QQ_APP_ID in path:
        return True
    return False


def _is_qq_download(u):
    host=u.netloc.lower()
    path=u.path.lower()
    if host=='music.qq.com' and ('/unilink/' in path or '/download' in path):
        return True
    if host in ('y.qq.com','i.y.qq.com','i2.y.qq.com') and ('/download' in path or path.startswith('/m/client/intro')):
        return True
    return False


def _valid_pid(val):
    s=str(val)
    return s if s.strip('0') and re.fullmatch('[0-9]{1,20}',s) else None


def _qq_try_id(query,*keys):
    values=[v for k in keys for v in query.get(k,[])]
    if not values:
        return None
    if len(values)==1 and _valid_pid(values[0]):
        return values[0]
    raise ShareError('歌单编号缺失或重复，请重新复制分享链接。')


def _qq_extract_playlist(link,depth=0):
    if depth>2 or not isinstance(link,str):
        return None
    text=link.strip().replace('&amp;','&')
    u=urlsplit(text)
    scheme=u.scheme.lower()
    host=u.netloc.lower()
    path=u.path.rstrip('/')
    q=parse_qs(u.query,keep_blank_values=True,max_num_fields=100)
    if scheme=='qqmusic' and host=='qq.com':
        low_path=path.lower()
        is_pl=any(p in low_path for p in ('/ui/gedan','/media/playsonglist','/ui/playlist','/details/playlist'))
        is_non_pl=any(p in low_path for p in ('/song','/album','/mv','/singer','/artist','/radio')) and not is_pl
        if is_non_pl:
            return None
        pid=_qq_try_id(q,*QQ_PLAYLIST_KEYS)
        if pid:
            return 'qq',pid
        if is_pl:
            pid=_qq_try_id(q,'id')
            if pid:
                return 'qq',pid
        for raw_p in q.get('p',[]):
            if len(raw_p)>2048:
                continue
            try:
                data=json.loads(raw_p)
            except (ValueError,TypeError):
                try:
                    data=json.loads(unquote(raw_p))
                except (ValueError,TypeError):
                    data=None
            if isinstance(data,dict):
                for k in QQ_PLAYLIST_KEYS:
                    if k in data:
                        p=_valid_pid(data[k])
                        if p:
                            return 'qq',p
                if (is_pl or str(data.get('type','')).lower() in ('playlist','gedan','taoge','diss')) and 'id' in data:
                    p=_valid_pid(data['id'])
                    if p:
                        return 'qq',p
                for k in ('url','source','content'):
                    if isinstance(data.get(k),str):
                        found=_qq_extract_playlist(data[k],depth+1)
                        if found:
                            return found
        for k in QQ_NESTED_KEYS:
            for val in q.get(k,[]):
                candidate=val if '://' in val else unquote(val)
                if '://' in candidate:
                    found=_qq_extract_playlist(candidate,depth+1)
                    if found:
                        return found
        return None
    if scheme not in ('https','http'):
        return None
    if host=='apps.apple.com' and QQ_APP_ID in path.lower():
        raise ShareError(QQ_DOWNLOAD_ERR)
    if _is_qq_app_store(u,q) or _is_qq_download(u):
        pid=_qq_try_id(q,*QQ_PLAYLIST_KEYS)
        if pid:
            return 'qq',pid
        raw_ids=q.get('id',[])
        if len(raw_ids)==1 and _valid_pid(raw_ids[0]) and raw_ids[0]!=QQ_APP_ID:
            return 'qq',raw_ids[0]
        for k in QQ_NESTED_KEYS:
            for val in q.get(k,[]):
                candidate=val if '://' in val else unquote(val)
                if '://' in candidate:
                    found=_qq_extract_playlist(candidate,depth+1)
                    if found:
                        return found
        raise ShareError(QQ_DOWNLOAD_ERR)
    if host not in HOSTS['qq'].split():
        return None
    m=re.fullmatch(r'/n/(?:ryqq(?:_v2)?|yqq)/playlist/([0-9]{1,20})(?:\.html)?',path)
    if m:
        return 'qq',m[1]
    if re.fullmatch(r'/n3/(?:[^/]+/)*details/(?:playlist|taoge)\.html',path):
        return 'qq',_id(q,'id',*QQ_PLAYLIST_KEYS)
    if re.fullmatch(r'/(?:n2?/m/share/(?:details/)?(?:taoge|playlist)\.html|v8/playsquare/(?:playlist|taoge)\.html|n/ryqq(?:_v2)?/playlist)',path):
        return 'qq',_id(q,'id',*QQ_PLAYLIST_KEYS)
    return None


def parse(link,follow=redirect):
    if not isinstance(link,str) or len(link)>4096 or any(ord(c)<32 for c in link):
        raise ShareError('链接无效。')
    provider=None
    visited=set()
    for _ in range(5):
        cleaned=link.strip().replace('&amp;','&')
        u=urlsplit(cleaned)
        scheme=u.scheme.lower()
        host=u.netloc.lower()
        q=parse_qs(u.query,keep_blank_values=True,max_num_fields=100)
        if scheme=='qqmusic' and host=='qq.com' and provider in (None,'qq'):
            found=_qq_extract_playlist(cleaned)
            if found:
                return found
            raise ShareError('未识别到歌单，请分享整个公开歌单，单曲和专辑暂不支持。')
        if scheme in ('https','http') and provider in (None,'qq') and _is_qq_app_store(u,q):
            found=_qq_extract_playlist(cleaned)
            if found:
                return found
            raise ShareError(QQ_DOWNLOAD_ERR)
        name=PROVIDERS.get(host)
        if not name or scheme not in ('https','http') or (provider and provider!=name):
            raise ShareError('仅支持已接入音乐平台的公开歌单链接。')
        provider=name
        if u.path in ('','/','/v5/','/v5') and u.fragment.startswith('/'):
            u=urlsplit(u.fragment)
            if u.netloc: raise ShareError('无效分享地址。')
        path=u.path.rstrip('/')
        q=parse_qs(u.query,keep_blank_values=True,max_num_fields=100)
        short=None
        if name=='netease':
            if host in ('163cn.tv','163cn.com'):
                if re.fullmatch('/'+TOKEN,path): short=path
            elif path in ('/playlist','/m/playlist','/m/playlist/detail'):
                return name,_id(q,'id')
        elif name=='qq':
            found=_qq_extract_playlist(cleaned)
            if found:
                return found
            if path=='/base/fcgi-bin/u' and len(q.get('__',[]))==1 and re.fullmatch(TOKEN,q['__'][0]):
                short=path+'?__='+q['__'][0]
        elif name=='qishui':
            if path=='/qishui/share/playlist':return name,_id(q,'playlist_id')
            if host=='qishui.douyin.com' and re.fullmatch('/s/'+TOKEN,path):short=path+'/'
        elif name=='kuwo':
            m=re.fullmatch(r'/(?:newh5app/)?playlist_detail/([0-9]{1,20})',path)
            if m:return name,m[1]
            if path in ('/newh5/playlist/content','/newh5app/playlist/content','/playlist/index','/playlist_detail'):
                return name,_id(q,'pid','id','playlistId')
            if re.fullmatch('/s/'+TOKEN,path) or (host=='t.kuwo.cn' and re.fullmatch('/'+TOKEN,path)):short=path
        elif name=='migu':
            m=re.fullmatch(r'/v3/music/playlist/([0-9]{1,20})',path)
            if m:return name,m[1]
            if path in ('/playlist','/v5/playlist','/resource/playlist/v2.0'):
                return name,_id(q,'playlistId','musicListId')
        elif name=='bodian' and path=='/m/bodian/collection.html':
            return name,_id(q,'playlistId','playListId','pid')
        elif name=='kugou':
            m=re.fullmatch(r'/(?:yy/special/single|songlist)/([0-9]{1,20})(?:\.html)?',path)
            if m:return name,m[1]
            if path in ('/share/index.html','/share/zlist.html') and 'specialid' in q:return name,_id(q,'specialid')
            if host in ('t.kugou.com','t1.kugou.com') and re.fullmatch('/'+TOKEN,path):short=path
            if 'gcid_' in path or 'global_specialid' in q:
                raise ShareError('暂不支持酷狗字符型歌单编号，请提供数字歌单链接或导入文件。')
        if not short:
            raise ShareError('未识别到歌单，请分享整个公开歌单，单曲和专辑暂不支持。')
        url='https://'+host+short
        if url in visited or len(visited)>=4:
            raise ShareError('分享链接跳转过多，请使用完整歌单地址。')
        visited.add(url)
        link=follow(url)
    raise ShareError('分享链接无效。')
