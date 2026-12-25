# SongPort V0.8 · Render 手机测试

[从 GitHub 仓库创建 Render Blueprint](https://render.com/deploy?repo=https://github.com/madxlover/SongPort)。仅在工作区没有已有实例时使用。已有实例请更新部署，不要重复创建。此按钮是部署入口，不是访问地址。

## 部署前清单

- 来源为公开仓库 madxlover/SongPort，默认分支 main（试跑 V0.9 交互重构与海港品味卡时，可在 Render 设置分支为 `feature/v0.9-taste-card`）。优先新加坡（若工作区可用）。只创建一个 Docker Web Service，实例计划 Free。名称 songport-demo；实际网址以 Render 提供的 HTTPS 地址为准，不预设域名前缀。
- 使用根目录 Dockerfile 和 render.yaml。无需连接数据库、磁盘、银行卡或付费套餐。若界面要求付费或身份验证，先暂停核对。
- 服务监听 0.0.0.0 和 Render 注入的 PORT。默认使用 RENDER_EXTERNAL_URL 检查浏览器请求来源，不要设置为 localhost。健康检查路径 /healthz。自动部署关闭，后续更新需触发部署。
- 免费模式 BROWSER_ENABLED=0，禁用酷狗、波点，其他来源需逐一验证地区可用性。RESULT_TTL=120，完成结果短期缓存。未启用 Apple 付费凭据。
- 公网 URL 对所有访问者开放，和旧版临时隧道的口令无关。不要提交私人歌单或账号凭据。Soundiiz 交接需另行勾选，测试时使用公开或虚构清单。

## 部署后验收

1. 用 HTTPS 打开站点，/healthz 应返回 ok 为 true、browser 为 false，且 version 与所部署分支一致（`main` 为 `0.8`，`feature/v0.9-taste-card` 为 `0.9`）。打开首页，检查脚本（含 `/taste.js`）和样式无 404。
2. 在手机上先用「体验合并与对比」测本地处理，并点击顶部横幅或切换至「⚓ 品味卡」验证单歌单/双港交集海报预览、主题切换与「大图 / 长按保存」。再从网易云或 QQ 音乐分享公开歌单到浏览器；核实链接胶囊识别、预览提示、首尾歌曲和数量。测试数据可能随时间变化。
3. 选择「只整理和导出」，导出 TXT、CSV 与 Excel。测试来自其他来源的 POST 请求被拒绝，检查服务器日志不记录口令、授权令牌、原始分享参数或曲目。
4. 对照部署提交与 GitHub v0.8；若部署失败，先查 Render 的构建与启动日志。源平台拒绝访问时保留文件导入降级，不能仅凭健康检查认定所有平台可用。

## 免费边界

免费网址可保留，但不是持续在线承诺。Render 免费 Web 服务空闲 15 分钟后休眠，唤醒约需一分钟，重新部署、休眠或重启后本地 SQLite 记录可能丢失。免费实例每工作区每月共享 750 小时，流量和构建额度另计。只做测试，不使用保活服务。参考 [免费实例](https://render.com/docs/free)、[部署按钮](https://render.com/docs/deploy-to-render)、[环境变量](https://render.com/docs/environment-variables)。
