# 课堂 PRD 收集工具部署教程：Netlify 前端 + Supabase 后端

> 适用代码：`beijing_camp_1212/public-note-webapp/`
> 核心文件：`frontend/index.html`（整个前端只有一个文件）、`backend/schema.sql`（建表脚本）
>
> 目标：把学生提交页、大屏展示页、老师管理页部署到公网，数据存在 Supabase，不需要自己维护服务器。
>
> 说明：本文是完整版教程。`manual.md` 是 15 分钟速查版；`docs/deploy-guide.md` 里提到的 `display.html` / `admin.html` 是旧版多文件方案，当前代码已经合并成单文件 hash 路由，请以本文为准。
>
> **2026-12-13 更新**：项目已改为多表单结构，原表单移到 `/prd-1212/`，新表单在 `/ideas/`，根路径 `/` 会自动跳到新表单。多表单部署、`form_submissions` 表和新增表单流程请见 `tutorial3.md`；本文保留为单表单版本的参考。

---

## 0. 最终架构

```
学生手机 / 老师电脑
   │  HTTPS
   ▼
Netlify（静态托管）
   └─ frontend/index.html
        ├─ /#submit    学生提交页（默认）
        ├─ /#display   大屏便签墙（每 3 秒轮询）
        └─ /#admin     管理页（导出 Markdown / 清空）
   │  HTTPS + anon(publishable) key
   ▼
Supabase
   ├─ PostgREST API：/rest/v1/user_stories
   ├─ Postgres 表：public.user_stories
   └─ RLS：anon 角色可 insert / select / delete
```

关键事实（和 Puppy Talkie 那套教程不一样，别混用）：

1. **没有构建步骤**。前端就是一个 HTML 文件，不需要 `npm run build`，也不需要 Netlify 环境变量。
2. **没有登录系统**。学生打开就能填，数据靠 Supabase RLS 控制。
3. **没有 Edge Function**，也没有 LLM 调用。浏览器直接用 anon key 访问 Supabase REST API。
4. **大屏不是 WebSocket 实时订阅**，而是每 3 秒轮询一次 REST API。所以不需要开启 Realtime / Replication。
5. **管理页密码只是前端遮挡**，不是真正的安全边界。任何人查看网页源码都能看到密码和 anon key。

预计时间：**第一次部署 20–30 分钟**（不含注册账号）。

部署路径总览：

1. 在 Supabase 新建项目
2. 在 SQL Editor 执行 `backend/schema.sql`（建表 + RLS）
3. 记下 Project URL 和 publishable key
4. 修改 `frontend/index.html` 顶部配置
5. 本地起服务器自测
6. 把 `frontend/` 部署到 Netlify
7. 用手机 4G/5G + 大屏完成验收

---

## 1. 前置条件

| 需要 | 说明 |
|---|---|
| Supabase 账号 | 免费版即可，GitHub 或邮箱登录 |
| Netlify 账号 | 免费版即可，GitHub 或邮箱登录 |
| 现代浏览器 | Chrome / Edge / Safari 都可以 |
| 能访问外网 | 需要能打开 `supabase.com`、`netlify.com`、`cdn.jsdelivr.net` |
| Python 3 或 Node.js（可选） | 只在本地自测时起一个静态服务器用 |
| Git / GitHub（可选） | 想用 Netlify 自动部署时需要 |
| Docker | **不需要** |
| Supabase CLI | **不需要** |

> 课堂现场如果 CDN 不稳定，建议提前把 supabase-js 下载到本地，见 [12.6](#126-国内网络与-cdn-依赖)。

> 路径约定：下文命令默认从仓库根目录 `ai_camp_dev/` 执行。如果你已经 `cd` 到 `public-note-webapp/`，把命令里的 `beijing_camp_1212/public-note-webapp/` 前缀去掉即可。

---

## 2. 先认识这个应用

### 2.1 文件结构

```
public-note-webapp/
├── frontend/
│   └── index.html          ← 唯一的前端文件（HTML + CSS + JS）
├── backend/
│   └── schema.sql          ← Supabase 建表 + RLS 策略
├── manual.md               ← 15 分钟速查版
├── docs/
│   └── deploy-guide.md     ← 旧版部署草稿（部分内容过时）
└── tutorial2.md            ← 本文
```

### 2.2 三个页面

同一个 `index.html`，通过 URL 末尾的 `#` 切换页面：

| 页面 | 地址 | 用途 |
|---|---|---|
| 学生提交 | `https://你的域名.netlify.app/` 或 `/#submit` | 学生手机扫码打开 |
| 大屏展示 | `https://你的域名.netlify.app/#display` | 老师笔记本投屏 |
| 管理页 | `https://你的域名.netlify.app/#admin` | 课后导出、清空数据 |

注意：

- 地址里必须有 `#`。直接访问 `/display` 或 `/display.html` 会 404，因为服务器上只有 `index.html`。
- hash（`#display`）不会发给 Netlify 服务器，所以**不需要**配置 SPA redirect。这和 React 单页应用的部署方式不同。

### 2.3 数据表

表名：`public.user_stories`

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | uuid | 主键，自动生成 |
| `student_name` | text | 学生姓名 |
| `role` | text | “作为 ___” |
| `want` | text | “我想要 ___” |
| `so_that` | text | “以便 ___” |
| `created_at` | timestamptz | 提交时间，默认 `now()` |

### 2.4 请求流程

```
学生点击提交
  → 浏览器 POST /rest/v1/user_stories（带 anon key）
  → Supabase 检查 RLS 的 insert 策略
  → 写入 Postgres
  → 返回成功

大屏页每 3 秒
  → GET /rest/v1/user_stories?select=*&order=created_at.asc
  → Supabase 检查 select 策略
  → 返回全部数据
  → 前端只把“没见过的新 id”追加成便签卡片
```

### 2.5 前端配置在哪

打开 `frontend/index.html`，搜索 `SUPABASE_URL`，大约在第 376 行：

```javascript
const SUPABASE_URL  = 'https://YOUR-PROJECT.supabase.co';
const SUPABASE_ANON = 'YOUR-ANON-KEY';
const ADMIN_PWD     = '1212';
const POLL_MS       = 3000;
```

第 6 步会修改这里。

---

## 3. 创建 Supabase 项目

### 3.1 新建项目

1. 打开 [supabase.com/dashboard](https://supabase.com/dashboard)。
2. 点击 **New project**。
3. 填写：

| 配置项 | 建议值 |
|---|---|
| Organization | 默认组织即可 |
| Name | `beijing-ai-camp-prd`（或任意好记的名字） |
| Database Password | 生成一个强密码并保存（本教程用不到，但以后可能用） |
| Region | **Northeast Asia (Tokyo)** 或 **Southeast Asia (Singapore)** |
| Plan | Free |

4. 点击创建，等待 1–2 分钟，直到项目状态可用。

### 3.2 记录项目 Ref

项目创建后，浏览器地址形如：

```
https://supabase.com/dashboard/project/abcdefghijklmnop
```

其中 `abcdefghijklmnop` 就是 **project ref**。后面拼 API 地址会用到：

```
https://abcdefghijklmnop.supabase.co
```

---

## 4. 建表、开启 RLS、创建策略

### 4.1 打开 SQL Editor

1. 进入 Supabase 项目。
2. 左侧菜单点击 **SQL Editor**。
3. 点击 **New query**。

### 4.2 执行建表脚本

把下面整段 SQL 粘贴进去（与 `backend/schema.sql` 等价，只是补了 `public.` 前缀），点击右下角 **Run**：

```sql
-- 建表
create table if not exists public.user_stories (
  id          uuid primary key default gen_random_uuid(),
  student_name text not null,
  role        text not null,
  want        text not null,
  so_that     text not null,
  created_at  timestamptz not null default now()
);

-- 开启 Row Level Security
alter table public.user_stories enable row level security;

-- 允许任何人插入（anon key 即可提交）
create policy "anyone can insert"
  on public.user_stories
  for insert
  to anon
  with check (true);

-- 允许任何人读取（大屏和管理页用 anon key 拉数据）
create policy "anyone can select"
  on public.user_stories
  for select
  to anon
  using (true);

-- 允许任何人删除（admin 页“清空”用）
-- 注意：生产环境不建议这样开放，见第 12 节
create policy "anyone can delete"
  on public.user_stories
  for delete
  to anon
  using (true);
```

看到 `Success. No rows returned` 之类的提示即可。

> 如果之后通过 API 访问报 `permission denied for table user_stories`，说明项目没有自动给 anon 授权，按 [13.4](#134-提交失败报-rls-或权限错误) 补一条 `grant` 即可。

### 4.3 验证表和 RLS

在 SQL Editor 执行：

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename = 'user_stories';
```

应该看到 `rowsecurity = true`。

再检查策略：

```sql
select policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename = 'user_stories'
order by policyname;
```

应该看到 3 条策略：

| policyname | cmd | roles |
|---|---|---|
| anyone can delete | DELETE | {anon} |
| anyone can insert | INSERT | {anon} |
| anyone can select | SELECT | {anon} |

### 4.4 可选：预填 2 条示例数据

需求文档里提到过：老师可以提前放几条示例，降低学生第一次提交的心理门槛。

```sql
insert into public.user_stories (student_name, role, want, so_that)
values
  ('示例同学 A', '夏校导师', '看到学生的完整项目过程', '判断他的研究思维'),
  ('示例同学 B', '课程助教', '快速收集全班的 User Story', '在 15 分钟内汇总 PRD 素材');
```

部署完成后打开大屏页应该能看到这两张便签。正式上课前可以在管理页清空。

### 4.5 不要重复执行建表脚本

`create table if not exists` 重复执行没问题，但 `create policy` 重复执行会报：

```
policy "anyone can insert" for table "user_stories" already exists
```

如果只是重复执行报错，忽略即可，不用处理。如果确实想从头重置（**会丢数据**）：

```sql
drop table if exists public.user_stories;
```

然后重新执行 4.2 的完整脚本。

---

## 5. 拿到 Supabase 配置值

进入 **Project Settings**（齿轮图标）→ **API Keys**。新版 Dashboard 里没有单独的 **API** 页面，所有 key 都在 **API Keys** 下。

记录两个值：

| 配置 | 新版名称 | 用途 | 能否暴露给浏览器 |
|---|---|---|---|
| Project URL | Project URL | 前端访问 Supabase | ✅ 可以 |
| anon public key | **Publishable key**（`sb_publishable_...`） | 前端初始化 SDK | ✅ 可以 |
| service_role key | **Secret key**（`sb_secret_...`） | 服务端管理操作 | ❌ **绝对不要放前端** |

说明：

- Supabase 从 2027 年初开始弃用 `anon` / `service_role`，新项目请优先使用 **publishable key**。
- 老项目可能仍显示 **Legacy API keys**，其中 `anon` 是以 `eyJ` 开头的 JWT。过渡期用哪个都可以，前端用 anon / publishable。
- 本应用**完全不需要** service_role / secret key。它没有 Edge Function，也没有服务端。
- 如果你在页面上找不到 key，确认自己看的是当前项目的 **API Keys**，而不是别的项目。
- **用 curl 手动请求时，不要把 publishable key 放到 `Authorization: Bearer` 里**。它不是 JWT，直接用 `apikey` 请求头即可；下面 curl 示例已经按这个方式写好。

最终你需要准备：

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON=<anon 或 sb_publishable_ 开头的 key>
```

> 这个项目没有构建步骤，也不会自动读取 `.env`。`frontend/.env.sample` 只是配置记录模板，不要写 secret（它会随 `frontend/` 一起公开）；实际配置要写进 `frontend/index.html`。

---

## 6. 修改前端配置

### 6.1 打开文件

用任意文本编辑器打开：

```
public-note-webapp/frontend/index.html
```

搜索 `SUPABASE_URL`，定位到配置区（大约 376 行）：

```javascript
const SUPABASE_URL  = 'https://YOUR-PROJECT.supabase.co';
const SUPABASE_ANON = 'YOUR-ANON-KEY';
const ADMIN_PWD     = '1212';
const POLL_MS       = 3000;
```

### 6.2 替换两个值

例如：

```javascript
const SUPABASE_URL  = 'https://abcdefghijklmnop.supabase.co';
const SUPABASE_ANON = 'sb_publishable_xxxxxxxxxxxxxxxx';
const ADMIN_PWD     = '1212';
const POLL_MS       = 3000;
```

注意：

- URL 不要带末尾斜杠。
- key 不要带空格、换行、引号。
- 变量名不要改，代码里用的就是 `SUPABASE_URL` 和 `SUPABASE_ANON`。
- 优先用 `sb_publishable_...`；如果项目只有旧 key，也可以用 `eyJ` 开头的 anon key。
- 不要在这里写 `service_role` / `sb_secret_`。

### 6.3 修改管理页密码（建议）

默认密码是 `1212`。改 `ADMIN_PWD` 即可：

```javascript
const ADMIN_PWD = '8264';   // 自己换一个 4 位数字
```

管理页输入框有 `maxlength="4"`。如果你用超过 4 位的密码，需要同时修改 HTML 里的 `maxlength`，否则输不进去。课堂场景建议保持 4 位。

再次强调：**这个密码只是防止学生误入，不是安全措施**。任何人查看源码都能看到它，也能直接用 anon key 调 Supabase API 删除数据。真正的防护见第 12 节。

### 6.4 调整刷新间隔（可选）

```javascript
const POLL_MS = 3000;   // 大屏每隔 3 秒拉一次数据
```

- 改成 `5000` 可以减少请求，但新便签出现会慢一点。
- 不建议低于 `1000`，课堂网络下没必要。
- 只有打开 `#display` 页面时才开始轮询。

### 6.5 保存

用 UTF-8 编码保存。不要改成 `.html` 以外的扩展名。

---

## 7. 本地自测

建议先本地跑通，再部署。这样出问题时容易判断是 Supabase 配置问题还是 Netlify 问题。

### 7.1 起一个本地静态服务器

在 `frontend` 目录执行（二选一）：

```bash
cd beijing_camp_1212/public-note-webapp/frontend

# 有 Python 3
python3 -m http.server 8000
```

或：

```bash
cd beijing_camp_1212/public-note-webapp/frontend
npx serve -l 8000 .
```

然后打开：

```
http://localhost:8000/
```

> 直接双击 `index.html` 用 `file://` 打开通常也能看到页面，但剪贴板、局域网手机访问等行为不稳定，建议用本地 HTTP 服务器测试。

### 7.2 本地验收流程

1. 打开 `http://localhost:8000/`，确认学生提交页正常显示。
2. 另开一个窗口打开 `http://localhost:8000/#display`。
3. 在学生页填写姓名 + 三段 User Story，提交。
4. 大屏页应在 **3 秒内**出现新便签，并带飞入动画。
5. 打开 `http://localhost:8000/#admin`，输入密码，确认能看到总条数。
6. 点击“导出 Markdown”，确认剪贴板里有内容，页面下方出现预览。
7. 点击“清空所有数据”，输入 `DELETE` 确认，回到 Supabase 表里确认数据已清空。
8. 刷新大屏页，确认便签消失（大屏不会自动删除已显示的卡片，这是当前实现的已知行为）。

如果第 3 步提交失败，先打开浏览器 DevTools → Console / Network：

- 请求根本没发出去：检查 `SUPABASE_URL` 是否还是占位符。
- 返回 `401` / `Invalid API key`：key 填错，或用了别的项目的 key。
- 返回 `404` / `relation "public.user_stories" does not exist`：建表 SQL 没在这个项目执行。
- 返回 `new row violates row-level security policy`：insert 策略没建好。
- `Failed to fetch`：网络问题，或 Supabase 项目被暂停。

### 7.3 可选：用 curl 直接测 Supabase

先设置变量：

```bash
SUPABASE_URL="https://<project-ref>.supabase.co"
SUPABASE_ANON="<anon-key>"
```

读取：

```bash
curl -s "$SUPABASE_URL/rest/v1/user_stories?select=*" \
  -H "apikey: $SUPABASE_ANON"
```

插入一条：

```bash
curl -s -X POST "$SUPABASE_URL/rest/v1/user_stories" \
  -H "apikey: $SUPABASE_ANON" \
  -H "Content-Type: application/json" \
  -H "Prefer: return=representation" \
  -d '{"student_name":"测试同学","role":"学生","want":"测试提交","so_that":"确认接口可用"}'
```

返回的 JSON 里会带 `id`。删除测试数据：

```bash
curl -s -X DELETE "$SUPABASE_URL/rest/v1/user_stories?id=eq.<上一步的-id>" \
  -H "apikey: $SUPABASE_ANON"
```

说明：

- 新版 `sb_publishable_...` key 只需要放在 `apikey` 头里，**不要**再放到 `Authorization: Bearer`。
- 如果你用的是旧版 `eyJ...` anon key，并且上面的请求返回 `401`，再补一行 `-H "Authorization: Bearer $SUPABASE_ANON"` 试试。

如果插入返回 `401` 或 `403`，先回到第 4 节检查 RLS 策略。

### 7.4 可选：用手机在局域网测试

让手机和电脑连同一个 Wi-Fi，电脑查本机 IP（macOS）：

```bash
ipconfig getifaddr en0 || ipconfig getifaddr en1
```

假设是 `192.168.1.20`，手机浏览器打开：

```
http://192.168.1.20:8000/#submit
```

注意：

- macOS 可能弹窗询问是否允许 Python 接受传入连接，选择允许。
- 局域网 HTTP 不是“安全上下文”，`navigator.clipboard` 可能不可用，管理页“导出”的自动复制可能失败（预览仍会显示）。正式环境是 Netlify HTTPS，不会有这个问题。
- 课堂网络测试最终还是要以部署后的 Netlify 地址为准。

---

## 8. 部署到 Netlify

三种方式任选。课堂场景推荐方式 A，最快；需要长期迭代推荐方式 B。

### 8.1 方式 A：拖拽上传（课堂推荐）

1. 打开 [app.netlify.com](https://app.netlify.com)，用 GitHub 或邮箱登录。
2. 进入 **Sites**，点击 **Add new site → Deploy manually**；也可以直接打开 [app.netlify.com/drop](https://app.netlify.com/drop)。
3. 把 **`frontend` 文件夹** 拖进去。

关键：拖的是 `frontend` 文件夹本身，不是 `public-note-webapp` 项目根目录，也不是单独拖 `index.html`。

- 拖对：`index.html` 在站点根目录，打开 `https://xxx.netlify.app/` 就是提交页。
- 拖错：站点根目录多了一层 `frontend/`，访问首页会 404。

4. 等待几秒，Netlify 会生成一个随机域名：

```
https://wonderful-fox-123456.netlify.app
```

5. 点击 **Site configuration → Change site name**，改成好记的名字，例如：

```
https://beijing-ai-camp-prd.netlify.app
```

6. 打开新域名，确认三个页面都能访问：

```
https://beijing-ai-camp-prd.netlify.app/
https://beijing-ai-camp-prd.netlify.app/#display
https://beijing-ai-camp-prd.netlify.app/#admin
```

以后修改了 `index.html` 怎么更新？

- 进入该站点的 **Deploys** 页面。
- 把 `frontend` 文件夹重新拖到页面下方的拖拽区域。
- Netlify 会生成一个新的 deploy，域名不变。
- 浏览器强刷（`Cmd + Shift + R` / `Ctrl + Shift + R`）确认拿到新版本。

### 8.2 方式 B：GitHub 自动部署（长期推荐）

适合会持续改代码的情况。先确认 `public-note-webapp` 目录没有把密钥提交上去——这个项目本身没有服务端密钥，只有会公开的 anon key 和前端密码。

初始化仓库（如果还没有）：

```bash
cd beijing_camp_1212/public-note-webapp

git init
printf ".DS_Store\nnode_modules/\n.env*\n" >> .gitignore
git add .
git status --short
```

确认 `git status` 里没有 `.DS_Store`、没有本地密钥文件，然后：

```bash
git commit -m "chore: public note webapp + deployment tutorial"
```

推送到 GitHub：

```bash
# 有 GitHub CLI
gh repo create class-prd-webapp --private --source=. --remote=origin --push
```

或网页新建仓库后：

```bash
git remote add origin git@github.com:<你的用户名>/class-prd-webapp.git
git branch -M main
git push -u origin main
```

在 Netlify 导入：

1. **Add new site → Import an existing project → GitHub**。
2. 选择刚推送的仓库。
3. 构建设置按仓库根目录位置填写：

| 仓库根目录 | Base directory | Build command | Publish directory |
|---|---|---|---|
| `public-note-webapp/` | 留空 | 留空 | `frontend` |
| `beijing_camp_1212/` | `public-note-webapp` | 留空 | `frontend` |
| `ai_camp_dev/` | `beijing_camp_1212/public-note-webapp` | 留空 | `frontend` |

4. **不要添加任何环境变量**。这个项目没有构建步骤，Netlify 的 `VITE_*` 之类变量不会被注入到 `index.html`；配置已经直接写在 HTML 里。
5. 点击 **Deploy site**。

以后 `git push` 到 `main`，Netlify 会自动重新发布。

> 如果 Netlify UI 强制要求 Build command，可以留空或填 `echo "static site"`，不会影响 `frontend` 目录被原样发布。

### 8.3 方式 C：Netlify CLI（可选）

不想连 GitHub，也不想每次拖拽：

```bash
cd beijing_camp_1212/public-note-webapp

npx netlify-cli login
npx netlify-cli deploy --prod --dir=frontend
```

第一次执行时会提示你创建或关联站点，按提示操作。`--dir=frontend` 表示直接发布这个目录，没有构建步骤。

### 8.4 验证 hash 路由

部署后逐条测试：

- [ ] `https://你的域名.netlify.app/` 显示提交页
- [ ] `https://你的域名.netlify.app/#submit` 显示提交页
- [ ] `https://你的域名.netlify.app/#display` 显示大屏页
- [ ] `https://你的域名.netlify.app/#admin` 显示密码框
- [ ] 刷新 `/#display` 和 `/#admin` 仍然是同一页面，不 404

如果 `/#display` 404，说明拖错了目录层级，站点根目录没有 `index.html`；如果访问 `/display`（没有 `#`）404，是正常的，改用 `/#display`。

不需要在 Netlify 配置 `/* → /index.html` 的 redirect。hash 路由不会请求服务器路径。

### 8.5 自定义域名（可选）

1. Netlify → **Domain management → Add a domain**。
2. 按提示修改 DNS（A 记录或 CNAME）。
3. Netlify 自动签发 HTTPS 证书。
4. 用新域名重新检查三个页面。

这个应用不需要在 Supabase 回填域名，原因见下一节。

---

## 9. 部署后收尾

### 9.1 不需要回填 Supabase 配置

和带登录的 Puppy Talkie 不同，这个项目：

- 没有 Supabase Auth，所以**不需要**配置 Site URL / Redirect URLs。
- 没有 Edge Function，所以**不需要**配置 `ALLOWED_ORIGINS`。
- Supabase REST API 默认允许浏览器跨域访问，**不需要**配置 CORS 白名单。
- 没有构建步骤，所以**不需要**在 Netlify 配环境变量。

部署完成后唯一要确认的是：`index.html` 里的 URL / key 与当前 Supabase 项目一致，且页面能正常读写数据。

### 9.2 保存三个正式地址

把下面三个地址记到课堂文档/手机备忘录：

```
学生提交：https://你的域名.netlify.app/
大屏展示：https://你的域名.netlify.app/#display
管理页：  https://你的域名.netlify.app/#admin
```

### 9.3 生成学生二维码

用 [cli.im](https://cli.im) 或任意二维码工具，把**学生提交页地址**生成二维码：

```
https://你的域名.netlify.app/
```

生成后：

- 用手机实际扫一次，确认能打开。
- 放进 PPT 的 PRD 互动页。
- 不要把管理页二维码公开给学生。

### 9.4 更新流程

改了 `index.html` 之后的固定流程：

1. 本地保存，确认配置没丢。
2. 重新部署：拖拽 `frontend` 文件夹，或 `git push`，或 `netlify deploy --prod`。
3. 打开线上地址，强刷。
4. 提交一条测试数据，确认写入和展示正常。
5. 清理测试数据。

---

## 10. 上线验收清单

### 10.1 部署与页面

- [ ] Netlify 部署成功，拿到 `https://xxx.netlify.app`
- [ ] 站点根目录直接打开就是提交页（没有多一层目录）
- [ ] `/#submit`、`/#display`、`/#admin` 都能打开
- [ ] 刷新 `/#display`、`/#admin` 不 404
- [ ] 手机 4G/5G 网络能打开（不要只测 Wi-Fi）

### 10.2 学生提交

- [ ] 姓名、三段内容都填能提交成功
- [ ] 有字段为空时提示“请填写所有字段”
- [ ] 提交成功后出现绿色 Toast
- [ ] 提交失败时出现红色提示，不会假装成功
- [ ] 375px 宽手机屏幕表单可正常填写和点击

### 10.3 大屏展示

- [ ] 大屏页能加载已有数据
- [ ] 新提交在 3 秒内出现，带飞入动画
- [ ] 右下角状态点为绿色，显示“实时更新中”
- [ ] 断网时状态点变红，恢复后继续轮询
- [ ] 1920×1080 投影下字号清晰
- [ ] 点击卡片能放大
- [ ] 页面保持前台可见（浏览器会节流后台标签页的定时器）

### 10.4 管理页

- [ ] 密码能进入，错误密码有提示
- [ ] 总条数正确
- [ ] 导出 Markdown 内容完整，姓名、三段、时间齐全
- [ ] 导出前刷新管理页，确保拉到最新提交
- [ ] 清空需要输入 `DELETE` 二次确认
- [ ] 清空后数据库为空，刷新大屏页卡片消失
- [ ] 管理页地址没有公开给学生

### 10.5 安全与数据

- [ ] `index.html` 里没有 `service_role`、`sb_secret_`、LLM key
- [ ] Supabase 表已开启 RLS
- [ ] RLS 策略至少包含 insert / select；delete 是否保留按 12.3 的决定
- [ ] 管理密码已从默认 `1212` 改成自定义的 4 位数字
- [ ] 明白 anon key 是公开的，安全边界在 RLS
- [ ] 明白“清空”按钮的删除权限目前对所有 anon 用户开放
- [ ] 学生姓名等数据只用于课堂，课后按约定删除
- [ ] 课后已导出 Markdown 备份

检查前端有没有误放服务端密钥：

```bash
cd beijing_camp_1212/public-note-webapp
grep -n "service_role\|sb_secret_\|sk-" frontend/index.html || echo "clean"
```

> `anon` / `sb_publishable_` 出现在 HTML 里是正常的，不要把它们删掉。

---

## 11. 课堂使用流程

### 11.1 上课前一天

1. 完成第 10 节验收。
2. 用手机 4G/5G 打开提交页，提交一条真实数据。
3. 电脑打开大屏页，确认 3 秒内出现。
4. 管理页导出一次，确认 Markdown 格式正确。
5. 清空测试数据。
6. 生成学生二维码，放进 PPT。
7. 可选：预填 2 条示例数据（见 4.4），课后一起清掉。
8. 确认投影分辨率、浏览器缩放 100%、关闭书签栏（F11 全屏）。
9. 关闭笔记本休眠/屏保，避免大屏轮询被暂停。
10. 准备备用方案：手机热点、纸质便签。

### 11.2 上课时

1. 老师电脑先打开 `/#display`，投屏。
2. 学生扫码打开提交页。
3. 学生填写并提交，大屏出现便签。
4. 老师观察右下角状态点：
   - 绿色：正常。
   - 红色：网络或 Supabase 异常，先切热点/刷新。
5. 15 分钟结束后，停止提交。

### 11.3 课后

1. 打开 `/#admin`，输入密码。
2. **先刷新页面**，确保导出的是最新数据。
3. 点击“导出 Markdown”，保存为：

```
outputs/prd-collection-YYYYMMDD.md
```

4. 把 Markdown 交给 AI 生成 PRD，或直接存档。
5. 确认备份后，再点“清空所有数据”，输入 `DELETE`。
6. 刷新大屏页确认卡片消失。
7. 到 Supabase Table Editor 或 SQL Editor 再确认一次数据为空。

### 11.4 应急降级

| 情况 | 处理 |
|---|---|
| 教室 Wi-Fi 不稳定 | 老师开手机热点，学生连热点后重新打开页面 |
| Netlify 域名打不开 | 换手机 4G/5G 测试；仍不行则用备用域名/本地投影 |
| Supabase 项目被暂停 | 登录 Dashboard 恢复项目，等待 1–2 分钟后刷新 |
| 大屏电脑故障 | 用老师手机打开 `/#display` 临时投屏 |
| 一切线上方案都失败 | 退回纸质便签，课后拍照补录 |

---

## 12. 安全与运维

### 12.1 这个应用的“公开”是设计的一部分

- anon / publishable key 会出现在 `index.html` 里，任何人打开 DevTools 都能看到。
- 这是正常的：它只代表“匿名用户”，真正的权限由 Supabase RLS 决定。
- 绝对不能把 `service_role` / `sb_secret_` 放进前端。这个应用也不需要它。

### 12.2 管理密码不是安全边界

`ADMIN_PWD` 是前端 JavaScript 常量：

- 查看源码即可看到。
- 即使不知道密码，也可以绕过页面直接用 anon key 调 API。
- 它只能防止学生“误点进管理页”，不能防止恶意操作。

### 12.3 删除权限的风险与收紧方案

当前 `schema.sql` 给 anon 开放了 `DELETE`，是为了让管理页“一键清空”可用。代价是：**任何拿到 anon key 的人都能删掉全部数据**。

如果这是长期公开的站点，建议收紧。两种方案：

**方案 A：关掉前端删除，改用 SQL Editor 清理**

```sql
drop policy if exists "anyone can delete" on public.user_stories;
```

之后管理页的“清空”按钮会失败；课后到 Supabase SQL Editor 执行：

```sql
delete from public.user_stories;
```

SQL Editor 使用 postgres 角色，会绕过 RLS，所以能删。

**方案 B：保留课堂便利，接受风险**

课堂使用 15 分钟、数据不敏感、课后立即清理，可以保留 delete 策略。至少做到：

- 不收集敏感信息。
- 课后导出后立即清空。
- 不把管理页地址公开。
- 课堂结束后考虑删除 Supabase 项目或重置 anon key。

### 12.4 限制输入长度（可选）

前端没有设置 `maxlength`，恶意用户可以提交超长文本。可以加数据库约束：

```sql
alter table public.user_stories
  add constraint student_name_length check (char_length(student_name) between 1 and 30),
  add constraint role_length check (char_length(role) between 1 and 200),
  add constraint want_length check (char_length(want) between 1 and 200),
  add constraint so_that_length check (char_length(so_that) between 1 and 200);
```

如果已经有不合规数据，先清理再加约束。

### 12.5 数据隐私

- `student_name` 是个人信息，虽然只是姓名，也应在课堂开始时说明用途。
- 不要让学生填写手机号、邮箱、身份证号等敏感信息。
- 课后导出后按约定删除数据。
- 如果要把数据公开（例如发公众号），先匿名化。

### 12.6 国内网络与 CDN 依赖

当前 `index.html` 从 jsDelivr 加载 supabase-js：

```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"></script>
```

> **注意**：旧写法 `dist/main.umd.min.js` 在 supabase-js 2.120 中已经不存在，会返回 404，导致页面报 `supabase is not defined`。当前正确路径是 `dist/umd/supabase.js`；如果以后再次 404，打开 [jsDelivr 包页面](https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/) 查看最新文件列表。

如果教室网络访问不了 jsDelivr，页面会报 `supabase is not defined`，提交/展示全部失效。

**更稳的做法：把 SDK 下载到本地。**

```bash
cd beijing_camp_1212/public-note-webapp/frontend

mkdir -p vendor
curl -L "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js" \
  -o vendor/supabase-js@2.js

ls -lh vendor/supabase-js@2.js
```

确认文件不是空的（通常几百 KB），然后把 `index.html` 里的 script 改成：

```html
<script src="vendor/supabase-js@2.js"></script>
```

重新部署时记得把 `vendor/` 一起上传/提交。这样即使 CDN 挂了，页面也能正常读写 Supabase（Supabase API 本身仍需网络可达）。

> 也可以把版本号固定：先在 npm 页面查当前 2.x 的具体版本，把 URL 里的 `@2` 换成该版本号，避免 CDN 上的 `@2` 某天升级带来意外变化。
>
> 如果 jsDelivr 完全打不开，可以在能访问的电脑上下载后拷贝到 `frontend/vendor/`；也可以用 npm 取包：
>
> ```bash
> cd beijing_camp_1212/public-note-webapp
> npm pack @supabase/supabase-js@2
> tar -xzf supabase-supabase-js-*.tgz
> mkdir -p frontend/vendor
> cp package/dist/umd/supabase.js frontend/vendor/supabase-js@2.js
> ```

### 12.7 Supabase 免费版注意事项

- 免费项目长时间无活动会被暂停（通常约 7 天）。上课前提前打开一次，或在 Dashboard 恢复。
- 免费版数据库 500MB，课堂数据远远用不到。
- 免费版有 egress/请求方面的合理使用限制；一个班 10–12 人、一个大屏轮询，压力很小。
- 具体额度和暂停策略以 Supabase 官网当期说明为准。

### 12.8 轮换 key

- 如果 anon / publishable key 泄露（本来就是公开的），一般不需要轮换。
- 如果怀疑有人滥用，可在 Supabase Dashboard 轮换 publishable key，然后更新 `index.html` 并重新部署。
- 轮换 legacy JWT secret 会让所有旧 anon key 失效，操作前确认影响范围。
- 轮换后记得重新测试提交、展示、管理三个页面。

### 12.9 备份与删除项目

- 课后导出 Markdown 就是最重要的备份。
- Supabase Table Editor 支持导出 CSV，可作为额外备份。
- 如果课程结束不再使用：
  1. 先导出数据。
  2. Supabase → Project Settings → General → **Delete project**。
  3. Netlify → Site configuration → **Delete site**。
- 删除后域名和 API 都会失效，确认不再需要再操作。

---

## 13. 常见问题（Troubleshooting）

### 13.1 页面能打开，但提交没反应 / 控制台报 `supabase is not defined`

原因：supabase-js CDN 没加载成功。

处理：

1. 打开 DevTools → Network，看 `supabase.js` 是否红色失败。
2. 确认 script 地址不是旧的 `dist/main.umd.min.js`（会 404），当前应为 `dist/umd/supabase.js`。
3. 换网络（4G/热点）再试。
4. 按 [12.6](#126-国内网络与-cdn-依赖) 把 SDK 下载到 `frontend/vendor/`，改成本地引用。
5. 确认 `<script>` 路径拼写正确，重新部署。

### 13.2 提交失败，控制台报 `Invalid API key`

- `SUPABASE_ANON` 填错、复制不完整、带了空格/换行。
- 用了别的项目的 key。
- 把 secret key 当成了 anon key（secret key 不能放前端，也不该用）。
- 修改后没有重新部署，线上还是旧文件。

### 13.3 提交失败，报 `relation "public.user_stories" does not exist`

- 建表 SQL 没执行。
- SQL 执行到了别的 Supabase 项目。
- 表建在了别的 schema（本教程要求 `public`）。
- 项目的 Data API 没有暴露 `public` schema：Dashboard → **Integrations → Data API**，确认 Exposed schemas 包含 `public`。

回到当前项目 SQL Editor，重新执行第 4.2 节脚本，并确认 URL 里的 project ref 一致。

### 13.4 提交失败，报 RLS 或权限错误

**报 `new row violates row-level security policy`：**

- 表开了 RLS，但 insert 策略没建。
- 策略建给了别的角色（应为 `anon`）。
- 策略的 `with check` 不是 `true`。

执行第 4.3 节的策略查询，确认 `anyone can insert` 存在。必要时重建：

```sql
drop policy if exists "anyone can insert" on public.user_stories;

create policy "anyone can insert"
  on public.user_stories
  for insert
  to anon
  with check (true);
```

**报 `permission denied for table user_stories`：**

说明 anon 角色没有表级权限。RLS 策略只控制“行”，表级 grant 也要有。执行：

```sql
grant usage on schema public to anon;
grant select, insert, delete on public.user_stories to anon;
```

如果你已经按 12.3 删除了 delete 策略，这里就不要 grant delete：

```sql
grant usage on schema public to anon;
grant select, insert on public.user_stories to anon;
```

### 13.5 大屏页不更新

按顺序检查：

1. 大屏页右下角状态点是不是红色。
2. 学生提交是否真的成功（学生端有绿色 Toast）。
3. Supabase Table Editor 里是否能看到新行。
4. 是否打开了 `/#display`，而不是别的页面。
5. 大屏标签页是否被浏览器切到后台/最小化（后台定时器会被节流）。
6. Supabase 项目是否被暂停。
7. 刷新大屏页，确认已有数据能加载。

轮询间隔是 3 秒，正常最多等 3–5 秒。

**如果状态一直停在“连接中…”，一个都不显示：**

旧版 `index.html` 在 `pollingStarted` 初始化之前就调用了 `route()`。直接打开 `/#display` 时，`startPolling()` 会抛：

```
ReferenceError: Cannot access 'pollingStarted' before initialization
```

轮询不会启动，状态就永远停在“连接中…”。

最新代码已经把 `route()` 的启动调用移到脚本末尾。处理方式：

1. 确认部署的是最新 `frontend/index.html`。
2. 查看线上源码末尾是否有 `route();`，并且它在 `let pollingStarted` 声明之后。
3. 重新部署后，用无痕窗口直接打开 `/#display` 测试。

### 13.6 大屏页显示“连接失败，重试中…”

- 网络断开或代理拦截了 `*.supabase.co`。
- Supabase 项目暂停。
- URL/key 填错，请求一直 401。
- 浏览器插件/学校网络拦截。

先打开 `https://<project-ref>.supabase.co/rest/v1/user_stories?select=*` 看是否可达（会返回 401 或 JSON，说明网络通）。

如果 Console 明确报 CORS，通常是网络代理、浏览器插件或企业网关改写了请求。Supabase REST API 默认允许浏览器跨域访问，本项目不需要配置 CORS 白名单。

### 13.7 管理页密码不对 / 进不去

- 默认密码是 `1212`，确认没有改过。
- 搜索 `ADMIN_PWD` 确认当前值。
- 输入框限制 4 位；如果密码超过 4 位，同时改 `maxlength`。
- 线上还是旧版本？重新部署并强刷。
- 密码区分大小写和全角/半角。

### 13.8 导出 Markdown 没有复制成功

- `navigator.clipboard` 需要安全上下文：HTTPS 或 localhost。
- 用局域网 IP 的 HTTP 地址访问时可能不可用；部署到 Netlify 的 HTTPS 域名即可。
- 浏览器可能拦截剪贴板权限，允许后再点一次。
- 即使复制失败，页面下方仍会显示预览，可以手动全选复制。

### 13.9 导出内容少了最新提交

管理页在输入密码进入时只加载一次数据。学生后提交的内容不会自动进入 `adminData`。

处理：导出前刷新管理页，重新输入密码进入，再导出。

### 13.10 清空没反应 / 报错

- 二次确认必须输入大写的 `DELETE`。
- delete 策略被删掉了（见 12.3 方案 A）。
- 网络问题或项目暂停。
- 清空只删数据库，不会删除大屏页上已经显示的卡片；刷新大屏页即可。

### 13.11 刷新 `/#display` 出现 404

检查两点：

1. 地址是不是写成了 `/display`（没有 `#`）。正确写法是 `/#display`。
2. Netlify 拖拽时是不是拖错了层级，导致站点根目录没有 `index.html`。

这个应用不需要 Netlify redirect 规则。

### 13.12 Netlify 部署后打开是 404 / 目录列表

- 拖拽时拖了 `public-note-webapp` 根目录，站点根目录变成 `frontend/` 子目录。
- 重新拖拽 `frontend` 文件夹本身。
- 如果用 Git 部署，检查 Publish directory 是否为 `frontend`。

### 13.13 改了 HTML，线上没变化

- 没有重新部署。
- 部署成功了，但浏览器缓存了旧文件；强刷。
- 拖拽到了另一个 Netlify 站点（Netlify Drop 每次可能创建新站点）。
- Git 部署时提交没推上去，或 Netlify 构建失败。

### 13.14 Supabase 项目自动暂停

免费项目长期无活动会暂停。登录 Dashboard，找到项目，点击恢复，等 1–2 分钟。数据通常会保留，但以 Supabase 当前策略为准。重要数据务必提前导出。

### 13.15 手机打不开 Netlify 地址

- 先用 4G/5G 排除 Wi-Fi 问题。
- 用热点测试。
- 检查二维码是不是指向了正确域名。
- 某些网络对 `*.netlify.app` 不稳定，可绑定自定义域名，或准备备用托管。
- 课堂前一定做一次真实手机网络测试。

### 13.16 时间显示不对

- `created_at` 存的是 UTC，前端用浏览器本地时区显示。
- 检查老师电脑/学生手机的时区设置。
- 如果投影电脑时区错误，所有卡片时间都会偏。

### 13.17 学生重复提交

当前设计不去重，同一个学生可以提交多条。处理方式：

- 管理页导出后人工合并。
- 或在 SQL Editor 删除重复数据（按姓名 + 时间保留最新一条）：

```sql
delete from public.user_stories a
using public.user_stories b
where a.student_name = b.student_name
  and a.created_at < b.created_at;
```

执行前先备份/导出。

### 13.18 中文变成乱码

确认 `index.html` 保存为 UTF-8，且 `<meta charset="UTF-8">` 没被删。数据库本身是 UTF-8，一般不会乱码。

### 13.19 `gen_random_uuid()` 报错

Supabase 默认可以使用 `gen_random_uuid()`。如果遇到 `function does not exist`，在 SQL Editor 执行：

```sql
create extension if not exists pgcrypto;
```

然后重新执行建表脚本。

### 13.20 想换管理页 URL

`#admin` 只是 hash，不是秘密。想稍微隐蔽一点，可以改 `index.html` 里的路由表：

```javascript
const PAGES = {
  '#submit': 'page-submit',
  '#display': 'page-display',
  '#admin-x7k9p': 'page-admin'
};
```

之后管理页地址变成：

```
https://你的域名.netlify.app/#admin-x7k9p
```

这仍然不是安全措施，只是降低误入概率。

---

## 14. 命令速查

```bash
# ---------- 本地开发 ----------
cd beijing_camp_1212/public-note-webapp/frontend

# 起本地静态服务器（二选一）
python3 -m http.server 8000
npx serve -l 8000 .

# 打开
# http://localhost:8000/
# http://localhost:8000/#display
# http://localhost:8000/#admin


# ---------- Supabase REST 测试 ----------
SUPABASE_URL="https://<project-ref>.supabase.co"
SUPABASE_ANON="<anon-key>"

# 查询
curl -s "$SUPABASE_URL/rest/v1/user_stories?select=*" \
  -H "apikey: $SUPABASE_ANON"

# 插入
curl -s -X POST "$SUPABASE_URL/rest/v1/user_stories" \
  -H "apikey: $SUPABASE_ANON" \
  -H "Content-Type: application/json" \
  -H "Prefer: return=representation" \
  -d '{"student_name":"测试同学","role":"学生","want":"测试提交","so_that":"确认接口可用"}'

# 旧版 eyJ anon key 如遇 401，再补：
#   -H "Authorization: Bearer $SUPABASE_ANON"


# ---------- Netlify ----------
# 方式 C：CLI 部署
npx netlify-cli login
npx netlify-cli deploy --prod --dir=frontend

# 方式 B：Git 部署
git add .
git commit -m "update: index.html"
git push


# ---------- 安全自检 ----------
grep -n "service_role\|sb_secret_\|sk-" frontend/index.html || echo "clean"


# ---------- 可选：本地化 supabase-js ----------
mkdir -p frontend/vendor
curl -L "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js" \
  -o frontend/vendor/supabase-js@2.js
```

常用 SQL：

```sql
-- 查看数据
select * from public.user_stories order by created_at;

-- 查看策略
select policyname, cmd, roles
from pg_policies
where schemaname = 'public' and tablename = 'user_stories';

-- 清空数据（SQL Editor 绕过 RLS）
delete from public.user_stories;

-- 收紧删除权限
drop policy if exists "anyone can delete" on public.user_stories;
```

---

## 15. 成本

| 项目 | 免费额度/价格 | 说明 |
|---|---|---|
| Netlify Free | 免费 | 静态托管、HTTPS、自动部署；一个班用量极小 |
| Supabase Free | 免费 | 500MB 数据库、足够课堂使用的 REST 请求额度；长期不活跃会暂停 |
| 域名 | 约 ¥50–100/年 | 可选；`*.netlify.app` 也能用 |
| 合计 | **0 元起** | 课堂场景免费版足够 |

没有 LLM 调用，也就没有 token 费用。唯一成本是可选的域名。

> 以上为量级参考，具体额度和价格以 Netlify / Supabase 当期官网为准。

---

## 16. 与现有文档的关系

| 文档 | 定位 |
|---|---|
| `tutorial2.md`（本文） | **完整部署教程，当前以此为准** |
| `manual.md` | 15 分钟速查版，适合已经熟悉流程的人 |
| `docs/deploy-guide.md` | 早期草稿；其中 `display.html` / `admin.html` 的说法已过时，当前是单文件 hash 路由 |
| `brief.md` | 产品需求背景，受保护文件，不要随意覆盖 |
| `backend/schema.sql` | 数据库结构的源头，修改表结构时同步更新 |
| `docs/prd-v0.1.md` | 初版 PRD，含背景和范围 |

另外，`brief.md` 里提到过 Realtime 订阅，但当前 `index.html` 的实现是 **3 秒轮询**。以代码为准：不需要开启 Replication，也不需要 WebSocket 配置。

---

## 17. 需要人工准备的信息

以下信息只有你能提供，Agent 不能代填：

- Supabase 账号、项目 URL、anon / publishable key
- Supabase 数据库密码（本教程用不到，但请保存）
- Netlify 账号授权
- 管理页密码
- 自定义域名 DNS（可选）
- 学生数据的收集与删除约定

安全提醒：

- 不要在公开聊天、GitHub issue、截图里发 **service_role / secret key**。
- anon / publishable key 可以放前端，但不要和 secret key 搞混。
- 管理页密码不要当成真正的安全措施。
- 课后导出并清理学生数据。

---

## 18. 官方参考

- Supabase Dashboard：<https://supabase.com/dashboard>
- Supabase 文档：<https://supabase.com/docs>
- Supabase API Keys 说明：<https://supabase.com/docs/guides/api/api-keys>
- Netlify 控制台：<https://app.netlify.com>
- Netlify Drop：<https://app.netlify.com/drop>
- Netlify 文档：<https://docs.netlify.com/>
- supabase-js CDN：<https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/>

---

完成以上步骤后，学生扫码就能提交，老师投屏就能看到便签墙，课后一键导出 Markdown。祝课堂顺利。
