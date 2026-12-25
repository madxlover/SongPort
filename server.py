import argparse
import asyncio
import os
import secrets
import time
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit

import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, Response

import playlist
import sharelinks
import catalog
import apple
import soundiiz
from urllib.error import HTTPError
from jobs import Jobs, ROOT
from workbook import excel


@asynccontextmanager
async def lifespan(app):
    jobs = Jobs(Path(os.getenv('DATA_DIR', ROOT/'runtime')), os.getenv('BROWSER_ENABLED','1')=='1',
                max(30,min(900,int(os.getenv('RESULT_TTL','300')))))
    app.state.jobs = jobs
    app.state.rates = {}
    app.state.imports = []
    app.state.apple_searches = []
    app.state.excel = asyncio.Lock()
    app.state.short_slots=asyncio.Semaphore(3)
    app.state.lookup = asyncio.Semaphore(2)
    tasks = [asyncio.create_task(jobs.cleanup())]
    for lane in ([0,0,1] if jobs.browser else [0,0]):
        tasks.append(asyncio.create_task(jobs.loop(lane)))
    app.state.tasks = tasks
    try:
        yield
    finally:
        for task in tasks: task.cancel()
        await asyncio.gather(*tasks,return_exceptions=True)
        jobs.db.close()


app = FastAPI(lifespan=lifespan,docs_url=None,redoc_url=None,openapi_url=None)


def error(message,status):
    return JSONResponse({'error':message},status_code=status)


ALLOWED_EVENTS = frozenset({
    'poster_solo','poster_duet','poster_save','poster_share',
    'invite_duet','invite_open','qq_inline_pick'
})


def allowed(request):
    now = int(time.time()/60)
    rates = request.app.state.rates
    if rates.get('window') != now:
        rates.clear()
        rates['window'] = now
    ip = request.client.host if request.client else 'unknown'
    if request.url.path == '/event':
        key = (ip, 'event')
        rates[key] = rates.get(key, 0) + 1
        return rates[key] <= 30
    read = request.method=='GET'
    key = (ip,read)
    rates[key] = rates.get(key,0)+1
    return rates[key] <= (240 if read else 12)


@app.middleware('http')
async def guard(request: Request, call_next):
    if request.method=='POST':
        origin = request.headers.get('origin')
        expected = os.getenv('PUBLIC_ORIGIN') or os.getenv('RENDER_EXTERNAL_URL','').rstrip('/') or f"{request.url.scheme}://{request.headers.get('host','')}"
        if origin and origin != expected:
            return error('来源不匹配，请从本站重新打开。',403)
        if request.headers.get('content-type','').split(';')[0].lower()!='application/json':
            return error('只接受 JSON 请求。',415)
        size = request.headers.get('content-length','')
        max_len = {'/excel':12000000,'/handoff':512000,'/event':256}.get(request.url.path,8192)
        if len(size)>9 or not size.isdigit() or not 0<int(size)<=max_len:
            return error('请求过大或缺少长度。',413)
    if request.method=='POST' or request.url.path.startswith('/jobs/'):
        if not allowed(request):
            return error('请求过于频繁，请一分钟后重试。',429)
    response = await call_next(request)
    response.headers.update({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
        'Referrer-Policy':'no-referrer','Content-Security-Policy':
        "default-src 'self'; img-src 'self' blob: data: https://*.mzstatic.com; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
    if request.url.path=='/' and apple.configured(str(request.base_url).rstrip('/')):
        response.headers['Content-Security-Policy'] += (
            "; script-src 'self' https://js-cdn.music.apple.com; "
            "connect-src 'self' https://*.apple.com; frame-src https://*.apple.com; "
            "style-src 'self' 'unsafe-inline' https://*.apple.com")
    return response


@app.get('/apple/status')
async def apple_status(request:Request):
    return {'configured':apple.configured(str(request.base_url).rstrip('/'))}


@app.post('/apple/token')
async def developer_token(request:Request):
    origin=request.headers.get('origin')
    if not origin or not apple.configured(origin):
        return error('未配置 Apple 开发者凭据。',503)
    try:
        return {'token':apple.mint(origin)}
    except Exception:
        return error('请检查 MusicKit 签名配置。',503)


@app.post('/apple/preview')
async def preview(request:Request):
    try:
        body=await request.json()
        country,term=body['country'],body['term']
        if country not in ('cn','us','hk','jp','gb') or not isinstance(term,str) or not 0<len(term.strip())<=200:
            raise ValueError()
    except (TypeError,KeyError,ValueError):
        return error('请检查地区和歌名。',400)
    now=time.monotonic()
    recent=app.state.apple_searches
    recent[:]=[t for t in recent if now-t<60]
    if len(recent)>=18:
        return error('公开检索频率有限，请稍后再试。',429)
    recent.append(now)
    try:
        return {'items':await asyncio.to_thread(apple.itunes,term.strip(),country)}
    except Exception:
        return error('未能查询 iTunes，请稍后再试。',502)


def _support_url():
    raw = os.getenv('SUPPORT_URL', '').strip()
    if not raw or len(raw) > 300:
        return ''
    parsed = urlsplit(raw)
    if parsed.scheme == 'https' and parsed.netloc:
        return raw
    return ''


@app.get('/healthz')
async def health():
    ok = all(not t.done() for t in app.state.tasks)
    try: app.state.jobs.db.execute('SELECT 1').fetchone()
    except Exception: ok = False
    payload = {'ok':ok,'version':'1.0','browser':app.state.jobs.browser}
    support = _support_url()
    if support:
        payload['support'] = support
    return JSONResponse(payload,status_code=200 if ok else 503)


@app.post('/resolve')
async def enqueue(request: Request):
    try:
        link = (await request.json())['url']
        if not isinstance(link,str) or len(link)>4096 or any(ord(c)<32 for c in link):
            raise ValueError()
        async with app.state.short_slots:
            source,pid = await asyncio.to_thread(playlist.source,link)
        link=sharelinks.canonical(source,pid)
        token = app.state.jobs.submit(source,pid,link)
        return JSONResponse({'job':token},status_code=202)
    except sharelinks.ShareError as exc:
        return error(str(exc),400)
    except NotImplementedError:
        return error('此部署未启用浏览器解析，请使用本地完整版。',503)
    except OverflowError:
        return error('队列已满，请稍后重试。',429)
    except (TypeError,KeyError,ValueError):
        return error('请粘贴受支持的公开歌单链接。',400)


@app.get('/jobs/{token}')
async def status(token:str):
    row = app.state.jobs.get(token)
    if not row: return error('任务已过期，请重新解析。',404)
    if row['state']=='ready':
        return Response(row['result'],media_type='application/json')
    if row['state']=='failed':
        return error('获取失败，请检查歌单是否公开或稍后重试。',422)
    return JSONResponse({k:row[k] for k in ('state','done','total')},status_code=202)


@app.post('/catalog')
async def lookup(request: Request):
    try:
        data = await request.json()
        platform, title = data['platform'], data['title']
        if platform not in ('qq','netease') or not isinstance(title,str) or not 1 <= len(title.strip()) <= 160:
            raise ValueError()
    except (ValueError, TypeError, KeyError):
        return error('请选择网易云或 QQ 音乐并检查歌名。',400)
    if app.state.lookup.locked():
        return error('查询繁忙，请稍后再试。',429)
    async with app.state.lookup:
        try:
            if data.get('kind')=='playlist' and platform=='qq':
                lists = await asyncio.to_thread(catalog.qq_lists,title.strip())
                app.state.jobs.bump('qq_search')
                return {'lists':lists}
            songs = await asyncio.to_thread(catalog.search, platform, title.strip())
            return {'songs':songs}
        except Exception:
            if data.get('kind')=='playlist' and platform=='qq':
                return error('QQ 歌单搜索暂不可用（海外节点可能受限），请切回「粘贴链接」或直接输入歌单数字 ID。',502)
            return error('来源暂时无法查询，可保留原名或跳过。',502)


@app.post('/handoff')
async def handoff(request:Request):
    if not request.headers.get('origin'):
        return error('请从 SongPort 页面操作。',403)
    try:
        payload=soundiiz.payload(await request.json())
    except (ValueError,TypeError,KeyError):
        return error('请确认授权发送，检查标题和曲目。每批最多 200 首。',400)
    now=time.monotonic()
    recent=app.state.imports
    recent[:]=[t for t in recent if now-t<60]
    if len(recent)>=10:
        return error('服务请求较多，请一分钟后再试。',429)
    recent.append(now)
    try:
        return await asyncio.to_thread(soundiiz.create,payload)
    except HTTPError as exc:
        if exc.code==429:
            return error('Soundiiz 请求频繁，请稍后再试。',429)
        return error('目标或清单被 Soundiiz 拒绝，可使用文本导入。',502)
    except Exception:
        return error('无法确认临时链接，请稍后重试或使用文本导入。',502)


@app.post('/excel')
async def workbook(request:Request):
    lock=app.state.excel
    if lock.locked(): return error('表格生成中，请稍后重试。',429)
    async with lock:
        try:
            rows = await request.json()
            if not isinstance(rows,list) or not 1<=len(rows)<=30000 or any(
                not isinstance(r,list) or len(r) not in (6,7) or any(type(x) not in (str,int) or len(str(x))>32767 for x in r) for r in rows):
                raise ValueError()
            data = await asyncio.to_thread(excel,rows)
            app.state.jobs.bump('excel_export')
            return Response(data,media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        except Exception:
            return error('表格格式有误或数据过大。',422)


@app.post('/event')
async def event(request:Request):
    try:
        body = await request.json()
        name = body.get('name') if isinstance(body,dict) else None
        if name not in ALLOWED_EVENTS:
            raise ValueError()
    except (ValueError,TypeError,KeyError):
        return error('未知事件。',400)
    app.state.jobs.bump(name)
    return Response(status_code=204)


@app.get('/stats')
async def stats(request:Request):
    expected = os.getenv('STATS_TOKEN','')
    provided = request.headers.get('x-stats-token','')
    if not expected or not secrets.compare_digest(provided, expected):
        return error('页面不存在。',404)
    return app.state.jobs.summary(14)


@app.get('/')
@app.get('/{file}')
async def asset(file:str='index.html'):
    if file=='engine.js': return FileResponse(ROOT/'mini'/'engine.js',media_type='text/javascript')
    if file not in ('index.html','app.js','files.js','bridge.js','handoff.js','style.css','flow.css','sea.svg','design.css','apple.js','shares.js','taste.js','poster.js','taste-ui.js','taste.css'):
        return error('页面不存在。',404)
    return FileResponse(ROOT/'web'/file)


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--host',default='127.0.0.1')
    cli.add_argument('--port',type=int,default=int(os.getenv('PORT','8765')))
    args=cli.parse_args()
    uvicorn.run(app,host=args.host,port=args.port,access_log=False,
                forwarded_allow_ips=os.getenv('TRUSTED_PROXY',''),limit_concurrency=60)
