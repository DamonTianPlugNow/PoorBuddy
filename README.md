# PoorBuddy · 穷哥们俱乐部

Still Hungry 是一个面向 AI 研发人员的项目合作与求职网站。申请人介绍自己的研究、具体贡献和成果。审核员核对材料后，申请人才会获得公开资料页。公开仓库可由项目说明替代，Scholar 主页只是论文线索。

## 先看本地演示

已在 macOS 测试。需要 Python 3.11 或更高版本，以及 PATH 中已有的 PostgreSQL 工具 initdb、pg_ctl、psql。请以普通用户运行。无需配置云服务。

```sh
python3 -I -B lab/start.py
```

浏览器打开 [本地首页](http://127.0.0.1:18770/)。从「我是穷哥们」填入虚构样例，核对公开范围后提交。在[本地审核页](http://127.0.0.1:18770/review.html)手动加载、填写依据并确认。通过后在[本地公开页](http://127.0.0.1:18770/people.html)查看。也可测试退回、修改和重新同意。

演示通过独立的临时 PostgreSQL 实例执行项目迁移和行级权限策略，用假账号模拟登录。只绑定本机回环地址。所有本机访问者共享样例，可切换身份和清空数据。仅用虚构资料，切勿将该服务公开。正常按 Ctrl+C 停止时清理临时库。

## 各目录的用途

| 目录 | 内容及可用范围 |
| --- | --- |
| site | 面向公众的静态首页、GitHub 登录、申请、状态和按链接访问的公开详情。默认未配置，只能预览。 |
| reviewer | 独立本机审核端，手动加载队列、分页、填写理由、确认审核。绝不与网站一起发布。 |
| supabase | 后端依赖 Supabase Auth、数据库 REST 接口、PostgreSQL 迁移、RLS 和审核 RPC。没有额外的生产 Python API。 |
| operator | 未填写任何身份的管理员 SQL 模板，须单独审查。 |
| lab | 独立演示、虚构身份、公开列表、合作与交友原型、数据库与浏览器回归。 |
| experimental | 多提供商辅助函数与单元测试，未接入网站。 |

这一版包含申请与审核交互的候选改进，涵盖公开预览、表单错误定位、退回重填、状态核对及审核确认焦点。它不代表已部署版本。Google 和 LinkedIn 按钮禁用。合作招聘和交友入口只在演示中可操作，包含虚构需求及对话，尚无发布、匹配或消息功能。正式站的两个入口保留占位状态。

## 无凭据测试

```sh
python3 -I -B check_source.py
python3 -I -B lab/tests/database.py
node --test experimental/tests/connection.test.mjs
python3 -I -B lab/tests/run.py
python3 -I -B lab/tests/browser.py
```

最后两项使用 macOS 默认路径的 Google Chrome 和支持原生 WebSocket 的 Node.js（测试使用 Node 24）。各自启动临时浏览器与数据库。run.py 测试网站及审核端副本，替换 OAuth 和传输层。browser.py 测试演示含手机布局与键盘操作。它们不验证真实登录、远端网关或生产配置。

详见[配置与审核说明](SETUP.md)。仓库不包含生产连接信息。未指定项目许可证，第三方标识的权利归各自所有者。
