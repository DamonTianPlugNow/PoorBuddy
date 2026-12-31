# 配置与审核边界

## 静态预览

从源码根目录执行 `python3 -I -B -m http.server 18771 --bind 127.0.0.1 --directory site/public`，访问 [网站预览](http://127.0.0.1:18771/)。空配置不会启用账号登录或写入。不要以整个仓库作为静态目录。

## 独立项目配置

以下供维护者在自己的环境中操作。先将 site 和 reviewer 分别复制到仓库外的新目录。只改外部副本，仓库内的两个设置模块必须保持空值。不要把本地运行目录提交回仓库。

1. 在新的 Supabase 项目中审查并仅一次应用 `supabase/migrations/202612270001_club.sql`。它依赖 Supabase 的 auth、anon 和 authenticated。已有项目先查迁移历史，不要重复运行。用 `supabase/checks/verify.sql` 核查目录权限和策略。不要将 club_private 加入公开 API schema。lab 的角色、测试和数据清理 SQL 只能在一次性本地库运行。
2. 在 GitHub OAuth 应用中使用该项目面板给出的回调，形式为 `https://<project-ref>.supabase.co/auth/v1/callback`。仅在 Supabase 的 GitHub 提供商设置中配置 Client ID 与 Client Secret。Supabase 重定向白名单精确列出网站的 HTTPS 地址加 `/apply.html`，以及需要使用的本机审核地址 `http://127.0.0.1:18769/`。区分两层回调，保留路径和尾斜杠，避免通配符。无需修改现有 Site URL。
3. 在两个外部副本的 `public/public-settings.js`（网站）和 `public/settings.js`（审核端）中分别填写公开 projectURL、publishableKey。项目地址不带尾斜杠，使用标准托管项目域名和 publishable 格式。保留审核端 callback。绝不填写管理密钥、数据库密码、OAuth 秘密、访问令牌或刷新令牌。
4. 将网站副本 `public/apply.js` 的 `https://site.invalid` 替换为网站的规范 HTTPS 来源。将 `https://project.invalid` 替换为同一个公开项目来源，涉及网站的 `public/apply.html`、`vercel.json` 和审核端的 `public/index.html`、`public/review.js`、`start.py`。保持 CSP 仅允许这个项目，核对所有替换位置。若选用 Vercel，只能以独立网站副本为根，静态产物限定为 public。不要上传审核端、SQL 或演示目录。
5. 以普通用户在独立审核副本执行 `python3 -I -B start.py`。仅在本机访问 [审核端](http://127.0.0.1:18769/)。不要转发端口。更改设置后需重启该副本。仓库中的原版可直接启动但登录禁用。

## 人工审核与权限

登录确认账号，不代表技术能力。根据研究方向、本人贡献和成果进行人工审核。不得按收入、身份等敏感资料自动决定。检查外部链接时注意不可信内容。

- 申请人只能新增自己的待审申请并读取本人历史。每个账号只能有一条待审或通过的记录，退回后可重新提交。审核员不得自审。首次完整验收需要不同的申请与审核账号。
- 审核端仅展示部分字段。具备审核权限的账号可以通过表接口读取待审行，包括申请人 UID、同意状态及私人项目说明。角色属于 Supabase 用户，其他关联身份可能继承相同权限。撤权前后的已下载副本不会被自动收回。
- 仅在新项目确需首位审核员时，由可信管理员在私有环境复制 operator 模板。先用 01 核对 Supabase Auth UID、GitHub 数字 ID、账号状态、关联身份数和现有审核员数。用户名不能代替数字 ID。已授权就停止。仅当目标准确、只有该 GitHub 身份且没有现任审核员时，才可经授权执行 02 并重跑 01。撤权使用 03 指定原 UID，随后再查 01。不要提交填写后的 SQL。
- 审核函数以事务写入决定和公开资料。待审、未通过均不公开。通过后公开表包含记录 ID、批准状态、昵称、研究方向、本人贡献和链接。详情页只展示公开内容，项目说明和审核理由不公开。公开字段不要填写私人信息。当前没有自助撤回已通过资料的界面。
- 提交或审核回执丢失时先重新核对状态，不重复提交。正式使用前另行验证实际项目的权限、数据留存和撤回机制。测试账号和真实用户隔离。
