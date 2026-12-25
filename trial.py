"""Opt-in two-hour trial. Only loopback listens. Run with a verified cloudflared binary."""
import asyncio
import os
import re
import secrets
import shutil
import subprocess
import tempfile
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qs

import uvicorn
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from server import app, ROOT

LOGIN = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SongPort 试用</title><style>
body{font:16px system-ui;background:#f0f7f4;color:#17342e;margin:0}
main{margin:12vh auto;padding:26px;width:min(78%,340px);border-radius:24px;background:white}
b{color:#06745c}p{color:#59726b;line-height:1.65;font-size:14px}
input,button{font:inherit;width:100%;box-sizing:border-box;padding:14px;border-radius:12px;border:1px solid #bed6cc;margin:6px 0}
button{background:#08775e;color:white}</style><main><b>SongPort · 歌单港</b>
<h2>手机体验</h2><p>请输入本次测试口令。链接由 Cloudflare 临时转发，请勿提交密码或私人资料。</p>
<form action="/unlock" method="post"><input type="password" name="code" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="测试口令" autocomplete="off" required>
<button>进入 SongPort →</button></form><p>MESSAGE</p></main></html>"""


def protect(origin, password, expiry):
    ticket=secrets.token_urlsafe(32)
    attempts=[]
    headers={'Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'"}

    @app.middleware('http')
    async def gate(request,call_next):
        now=time.time()
        if now>=expiry or 'https://'+request.headers.get('host','')!=origin:
            return Response(status_code=403)
        if request.method=='POST' and request.headers.get('origin')!=origin:
            return Response(status_code=403)
        if secrets.compare_digest(request.cookies.get('__Host-visit','').encode(),ticket.encode()):
            return await call_next(request)
        message=''
        if request.method=='POST' and request.url.path=='/unlock':
            attempts[:]=[t for t in attempts if now-t<600]
            if len(attempts)>=5:
                return Response('Please retry in ten minutes',status_code=429)
            attempts.append(now)
            if not re.fullmatch('[0-9]{1,4}',request.headers.get('content-length','')):return Response(status_code=413)
            code=parse_qs((await request.body()).decode(errors='replace')).get('code',[''])[0]
            if secrets.compare_digest(code.strip().encode(),password.encode()):
                res=RedirectResponse('/',status_code=303,headers=headers)
                res.set_cookie('__Host-visit',ticket,secure=True,httponly=True,samesite='lax',max_age=int(expiry-now))
                return res
            message='口令不正确，请重试。'
        elif request.method!='GET' or request.url.path!='/':
            return Response(status_code=401)
        return HTMLResponse(LOGIN.replace('MESSAGE',message),headers=headers,status_code=401 if message else 200)


async def run():
    folder=ROOT/'private'
    folder.mkdir(exist_ok=True)
    binary=os.getenv('CLOUDFLARED') or shutil.which('cloudflared') or str(folder/'cloudflared.exe')
    import socket
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
        log=folder/'trial.log'
        with log.open('w',encoding='utf8') as stream:
            child=subprocess.Popen([binary,'tunnel','--no-autoupdate','--protocol','http2','--url',f'http://127.0.0.1:{port}'],
              stdout=stream,stderr=stream,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
            try:
                for _ in range(60):
                    await asyncio.sleep(1)
                    match=re.search(r'https://[a-z0-9-]+[.]trycloudflare[.]com',log.read_text(encoding='utf8',errors='ignore'))
                    if match:break
                    if child.poll() is not None:break
                if not match:raise RuntimeError('No tunnel address; check private/trial.log')
                origin=match[0]
                password=str(secrets.randbelow(900000)+100000)
                expiry=time.time()+7200
                protect(origin,password,expiry)
                os.environ.update(PUBLIC_ORIGIN=origin,APPLE_ORIGIN='',RESULT_TTL='120')
                with tempfile.TemporaryDirectory(dir=folder) as directory:
                    os.environ['DATA_DIR']=directory
                    server=uvicorn.Server(uvicorn.Config(app,access_log=False,proxy_headers=False,limit_concurrency=48))
                    print(origin,password,datetime.fromtimestamp(expiry).astimezone().isoformat(timespec='seconds'),flush=True)
                    async def timer():
                        while time.time()<expiry and child.poll() is None:
                            await asyncio.sleep(2)
                        server.should_exit=True
                    task=asyncio.create_task(timer())
                    try:await server.serve(sockets=[sock])
                    finally:task.cancel()
            finally:
                if child.poll() is None:child.terminate()
                child.wait(timeout=10)


if __name__=='__main__':
    asyncio.run(run())
