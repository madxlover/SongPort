# SongPort V0.2 部署和运营

## 最小部署

建议先在自己电脑跑小规模验证。公开首发只开五个无需浏览器的解析器。酷我和汽水仅供预览。镜像不安装 Chrome，不要只改环境变量强开浏览器。未核实平台授权的来源暂缓公开运营。上线前须补充隐私告知、联系方式、来源使用范围与删除规则。服务只适合公开歌单，不接受私密清单和凭据。

单实例 Linux 主机，建议从 2 核 2 GB 起步，使用 Docker Engine 与 Compose v2。若接入中国大陆主机，先确认备案和业务资质。在 DNS 配置直接指向主机的记录，确保没有无效 AAAA。只开放 HTTP/HTTPS 和受限管理通道，不对公网开放应用端口。先核对网段 172.29.86.0/24 与主机网络不冲突。按需同步调整代理地址和 TRUSTED_PROXY。

1. 在项目目录新建 .env，内容为 DOMAIN=你的完整域名，不带协议和路径。不要提交此文件。
2. 运行下面的命令，前两项用于验证，第三项为本地镜像构建。确认域名和端口就绪后再启动。

```sh
docker compose config --quiet
docker compose run --rm --no-deps proxy caddy validate --config /etc/caddy/Caddyfile
docker compose build app
docker compose up -d
docker compose ps
docker compose logs --tail 50 app
```

访问 https://你的域名/healthz 验证 ok 为 true、browser 为 false。在外部网络测试证书、同源 POST、单歌单导出、长任务刷新与失败提示。Caddy 首次签证书需要 DNS 和公网可达，不能用本地 YAML 检查代替。无额外 CDN 时 Caddy 会传递真实访客地址，应用仅信任固定代理 IP。若接入 CDN，必须重新验证可信代理和限流。不要直接信任任意转发头。

## 运维边界

- 仅一个应用进程使用一份 SQLite 数据库。不要用多进程 Uvicorn 或水平扩容共享数据库。正常关闭用 docker compose stop，更新前先确认队列空闲。保留上一个提交和镜像，用原镜像及匹配配置回滚；不要删除证书卷。
- 2 个普通执行槽，另有本地可选的 1 个浏览器槽。最多 12 个未完成任务。每次 120 秒上限，暂时性网络错误或 HTTP 502/503/504 最多重试一次。每个新任务有效期 30 分钟。重启后未过期的运行中任务重新排队，从头读取。
- 成功结果默认保存 300 秒，可用 RESULT_TTL 设置 30 至 900 秒。数据库默认在 runtime，容器在 /data。仅按平台和公开 ID 合并任务，成功后清空入口字段。SQLite 过期清理不是备份擦除承诺。任务编号可用于读取结果，不要记录或分享。浏览器历史保存在访客本机。
- 每个客户端地址每自然分钟最多提交 12 次，含 Excel，查询 240 次。Excel 同时生成一份。外部每分钟探测 /healthz，告警后检查日志与磁盘；另做真实小歌单抽检，健康检查不代表来源可用。仅输出平台、耗时与异常类型。避免启用含任务编号的代理访问日志。
- 低成本版本没有用户账户、订单、自动扣费或后台管理。不要以本地验证替代持续并发压测、平台许可审核和容器实测。

## 验证

运行 python -m pip install -r requirements-dev.txt、python -B -m unittest 和 node --test。新任务 API 见 README。默认本机地址 http://127.0.0.1:8765 。重启后若浏览器未保存任务编号，重新提交相同链接可复用尚未过期的任务。
