"""Mobile share text to a canonical public playlist. No arbitrary redirect fetches."""
import re
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, build_opener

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
    'qq':'y.qq.com i.y.qq.com i2.y.qq.com c6.y.qq.com c.y.qq.com u.y.qq.com u6.y.qq.com',
    'qishui':'music.douyin.com qishui.douyin.com',
    'migu':'music.migu.cn app.c.nf.migu.cn',
    'bodian':'h5app.kuwo.cn bodian.kuwo.cn',
    'kuwo':'kuwo.cn www.kuwo.cn m.kuwo.cn t.kuwo.cn',
    'kugou':'www.kugou.com m.kugou.com m2.kugou.com m3ws.kugou.com kugou.com t.kugou.com t1.kugou.com activity.kugou.com',
}
PROVIDERS={host:name for name,hosts in HOSTS.items() for host in hosts.split()}
TOKEN=r'[a-zA-Z0-9_-]{3,128}'
URL=re.compile(r'https?://[^\s<>，。、；【】「」《》“”"（）\u200b\ufeff]+',re.I)


class ShareError(ValueError):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None


def redirect(url):
    try:
        with build_opener(NoRedirect).open(url,timeout=5):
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


def parse(link,follow=redirect):
    if not isinstance(link,str) or len(link)>4096 or any(ord(c)<32 for c in link):
        raise ShareError('链接无效。')
    provider=None
    visited=set()
    for _ in range(5):
        u=urlsplit(link.strip().replace('&amp;','&'))
        host=u.netloc.lower()
        name=PROVIDERS.get(host)
        if not name or u.scheme not in ('https','http') or (provider and provider!=name):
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
            m=re.fullmatch(r'/n/(?:ryqq(?:_v2)?|yqq)/playlist/([0-9]{1,20})(?:\.html)?',path)
            if m:return name,m[1]
            if re.fullmatch(r'/(?:n2?/m/share/(?:details/)?(?:taoge|playlist)\.html|v8/playsquare/(?:playlist|taoge)\.html|n/ryqq(?:_v2)?/playlist)',path):
                return name,_id(q,'id','disstid','dissid','playlistId')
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
