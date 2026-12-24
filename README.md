# SongPort · 歌单港

在本地浏览、整理和导出公开歌单。支持按歌曲、歌手或专辑搜索，检查疑似重复项，并按当前筛选与排序导出 TXT、CSV、Excel 或 JSON。只处理曲目信息，不下载音频，也不写入 Apple Music。

![SongPort](web/sea.svg)

## V0.4 跨平台迁移与核对

[迁移操作及实测记录](docs/V0.4.md) · [本地预检 CLI](preflight.js)

按批复制歌名与歌手，在目标 App 确认导入后，可用目标歌单地址或文件回读。逐首检查版本、重复、漏项和顺序，按需生成补单。QQ 同名公开歌单仅供参考；当前没有自动写入账号的能力。

## V0.3 多歌单工作台

[使用与验收](docs/V0.3.md) · [微信小程序体验版](mini/README.md) · [服务交付试验](docs/marketplace.md) · [部署说明](DEPLOY.md)

点击「体验合并与对比」可离线使用内置示例数据。一次整理多份链接或文件，复核重复版本，按两份清单的交集、差集导出。跨平台页可生成迁移清单、手选替代版本、跳过或留空并下载核对报告。未自动写入任何音乐账号。

![SongPort 工作台](docs/desktop.png)

## 本地启动

生产部署选项、资源限制和上线检查见 [DEPLOY.md](DEPLOY.md)。

需要 Python 3.11+。酷狗与波点的网页解析还需本机安装 Google Chrome。

```sh
python -m pip install -r requirements.txt
python -B server.py
```

打开 [本地页面](http://127.0.0.1:8765/)，粘贴完整公开歌单网址或点击示例。Windows 用户安装依赖后也可以双击 `start.cmd`。按 Ctrl+C 停止。项目根目录的 index.html 是早期离线文本检查工具，网页版入口由服务提供。

## 平台与完整性

| 来源 | 当前支持 | 已知限制 |
| --- | --- | --- |
| 网易云音乐、QQ 音乐 | 完整链接、千首级样本 | 按详情接口核对，搜索结果和客户端数量可能不同 |
| 咪咕音乐 | 分页读取 | 平台数据变化时可能需要重试 |
| 波点音乐 | 浏览器读取公开列表 | 仅验证过小样本 |
| 酷狗、酷我、汽水音乐 | 仅预览 | 可能截断或缺少元数据 |

支持的链接格式见 [playlist.py](playlist.py)。短链接请先在浏览器打开。仅对公开歌单做过有限测试，第三方平台更新可能影响可用性。去重按歌名和歌手判断，不会修改来源歌单。

## 命令行与测试

```sh
python -B playlist.py "https://music.163.com/playlist?id=歌单数字ID" --out private/result.json
python -m pip install -r requirements-dev.txt
python -B -m unittest
node --test
```

将占位符替换成数字。命令行状态码 0 表示来源计数一致，1 表示获取失败，2 表示参数错误或参考文本有差异，3 表示仅预览。测试中的 JavaScript 部分需 Node.js 22。

## 隐私和部署

默认只监听本机，无登录保护，请勿直接暴露到公网。解析时服务向来源平台请求元数据。最近 10 条入口保存在浏览器本地，可自行清除。Excel 在本地服务生成，其他格式在浏览器生成。不要提交私人清单、登录信息或密钥。

## 致谢与许可

平台适配思路参考 [GoMusic](https://github.com/Bistutu/GoMusic)。本项目代码采用 [MIT 许可证](LICENSE)，不授予第三方平台数据、音乐或商标的权利。请遵守各平台使用条款。

服务将规范化歌单入口、进度和短期结果保存在 SQLite，成功结果默认缓存 5 分钟，最多 30 份，过期记录定期删除。相同公开歌单请求复用同一任务。POST /resolve 现在返回任务编号（HTTP 202），客户端需通过 GET /jobs/{编号} 轮询，完成时返回 HTTP 200。
