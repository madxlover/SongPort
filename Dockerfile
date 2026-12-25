FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 BROWSER_ENABLED=0 DATA_DIR=/data
COPY requirements-base.txt ./
RUN pip install --no-cache-dir -r requirements-base.txt && useradd -u 10001 -M songport && mkdir /data && chown songport /data
COPY sharelinks.py apple.py soundiiz.py catalog.py server.py jobs.py worker.py workbook.py playlist.py extra.py netease.py ./
COPY web ./web
COPY mini/engine.js ./mini/engine.js
USER songport
EXPOSE 8765
CMD ["python","server.py","--host","0.0.0.0"]
