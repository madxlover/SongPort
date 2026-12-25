"""Single ASGI process owns one SQLite queue, plus short-lived resolver children."""
import asyncio
import json
import logging
import os
import secrets
import sqlite3
import sys
import time
from pathlib import Path

log = logging.getLogger('uvicorn.error')
ROOT = Path(__file__).resolve().parent
BROWSER = {'bodian','kugou'}


async def resolve_child(link, report):
    proc = await asyncio.create_subprocess_exec(
        sys.executable, '-B', str(ROOT/'worker.py'), stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL, limit=10_000_100)
    try:
        proc.stdin.write(link.encode()+b'\n')
        await proc.stdin.drain()
        proc.stdin.close()
        result = None
        while line := await proc.stdout.readline():
            if line.startswith(b'['):
                report(*json.loads(line))
            elif line.startswith(b'{'):
                result = line
        code = await proc.wait()
        if code == 75:
            raise ConnectionError()
        if code or not result:
            raise ValueError()
        return result
    finally:
        if proc.returncode is None:
            try:
                proc.kill()
            except ProcessLookupError:
                pass
            await proc.wait()


class Jobs:
    def __init__(self, directory, browser=True, ttl=300):
        directory.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(directory/'tasks.sqlite3', isolation_level=None)
        self.db.row_factory = sqlite3.Row
        self.browser = browser
        self.ttl = ttl
        self.db.executescript("""
            PRAGMA journal_mode=WAL;
            PRAGMA secure_delete=ON;
            CREATE TABLE IF NOT EXISTS jobs(
              token TEXT PRIMARY KEY, source TEXT, pid TEXT, lane INTEGER, link TEXT,
              created REAL, state TEXT, done INTEGER DEFAULT 0, total INTEGER DEFAULT 0,
              result BLOB, expires REAL);
            CREATE TABLE IF NOT EXISTS metrics(
              day TEXT NOT NULL, event TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0,
              PRIMARY KEY(day, event));
            UPDATE jobs SET state='queued',done=0,total=0 WHERE state='running';
        """)
        self.clean()

    def clean(self):
        self.db.execute('DELETE FROM jobs WHERE expires<=?',(time.time(),))

    def bump(self, event):
        day = time.strftime('%Y-%m-%d')
        self.db.execute("""INSERT INTO metrics(day,event,count) VALUES(?,?,1)
            ON CONFLICT(day,event) DO UPDATE SET count=count+1""", (day, event))

    def summary(self, days=14):
        days = max(1, min(90, int(days)))
        cutoff = time.strftime('%Y-%m-%d', time.localtime(time.time() - (days - 1) * 86400))
        rows = self.db.execute(
            'SELECT day,event,count FROM metrics WHERE day>=? ORDER BY day DESC, event ASC',
            (cutoff,)).fetchall()
        totals = {}
        daily = {}
        for row in rows:
            d, ev, cnt = row['day'], row['event'], row['count']
            totals[ev] = totals.get(ev, 0) + cnt
            daily.setdefault(d, {})[ev] = cnt
        return {'days': days, 'totals': totals,
                'daily': [{'day': d, 'events': evs} for d, evs in daily.items()]}

    def submit(self, source, pid, link):
        self.clean()
        lane = int(source in BROWSER)
        if lane and not self.browser:
            raise NotImplementedError()
        cached = self.db.execute("""SELECT token FROM jobs WHERE source=? AND pid=?
            AND state!='failed' AND (state!='ready' OR expires>?)""",
            (source,pid,time.time()+5)).fetchone()
        if cached:
            return cached['token']
        count = self.db.execute("SELECT count(*) FROM jobs WHERE state IN ('queued','running')").fetchone()[0]
        if count >= 12:
            raise OverflowError()
        token = secrets.token_urlsafe(24)
        now = time.time()
        self.db.execute("""INSERT INTO jobs(token,source,pid,lane,link,created,state,expires)
            VALUES(?,?,?,?,?,?,'queued',?)""",(token,source,pid,lane,link,now,now+1800))
        return token

    def get(self, token):
        return self.db.execute('SELECT state,done,total,result FROM jobs WHERE token=? AND expires>?',
                               (token,time.time())).fetchone()

    async def run_one(self,lane):
        job = self.db.execute("""SELECT token,source,link FROM jobs WHERE lane=? AND state='queued'
              AND expires>? ORDER BY created LIMIT 1""",(lane,time.time())).fetchone()
        if not job:
            return False
        token = job['token']
        start = time.monotonic()
        self.db.execute("UPDATE jobs SET state='running' WHERE token=?",(token,))
        def report(done,total):
            self.db.execute('UPDATE jobs SET done=?,total=? WHERE token=?',(done,total,token))
        try:
            for attempt in range(2):
                try:
                    result = await asyncio.wait_for(resolve_child(job['link'],report), 120)
                    break
                except ConnectionError:
                    if attempt: raise
                    report(0,0)
                    await asyncio.sleep(1)
            self.db.execute("""UPDATE jobs SET state='ready',link=NULL,result=?,expires=?
                            WHERE token=?""",(result,time.time()+self.ttl,token))
            self.db.execute("""DELETE FROM jobs WHERE token IN (SELECT token FROM jobs
                WHERE state='ready' ORDER BY expires DESC LIMIT -1 OFFSET 30)""")
            self.bump('resolve_ok:' + job['source'])
            log.info('completed source=%s seconds=%.2f',job['source'],time.monotonic()-start)
        except Exception as exc:
            self.db.execute("UPDATE jobs SET state='failed',link=NULL,expires=? WHERE token=?",
                            (time.time()+60,token))
            self.bump('resolve_fail:' + job['source'])
            log.warning('failed source=%s reason=%s',job['source'],type(exc).__name__)
        return True

    async def loop(self,lane):
        while True:
            if not await self.run_one(lane):
                await asyncio.sleep(.35)

    async def cleanup(self):
        while True:
            await asyncio.sleep(30)
            self.clean()
