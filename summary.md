# 课堂收集工具开发与部署总结（教学版）

> 项目：`beijing_camp_1212/public-note-webapp`
> 用途：备课、课堂讲解、项目复盘。不是部署手册。
> 部署细节见 `tutorial3.md`；单表单旧版教程见 `tutorial2.md`。
>
> 当前结构：多收集表。根路径 `/` 自动跳到新表单 `/ideas/`，原表单保留在 `/prd-1212/`。
> 当前部署方式：Netlify 手动拖拽 `frontend` 文件夹；`git push` 不会自动更新线上（除非另外接了 Git 集成）。

---

## 0. 一页看懂

### 0.1 架构

```
学生手机 / 老师电脑
   │  HTTPS
   ▼
Netlify（静态托管）
   └─ frontend/
        ├─ index.html          → 跳转到 /ideas/
        ├─ prd-1212/           → 原表单（12/12 PRD 收集）
        └─ ideas/              → 新表单（12/13 Web App / 小程序想法）
             ├─ #submit       学生提交
             ├─ #display      大屏便签墙（每 3 秒轮询）
             └─ #admin        管理页（导出 / 清空）
   │  HTTPS + publishable key
   ▼
Supabase
   ├─ PostgREST API（自动生成 REST 接口）
   ├─ Postgres 数据库
   │    ├─ user_stories       旧表单数据
   │    └─ form_submissions   新表单 / 多表单数据
   └─ RLS（行级安全策略）
```

### 0.2 三个关键地址

| 页面 | 地址 |
|---|---|
| 新表单学生页 | `https://public-note.netlify.app/ideas/` |
| 新表单大屏 | `https://public-note.netlify.app/ideas/#display` |
| 新表单管理 | `https://public-note.netlify.app/ideas/#admin` |
| 原表单学生页 | `https://public-note.netlify.app/prd-1212/` |
| 原表单大屏 | `https://public-note.netlify.app/prd-1212/#display` |
| 原表单管理 | `https://public-note.netlify.app/prd-1212/#admin` |

管理密码目前是 `1234`。它只是前端遮挡，不是安全边界。

### 0.3 技术栈一句话

**纯 HTML/CSS/JavaScript 前端 + Supabase（Postgres + REST + RLS）+ Netlify 静态托管 + GitHub 版本管理**。没有自建后端、没有构建步骤、没有登录系统。

---

## 1. 使用了什么工具

### 1.1 技术栈总表

| 层 | 工具/技术 | 在本项目里的作用 |
|---|---|---|
| 前端 | HTML5 | 页面结构 |
| 前端 | CSS3 | 表单、便签墙、管理页样式 |
| 前端 | 原生 JavaScript | 路由、表单校验、提交、轮询、导出、单张隐藏/显示 |
| 前端 | supabase-js v2（UMD） | 浏览器里调用 Supabase REST API |
| 前端 | Hash 路由 | `#submit` / `#display` / `#admin` 三个页面共用同一个 HTML |
| 数据库 | Supabase Postgres | 存提交数据 |
| 数据库 | SQL | 建表、索引、RLS 策略、grant |
| 数据库 | PostgREST / Data API | Supabase 自动把表暴露成 REST 接口 |
| 数据库 | RLS（Row Level Security） | 控制匿名用户能读/写/删哪些行 |
| 托管 | Netlify | 静态网站托管、HTTPS、拖拽部署 |
| CDN | jsDelivr | 加载 supabase-js |
| 版本管理 | Git + GitHub | 代码版本、备份、协作 |
| 调试 | Chrome DevTools | Console、Network、查看请求和报错 |
| 调试 | curl | 不经过浏览器，直接测 Supabase REST API |
| 本地开发 | Python `http.server` / `npx serve` | 本地起静态服务器 |
| 可选 | Node.js / npm | 本地服务器、下载 supabase-js 包 |
| 可选 | 二维码工具（如 cli.im） | 给学生扫码进入 `/ideas/` |

### 1.2 没有使用的东西（以及为什么）

| 没用 | 原因 |
|---|---|
| React / Vue / Vite | 页面很简单，原生 HTML/JS 足够；也避免构建步骤 |
| 自建后端（FastAPI / Express） | Supabase 直接提供 REST API，不需要自己写服务器 |
| SQLite（线上） | 静态站点无法直接运行 SQLite；线上用 Supabase Postgres。SQLite 只适合本地单机原型 |
| Supabase Auth | 这个工具不需要学生注册登录；匿名提交即可 |
| Supabase Edge Function | 没有需要隐藏的服务端密钥或复杂逻辑；浏览器直接调 REST |
| Docker | 没有本地后端/函数需要容器 |
| Supabase CLI | 建表通过 Dashboard 的 SQL Editor 完成，没必要装 CLI |
| Netlify 环境变量 / 构建命令 | 没有构建步骤；配置直接写在静态 JS 文件里 |

> 对比：Puppy Talkie 的本地版本是 **React + Vite + FastAPI + SQLite**；云端版本用 **Supabase Edge Function + Postgres**。这个收集工具更轻：**HTML/JS + Supabase Postgres**，没有自建后端。

### 1.3 账号与外部服务

| 服务 | 用途 | 当前配置 |
|---|---|---|
| Supabase | 数据库 + REST API | 项目 URL：`https://gcfivxuvhlrrrnenmsms.supabase.co` |
| Netlify | 静态托管 | 站点：`public-note.netlify.app` |
| GitHub | 代码仓库 | `https://github.com/EthanNovum/public-note` |
| jsDelivr | 前端 SDK CDN | `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js` |

> Supabase 的 **publishable key** 会出现在前端源码里，这是设计如此；不要把它和 **secret key** 搞混。secret key 绝对不能进前端。

---

## 2. 整个过程：从本地代码到线上

### 2.1 本地原型

最初的形态非常简单：

```
public-note-webapp/
├── frontend/
│   └── index.html       ← 所有 HTML/CSS/JS 在一个文件里
├── backend/
│   └── schema.sql       ← Supabase 建表 SQL
└── manual.md            ← 早期速查手册
```

`index.html` 里直接写死 Supabase 配置：

```js
const SUPABASE_URL  = 'https://YOUR-PROJECT.supabase.co';
const SUPABASE_ANON = 'YOUR-ANON-KEY';
const ADMIN_PWD     = '1212';
```

本地用 Python 起静态服务器：

```bash
cd beijing_camp_1212/public-note-webapp/frontend
python3 -m http.server 8000
```

打开 `http://localhost:8000/`，通过 `#submit` / `#display` / `#admin` 切换页面。

**这一步的教学点**：

- 前端就是浏览器里的 HTML/CSS/JS。
- 没有后端服务器也能打开页面，但数据只存在内存里，刷新就没。
- 要让数据持久化，需要数据库 + API。

### 2.2 在 Supabase 里做了什么

#### 2.2.1 创建项目

1. 登录 Supabase Dashboard。
2. New project：名称、数据库密码、区域（Tokyo / Singapore）。
3. 等待项目可用，记录 Project URL 和 publishable / anon key。

#### 2.2.2 旧表单表：`user_stories`

```sql
create table if not exists public.user_stories (
  id          uuid primary key default gen_random_uuid(),
  student_name text not null,
  role        text not null,
  want        text not null,
  so_that     text not null,
  created_at  timestamptz not null default now()
);

alter table public.user_stories enable row level security;

create policy "anyone can insert"
  on public.user_stories for insert to anon with check (true);

create policy "anyone can select"
  on public.user_stories for select to anon using (true);

create policy "anyone can delete"
  on public.user_stories for delete to anon using (true);
```

对应旧表单的四个问题：姓名 / 作为 / 我想要 / 以便。

#### 2.2.3 新表单表：`form_submissions`

多表单改造时新增：

```sql
create table if not exists public.form_submissions (
  id          uuid primary key default gen_random_uuid(),
  form_id     text not null,
  student_name text not null,
  answers     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists form_submissions_form_id_created_at_idx
  on public.form_submissions (form_id, created_at);

alter table public.form_submissions enable row level security;

-- insert / select / delete 三条策略，和旧表类似
-- 具体见 backend/schema-forms.sql
```

`form_id` 用来区分不同收集表；`answers` 用 JSONB 存该表单的任意问题答案。这样以后加表单不用改数据库结构。

#### 2.2.4 RLS 和 grant

- RLS 控制“行”：谁能读、写、删哪些行。
- grant 控制“表”：anon 角色有没有这张表的 select/insert/delete 权限。
- 两者都要有：缺 grant 会报 `permission denied`，缺 RLS 策略会报 `violates row-level security policy`。
- SQL Editor 默认用 postgres 角色，会绕过 RLS；不能用它来验证“学生看不见别人数据”。

### 2.3 配置前端并本地联调

把 Supabase URL 和 anon/publishable key 填进前端配置，然后本地测试：

1. 学生页填一条数据，提交。
2. 大屏页 3 秒内出现新便签。
3. 管理页输入密码，导出 Markdown。
4. 清空数据。
5. 用 curl 直接测 REST，确认不是前端问题。

**curl 示例**：

```bash
curl -s "https://<project-ref>.supabase.co/rest/v1/form_submissions?select=*" \
  -H "apikey: sb_publishable_..."
```

新版 publishable key 只放 `apikey` 请求头，不要放 `Authorization: Bearer`；旧版 `eyJ...` anon key 如果 401，再加 Bearer。

### 2.4 第一次上线：Netlify

1. 登录 Netlify。
2. 进入现有站点 → **Deploys**。
3. 把整个 `frontend` 文件夹拖到拖拽区。
4. 等 deploy 变成 **Published**。
5. 打开 `https://public-note.netlify.app/`。

关键配置：

| 配置项 | 值 |
|---|---|
| Publish directory | `frontend` |
| Build command | 留空（没有构建步骤） |
| Environment variables | 不需要 |
| SPA redirect | 不需要（用 hash 路由） |

**教学点**：

- Netlify 是静态托管：它只发文件，不运行 Python/Node 后端。
- 拖拽的是 `frontend` 文件夹本身，不是项目根目录；拖错会出现 404。
- `git push` 不等于线上更新；当前站点是手动拖拽部署。

### 2.5 GitHub 版本管理

本地初始化 Git 仓库，推送到：

```
https://github.com/EthanNovum/public-note
```

关键提交（可以作为课堂演示的时间线）：

| 提交 | 内容 |
|---|---|
| `f44d1a0` | 初始项目 + tutorial |
| `223568f` | 修复 supabase-js CDN 地址；加 `.env.sample` |
| `9d377af` | 修复直接打开 `#display` 卡在“连接中” |
| `ad85caf` | 多表单结构：`/prd-1212/` + `/ideas/` + `form_submissions` |
| `9fe492f` | 大屏隐藏/显示便签（首版为全局，后改为单张） |
| `0cd16f1` | 改为单张便签隐藏/显示（替代全局隐藏） |

### 2.6 多表单改造

原来的问题：所有东西都在 `frontend/index.html`，只有一个表单。

改造后：

```
frontend/
├── index.html                 ← 根路径：跳转到 /ideas/
├── shared/
│   ├── app.js                 ← 通用逻辑
│   ├── styles.css             ← 通用样式
│   └── supabase-config.js     ← Supabase URL + publishable key
├── prd-1212/
│   └── index.html             ← 原表单（自包含，旧结构）
└── ideas/
    ├── index.html             ← 新表单壳
    └── config.js              ← 新表单的问题配置
```

关键设计：

- **一套 shared app** 负责渲染表单、提交、大屏轮询、管理页导出/清空。
- **每个表单一个配置文件夹**（例如 `ideas/config.js`），只改问题，不改通用代码。
- **一张通用表** `form_submissions`，用 `form_id` 区分表单，用 `answers jsonb` 存任意问题。
- 原表单保持独立，继续用 `user_stories`，不动旧数据。
- 根路径重定向到新表单；旧表单移到 `/prd-1212/`。

### 2.7 线上代码具体改了什么

1. **SDK 地址**：`dist/main.umd.min.js`（已 404）→ `dist/umd/supabase.js`。
2. **路由初始化顺序**：`route()` 从脚本中间移到末尾，避免 `pollingStarted` 未初始化。
3. **根路径**：`frontend/index.html` 变成跳转页，跳到 `/ideas/`。
4. **旧表单路径**：`frontend/index.html` → `frontend/prd-1212/index.html`。
5. **新表单**：`frontend/ideas/` + `frontend/shared/`。
6. **配置外置**：Supabase URL/key 放到 `shared/supabase-config.js`；问题配置放到 `ideas/config.js`。
7. **新表**：`form_submissions` + RLS + 索引。
8. **单张便签隐藏/显示**：每张便签右上角按钮。
9. **管理页导出**：先显示预览，再尝试复制剪贴板，避免剪贴板失败时没有反馈。

### 2.8 单张便签隐藏/显示功能

位置：大屏页 `/ideas/#display` 的每张便签右上角。

- **🙈 隐藏这张便签**：保持原来的卡片大小，内容替换为「🙈 已隐藏」，其他便签不受影响。
- **👁️ 显示这张便签**：在隐藏卡片的右上角再点一次，恢复原来的内容。
- 隐藏的便签仍然计入顶部「N 条」；刷新页面后默认全部显示。
- 隐藏状态下点击卡片本身不会打开详情，避免意外露出内容。

实现要点：

- `hiddenCardIds` 记录被隐藏的便签 id。
- 每张卡片有 `.card-toggle` 按钮和 `.card-hidden-label`。
- 隐藏时给卡片加 `.card--hidden` 类，CSS 隐藏内容并显示居中的「已隐藏」提示；隐藏前记录卡片宽高，保证尺寸不变。
- 轮询继续，新提交仍然写入数据库；其他便签和数据库都不受影响。

> 该功能已在代码中；如果线上还是旧版本，重新拖 `frontend` 到 Netlify **Deploys** 后生效。

### 2.9 当前文件地图

| 文件 | 作用 |
|---|---|
| `frontend/index.html` | 根路径跳转页（保留 hash） |
| `frontend/ideas/index.html` | 新表单壳：加载 CSS、SDK、config、app |
| `frontend/ideas/config.js` | 新表单标题、问题、必填、placeholder、导出字段 |
| `frontend/shared/app.js` | 通用表单/提交/大屏/管理/单张隐藏显示逻辑 |
| `frontend/shared/styles.css` | 通用样式 |
| `frontend/shared/supabase-config.js` | Supabase URL + publishable key |
| `frontend/prd-1212/index.html` | 原表单（自包含，旧表 `user_stories`） |
| `frontend/.env.sample` | 配置模板（不会被自动读取） |
| `backend/schema.sql` | 旧表 `user_stories` |
| `backend/schema-forms.sql` | 新表 `form_submissions` |
| `tutorial2.md` | 单表单旧版完整教程 |
| `tutorial3.md` | 多表单部署/新增表单指南 |

---

## 3. 涉及的基本概念（教学解释）

### 3.1 前端、后端、数据库

| 概念 | 一句话 | 在本项目里 |
|---|---|---|
| 前端 | 用户能看到、能点击的部分，在浏览器里运行 | `frontend/` 里的 HTML/CSS/JS |
| 后端 | 处理逻辑、校验身份、操作数据的部分，在服务器上运行 | Supabase 的 API 层（PostgREST） |
| 数据库 | 永久存数据的地方 | Supabase Postgres 里的表 |

**类比**：

- 前端 = 餐厅的点餐界面和菜单。
- 后端 = 服务员 + 后厨流程。
- 数据库 = 仓库/账本。

本项目没有自己写后端代码，Supabase 直接提供了“数据库 + 自动 API”。

### 3.2 HTTP、API、REST、JSON、CRUD

- **HTTP**：浏览器和服务器说话的协议。常见方法：
  - `GET` 读取
  - `POST` 新建
  - `PATCH` 修改
  - `DELETE` 删除
- **API**：两个程序之间的接口。前端不是直接“打开数据库”，而是发 HTTP 请求给 API。
- **REST**：一种 API 风格，用 URL 表示资源，用 HTTP 方法表示动作。
  - `GET /rest/v1/form_submissions` → 查列表
  - `POST /rest/v1/form_submissions` → 新建
  - `DELETE /rest/v1/form_submissions?id=eq.xxx` → 删除
- **JSON**：请求和响应的数据格式，长这样：

```json
{
  "form_id": "ideas-1213",
  "student_name": "张三",
  "answers": {
    "idea": "猫猫狗狗 —— 一个记录宠物喂药时间的小应用",
    "audience": "我自己"
  }
}
```

- **CRUD**：Create / Read / Update / Delete，增查改删。

**常见状态码**：

| 状态码 | 含义 | 本项目例子 |
|---|---|---|
| `200` | 成功 | 查询成功 |
| `201` | 创建成功 | 提交一条便签 |
| `204` | 成功但无返回体 | 删除成功 |
| `400` | 请求格式错误 | JSON 写错 |
| `401` | 未认证/Key 错 | anon key 填错 |
| `403` | 没权限 | RLS/CORS/策略问题 |
| `404` | 找不到 | 表不存在、路径错 |
| `409` | 冲突 | 唯一约束冲突 |
| `500` | 服务器错误 | 数据库/上游异常 |

### 3.3 Supabase 是什么

Supabase = **Postgres 数据库 + 自动 REST API + Auth + Storage + Realtime + Edge Functions** 的一套托管服务。

本项目只用了其中三样：

1. **Postgres**：存数据。
2. **PostgREST / Data API**：把表自动变成 REST 接口。
3. **RLS**：控制匿名用户能做什么。

**教学点**：

- 不需要自己写“增删改查”的服务器代码。
- 但“自动 API”不等于“没有权限控制”；权限在 RLS。
- Supabase Dashboard 的 Table Editor / SQL Editor 是管理工具，不是前端。

### 3.4 API Key：publishable / anon 与 secret / service_role

| Key | 权限 | 能否放前端 | 在本项目 |
|---|---|---|---|
| publishable / anon | 低权限，映射到 `anon` 角色 | ✅ 可以 | 前端使用 |
| secret / service_role | 高权限，绕过 RLS | ❌ 绝对不行 | 没有使用 |

**为什么 publishable key 可以公开？**

因为它本身不授予“所有数据权限”；它只代表“匿名用户”。真正能读/写什么，由 RLS 策略决定。

**secret key 为什么危险？**

它绕过 RLS，等于数据库管理员。一旦进前端，任何人都能拿走并清空/篡改数据。

**教学点**：

- “Key 公开”不等于“数据公开”；要看 RLS。
- 但本项目确实把 select/delete 开放给了 anon，所以数据对拿到 key 的人是可读/可删的；这是课堂场景的取舍。

### 3.5 RLS（Row Level Security，行级安全）

RLS 是 Postgres 的功能：对每一行数据判断“当前角色能不能读/写/删”。

本项目里的策略：

```sql
create policy "anyone can insert"
  on public.form_submissions
  for insert
  to anon
  with check (true);

create policy "anyone can select"
  on public.form_submissions
  for select
  to anon
  using (true);

create policy "anyone can delete"
  on public.form_submissions
  for delete
  to anon
  using (true);
```

解释：

- `to anon`：匿名角色（publishable key 未登录时）。
- `using`：查询/删除时，哪些行可见/可删。
- `with check`：插入/修改时，新行是否允许。
- `true`：全部允许（课堂场景简化）。

**重要**：

- 没有策略 = 默认拒绝。
- 只有 grant 没有策略 = 仍然被 RLS 拒绝。
- SQL Editor 用 postgres 角色，绕过 RLS，不能用来测试“学生隔离”。
- 管理密码不是 RLS；它只是前端 JS 里的字符串。

### 3.6 SQL 基础

| 概念 | 解释 | 本项目例子 |
|---|---|---|
| 表（table） | 一类数据的集合 | `form_submissions` |
| 列（column） | 表里的字段 | `student_name`、`answers` |
| 主键（primary key） | 唯一标识一行 | `id` |
| UUID | 全局唯一 ID | `gen_random_uuid()` |
| 类型 | 字段的数据类型 | `text`、`jsonb`、`timestamptz` |
| 默认值 | 不填时自动生成 | `created_at default now()` |
| 非空 | 不允许空值 | `not null` |
| 索引 | 加速查询 | `(form_id, created_at)` |
| RLS | 行级权限 | `enable row level security` |
| 策略 | RLS 规则 | `create policy ...` |
| grant | 表级权限 | `grant select ... to anon` |
| JSONB | 存 JSON 的二进制格式，可查询 | `answers jsonb` |

**为什么用 `jsonb` 存答案？**

因为不同表单的问题不一样。旧表单是固定的 `role/want/so_that`，新表单是 `idea/audience/source`；以后可能还有别的问题。用一个 `answers jsonb` 可以存任意结构，不用每加一个问题就改表。

**代价**：

- 查询/统计不如固定列方便。
- 数据约束要在应用层或数据库约束里自己做。
- 导出/展示需要知道当前表单的字段配置。

### 3.7 SQLite 与 Postgres 的区别

| | SQLite | Postgres（Supabase） |
|---|---|---|
| 形态 | 一个本地文件（如 `app.db`） | 客户端-服务器数据库 |
| 运行位置 | 嵌在本地程序里 | 云端服务器 |
| 适合 | 本地原型、单机、小工具 | 多人访问、线上服务 |
| 并发 | 有限 | 强 |
| 权限 | 文件权限 | 角色、grant、RLS |
| 本项目 | 没有用于线上 | 线上数据库 |

**为什么线上不用 SQLite？**

- 浏览器不能安全地直接打开/写入一个 SQLite 文件。
- 如果要用 SQLite，必须自己写一个后端（例如 FastAPI）来读写它。
- Netlify 是静态托管，不能运行 Python/Node 常驻进程。
- Supabase 直接提供 Postgres + REST + RLS，省掉自建后端。

**对比**：Puppy Talkie 本地版用 FastAPI + SQLite；这个收集工具线上用 Supabase Postgres。两者解决的是不同部署场景。

### 3.8 静态托管 vs 服务器托管

| | 静态托管（Netlify） | 服务器托管 |
|---|---|---|
| 运行什么 | HTML/CSS/JS 文件 | 后端进程（Python/Node 等） |
| 能否连数据库 | 只能通过 API | 可以直接连数据库 |
| 运维 | 很简单 | 需要服务器、进程、日志 |
| 本项目 | ✅ 前端 | ❌ 不需要 |

Netlify 只负责把 `frontend` 里的文件发到浏览器；所有数据操作由浏览器直接请求 Supabase。

### 3.9 轮询 vs WebSocket / Realtime

本项目大屏每 **3 秒**发一次 `GET` 请求：

```js
setInterval(poll, 3000);
```

- **轮询**：客户端定时问服务器“有新的吗？”
- **WebSocket / Realtime**：服务器主动推给客户端。

| | 轮询 | WebSocket |
|---|---|---|
| 实现 | 简单 | 复杂 |
| 延迟 | 最多 3 秒 | 近实时 |
| 请求量 | 多一些 | 连接保持 |
| 适合 | 课堂小工具 | 聊天/协作 |

**为什么选轮询？**

- 10–12 人、一个班，3 秒延迟完全可以接受。
- 代码简单，断线重连逻辑少。
- 不需要配置 Supabase Realtime / Replication。

### 3.10 Hash 路由

地址里的 `#` 后面部分叫 hash：

```
/ideas/#submit
/ideas/#display
/ideas/#admin
```

特点：

- hash **不会发给服务器**；服务器永远只返回 `index.html`。
- 前端监听 `hashchange`，切换显示的页面。
- 不需要 Netlify 的 SPA redirect。
- 直接访问 `/ideas/display`（没有 `#`）会 404；正确写法是 `/ideas/#display`。

### 3.11 CDN

CDN = 内容分发网络。本项目从 jsDelivr 加载 supabase-js：

```html
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"></script>
```

**优点**：浏览器可能已缓存、速度快、不用自己托管。
**风险**：

- CDN 被墙/不稳定 → 页面报 `supabase is not defined`。
- 包路径会变：旧的 `dist/main.umd.min.js` 已经 404。
- 供应链风险。

**课堂更稳的做法**：把 `supabase.js` 下载到 `frontend/vendor/`，改成本地引用；或者至少固定版本号。

### 3.12 构建与环境变量

本项目**没有构建步骤**：

- 没有 `npm run build`。
- 没有 Vite/React。
- 配置直接写在 `frontend/shared/supabase-config.js` 和 `frontend/ideas/config.js`。
- `.env.sample` 只是模板，**不会自动被读取**。
- Netlify 的环境变量也不会注入到静态 HTML/JS 里（没有构建过程）。

**对比**：React/Vite 项目里，`VITE_*` 变量会在构建时注入；这个项目没有这一步。

### 3.13 CORS

CORS = 浏览器的跨域安全机制。前端在 `public-note.netlify.app`，API 在 `*.supabase.co`，属于不同域。

Supabase REST API 默认允许浏览器跨域访问（返回 `Access-Control-Allow-Origin: *`），所以本项目不需要配置 CORS 白名单。

如果看到 CORS 错误，优先检查：

- 网络/代理/插件是否拦截。
- URL/key 是否错误。
- 是否在调用 Edge Function（本项目没有）。

### 3.14 缓存与部署

- Netlify 每次拖拽/部署会生成一个新的 deploy。
- 浏览器可能缓存旧 HTML/JS；用无痕窗口或强刷（`Cmd/Ctrl + Shift + R`）。
- `git push` 只更新 GitHub，不一定更新 Netlify（取决于是否接 Git 集成）。
- 线上是否最新，以 Netlify **Deploys** 的时间和状态为准。

### 3.15 Git 和 GitHub

- **Git**：本地版本管理，记录每次改动。
- **GitHub**：远程仓库，备份/协作。
- 常用命令：`git status`、`git add`、`git commit`、`git push`、`git log`。
- `.gitignore` 用来排除不该提交的文件：
  - `.DS_Store`
  - `node_modules/`
  - `.env*`（但 `!.env.sample` 例外）

### 3.16 多表单数据模型：`form_id` + JSONB

```
form_submissions
├─ id
├─ form_id       ← 'ideas-1213' / 'other-form'
├─ student_name
├─ answers       ← { idea, audience, source, ... }
└─ created_at
```

查询某个表单：

```js
db.from('form_submissions')
  .select('*')
  .eq('form_id', 'ideas-1213')
```

**优点**：加表单不改表；问题可以自由增减。
**缺点**：答案不是固定列，统计/约束更依赖应用层。

### 3.17 管理密码与删除权限

当前管理页密码 `1234` 写在 `frontend/ideas/config.js`：

```js
adminPassword: '1234'
```

它只做前端判断：

- 查看源码就能看到。
- 绕过页面也能直接用 key 调 API。
- 不是身份认证，更不是 RLS。

当前 `form_submissions` 允许 anon `delete`，所以管理页“清空”可用；但也意味着任何拿到 publishable key 的人都能清空数据。

**收紧方案**：

```sql
drop policy if exists "anyone can delete form submissions"
  on public.form_submissions;
```

之后管理页“清空”会失败；课后到 SQL Editor 执行：

```sql
delete from public.form_submissions where form_id = 'ideas-1213';
```

### 3.18 可选字段与导出

第 4 题“你是在什么场景下发现这个需求的？”是选填：

```js
required: false
```

处理方式：

- 前端校验只检查 required 字段。
- 大屏卡片遇到空值就跳过。
- 导出 Markdown 时写“未填写”。

**教学点**：可选字段要贯穿“校验 → 展示 → 导出”三层，不能只在前端标一个“选填”。

### 3.19 HTTPS、域名、二维码

- Netlify 自动提供 HTTPS；`navigator.clipboard` 等 API 需要安全上下文（HTTPS 或 localhost）。
- 默认域名 `*.netlify.app` 可以先用；自定义域名可选。
- 学生扫码进入 `/ideas/`；二维码只是把 URL 编码成图片。
- 课堂前用手机 4G/5G 测一次，不要只测 Wi-Fi。

---

## 4. 前端配置怎么配

### 4.1 新表单文件结构

```
frontend/
├── index.html                 ← 根路径跳转到 /ideas/
├── shared/
│   ├── app.js                 ← 通用逻辑
│   ├── styles.css             ← 通用样式
│   └── supabase-config.js     ← Supabase URL + publishable key
├── ideas/
│   ├── index.html             ← 新表单壳
│   └── config.js              ← 新表单问题配置
└── prd-1212/
    └── index.html             ← 原表单（自包含）
```

### 4.2 Supabase 配置：`shared/supabase-config.js`

```js
// 这个 key 可以公开；不要放 secret key
window.SUPABASE_CONFIG = {
  url: 'https://gcfivxuvhlrrrnenmsms.supabase.co',
  anonKey: 'sb_publishable_...'
};
```

- `url`：Project URL，不带末尾斜杠。
- `anonKey`：publishable key（旧项目也可能是 `eyJ...` 的 anon key）。
- 不要在浏览器代码里写 `service_role` / `sb_secret_`。

### 4.3 表单配置：`ideas/config.js`

当前配置的关键部分：

```js
window.FORM_CONFIG = {
  id: 'ideas-1213',
  title: '你想做一个什么 Web App / 小程序？',
  subtitle: '北京 AI 营 · Day 2 · 想法收集',
  intro: '不用想得很完整。先写下你最想做的一个小产品，以及你是怎么发现这个需求的。',
  adminPassword: '1234',
  pollMs: 3000,
  studentNameField: 'student_name',

  fields: [
    {
      key: 'student_name',
      label: '你的姓名',
      type: 'text',
      required: true,
      maxLength: 30,
      placeholder: '请输入你的姓名'
    },
    {
      key: 'idea',
      label: '想做一个什么 Web App / 小程序？先给它起个名字，再用一句话说明它是做什么的。',
      type: 'textarea',
      required: true,
      maxLength: 120,
      rows: 3,
      placeholder: '例如：猫猫狗狗 —— 一个记录宠物喂药时间的小应用',
      card: true,
      cardTitle: true,
      exportLabel: '想法'
    },
    {
      key: 'audience',
      label: '这个 App 主要给谁用？',
      type: 'text',
      required: true,
      maxLength: 60,
      placeholder: '写具体一点，例如：我自己、养猫的同学、经常出差的家长',
      card: true,
      cardLabel: '👥 用户',
      exportLabel: '给谁用'
    },
    {
      key: 'source',
      label: '你是在什么场景下发现这个需求的？',
      type: 'textarea',
      required: false,
      maxLength: 200,
      rows: 3,
      placeholder: '例如：我自己养猫，每次喂药都记不住时间，经常漏掉',
      card: true,
      cardLabel: '📍 场景',
      exportLabel: '需求场景'
    }
  ],

  export: { title: 'Web App / 小程序想法收集' }
};
```

逐项解释：

| 配置 | 作用 |
|---|---|
| `id` | 存进 `form_id`，用于区分表单 |
| `title` / `subtitle` / `intro` | 页面文案 |
| `adminPassword` | 管理页密码（前端遮挡，不是安全边界） |
| `pollMs` | 大屏轮询间隔，默认 3000ms |
| `studentNameField` | 哪个字段存到 `student_name` 列 |
| `fields` | 问题数组 |
| `field.key` | 答案的键名，不能重复 |
| `field.label` | 页面上的问题 |
| `field.type` | `text` / `textarea` / `select` |
| `field.required` | 是否必填 |
| `field.maxLength` | 最大字数 |
| `field.placeholder` | 输入提示 |
| `field.card` | 是否显示在大屏卡片 |
| `field.cardTitle` | 作为卡片主标题（大字号） |
| `field.cardLabel` | 卡片上的小标签 |
| `field.exportLabel` | 导出 Markdown 的字段名 |

### 4.4 页面壳：`ideas/index.html`

加载顺序很重要：

```html
<link rel="stylesheet" href="../shared/styles.css">

<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"></script>
<script src="../shared/supabase-config.js"></script>
<script src="./config.js"></script>
<script src="../shared/app.js"></script>
```

顺序原因：

1. 先加载样式。
2. 再加载 supabase-js（提供 `window.supabase`）。
3. 再加载 Supabase 配置（提供 `window.SUPABASE_CONFIG`）。
4. 再加载表单配置（提供 `window.FORM_CONFIG`）。
5. 最后加载 `app.js`，此时它需要的全局对象都已经存在。

如果顺序错了，`app.js` 会报“缺少配置”并显示错误页。

### 4.5 通用逻辑：`shared/app.js` 做了什么

1. 检查 `FORM_CONFIG`、`SUPABASE_CONFIG`、`window.supabase` 是否存在。
2. 创建 Supabase client。
3. 根据 `config.fields` 动态渲染表单。
4. 校验必填/字数。
5. 提交到 `form_submissions`：
   ```js
   {
     form_id: config.id,
     student_name: ...,
     answers: { ... }
   }
   ```
6. 大屏每 `pollMs` 查询一次：
   ```js
   db.from('form_submissions')
     .select('*')
     .eq('form_id', config.id)
     .order('created_at', { ascending: true })
   ```
7. 渲染卡片、空状态、状态点、计数。
8. 管理页：密码、加载数据、导出 Markdown、清空当前表单。
9. 单张便签隐藏/显示：`hiddenCardIds` + `.card--hidden` + `.card-toggle`。
10. Hash 路由：`#submit` / `#display` / `#admin`。

### 4.6 原表单配置

原表单在 `frontend/prd-1212/index.html`，仍是自包含文件，配置写在文件顶部：

```js
const SUPABASE_URL  = 'https://...supabase.co';
const SUPABASE_ANON = 'sb_publishable_...';
const ADMIN_PWD     = '1234';
const POLL_MS       = 3000;
```

它继续使用旧表 `user_stories`。修改 Supabase 项目时，这里的配置也要同步更新。

### 4.7 `.env.sample` 的定位

- 它只是给人看的配置模板。
- 纯静态项目不会自动读取 `.env`。
- 真正的配置在：
  - `frontend/shared/supabase-config.js`（新表单）
  - `frontend/prd-1212/index.html`（旧表单）
- `.gitignore` 里 `.env*` 会忽略真实 env 文件，但通过 `!.env.sample` 保留模板。

### 4.8 修改问题 / 新增表单

**改问题**：编辑 `frontend/ideas/config.js` 的 `fields`，重新部署。

**加表单**：

```bash
cd frontend
cp -R ideas my-new-form
```

修改 `my-new-form/config.js`：

1. `id` 改成唯一值，如 `my-new-form-1214`。
2. 改标题/问题。
3. 如需不同密码，改 `adminPassword`。

新地址：

```
/my-new-form/
/my-new-form/#display
/my-new-form/#admin
```

不需要新建数据库表；所有表单共用 `form_submissions`，通过 `form_id` 区分。

### 4.9 Netlify 配置

| 配置 | 值 |
|---|---|
| Publish directory | `frontend` |
| Build command | 留空 |
| Environment variables | 不需要 |
| Redirects | 不需要（hash 路由） |

更新流程：

1. 本地改代码。
2. 拖 `frontend` 到 Netlify 现有站点的 **Deploys** 页面。
3. 等 **Published**。
4. 无痕窗口验收。

不要用 Netlify Drop 新建站点，否则域名会变。

### 4.10 前端验收清单

- [ ] `/` 自动跳到 `/ideas/`
- [ ] `/ideas/` 表单字段、必填、placeholder 正确
- [ ] 空表单提交会标红
- [ ] 提交成功有绿色 Toast
- [ ] `/#display` 直接打开能显示“实时更新中”
- [ ] 新提交 3 秒内出现
- [ ] 单张便签隐藏/显示正常
- [ ] 管理页密码 `1234` 能进入
- [ ] 导出 Markdown 字段完整
- [ ] 清空只删当前表单
- [ ] `/prd-1212/` 旧表单仍能打开
- [ ] 手机 4G/5G 能打开

---

## 5. 遇到的问题与解决

### 5.1 问题速查表

| # | 问题 | 现象 | 原因 | 解决 |
|---|---|---|---|---|
| 1 | 根路径显示管理密码页 | 打开 `/` 看到“管理页访问” | URL 带着 `#admin`；手机地址栏隐藏 hash | 去掉 `#admin` 或用 `#submit`；后来根路径改为跳 `/ideas/` |
| 2 | supabase-js 加载失败 | 页面空白/`supabase is not defined` | CDN 旧路径 `dist/main.umd.min.js` 404 | 改为 `dist/umd/supabase.js`；可本地 vendor |
| 3 | `#display` 一直“连接中” | 直接打开大屏不轮询 | `route()` 在 `pollingStarted` 初始化前调用，TDZ 报错 | 把 `route()` 移到脚本末尾 |
| 4 | 新表 404 | `Could not find the table 'public.form_submissions'` | 没执行新表 SQL | 执行 `backend/schema-forms.sql`；必要时 `notify pgrst, 'reload schema'` |
| 5 | RLS 报错 | `violates row-level security policy` | 缺策略/策略角色不对 | 检查 `pg_policies`，重建策略 |
| 6 | 权限报错 | `permission denied for table ...` | 缺 grant | `grant select, insert, delete ... to anon` |
| 7 | Git push 后线上没变 | 线上还是旧页面 | Netlify 没接 Git，需手动部署 | 拖 `frontend` 到现有站点 Deploys |
| 8 | 拖拽后 404 | 首页打不开 | 拖了项目根目录，站点根多了一层 | 拖 `frontend` 文件夹本身 |
| 9 | `.env.sample` 没进 Git | `git status` 看不到 | `.gitignore` 的 `.env*` 忽略了它 | 加 `!.env.sample` |
| 10 | 导出预览不出现 | 点导出无反馈 | 剪贴板 Promise 卡住，预览在 await 之后 | 先显示预览，再尝试复制 |
| 11 | 可选第 4 题 | 空着提交报错/卡片空行 | 没区分 required | `required:false`；展示/导出跳过空值 |
| 12 | 旧表单地址变化 | 旧二维码打开入口页 | 原表单从 `/` 移到 `/prd-1212/` | 旧二维码按需重新生成；根路径跳新表单 |
| 13 | 网络/CORS/暂停 | 请求超时、红色状态点 | 网络、Supabase 暂停、代理 | 4G/5G/热点测试；Dashboard 恢复项目 |
| 14 | 浏览器缓存 | 改了但看不到新版本 | 缓存旧 HTML/JS | 无痕窗口/强刷；确认 Deploy 时间 |
| 15 | 管理页清空风险 | 任何人可删数据 | anon delete 策略 + 前端密码 | 课堂可接受；长期部署删 delete 策略，用 SQL Editor 清理 |

### 5.2 重点问题 1：根路径为什么进了管理页

**现象**：打开 `https://public-note.netlify.app/`，看到“🔐 管理页访问”。

**原因**：

- 应用用 hash 路由；如果地址是 `/#admin`，就会显示管理页。
- 手机浏览器有时只显示域名，把 `#admin` 藏起来。
- 根路径本身默认是 `#submit`，不是管理页。

**解决**：

- 检查完整 URL，去掉 `#admin`。
- 直接打开 `/#submit`。
- 多表单改造后，根路径 `/` 直接跳 `/ideas/`；管理页固定为 `/ideas/#admin`。

**教学点**：URL 也是状态；hash 改变不会请求服务器，但会改变前端显示。

### 5.3 重点问题 2：supabase-js 404

**现象**：

- 页面空白；
- Console 报 `supabase is not defined`；
- Network 里 `main.umd.min.js` 返回 404。

**原因**：

旧地址：

```
https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/main.umd.min.js
```

新版包已经不再提供这个文件；当前 UMD 文件是：

```
https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js
```

**解决**：

- 改 script 地址；
- 或者把 SDK 下载到 `frontend/vendor/supabase.js`，本地引用；
- 固定版本号，避免 CDN 未来变化。

**教学点**：

- CDN 路径不是永久 API。
- 第三方依赖失败会让整个页面挂掉；关键课堂工具最好本地化。
- 看 Network 面板比猜更快。

### 5.4 重点问题 3：直接打开 `#display` 卡在“连接中”

**现象**：

- 从首页切到 `#display` 正常；
- 直接打开 `/ideas/#display` 或刷新，状态一直“连接中…”，没有卡片。

**原因**：

旧代码在脚本中间就调用了 `route()`：

```js
route(); // 这里执行时，下面的 let 还没初始化
...
let pollingStarted = false;
```

`route()` 会调用 `startPolling()`，而 `startPolling()` 读取 `pollingStarted`。由于 `let` 存在暂时性死区（TDZ），直接打开 `#display` 会抛：

```
ReferenceError: Cannot access 'pollingStarted' before initialization
```

轮询没有启动，所以状态停在初始的“连接中…”。

**解决**：

把 `route()` 的启动调用移到脚本末尾，等所有 `let` 变量和函数都初始化完：

```js
window.addEventListener('hashchange', route);
route(); // 最后一行
```

**教学点**：

- JavaScript 的 `let`/`const` 有 TDZ；函数声明会提升，但变量不会。
- “先定义、后使用”不只是风格，顺序错了会直接坏。
- 浏览器 Console 的报错信息非常具体，先读它。

### 5.5 重点问题 4：新表 404 / RLS / grant

**现象**：

```
Could not find the table 'public.form_submissions' in the schema cache
```

或：

```
new row violates row-level security policy for table "form_submissions"
```

或：

```
permission denied for table form_submissions
```

**原因**：

- 表没建；
- 表建在别的项目；
- RLS 开了但没策略；
- 策略角色不是 `anon`；
- 没有表级 grant；
- PostgREST schema cache 还没刷新。

**解决**：

1. 执行 `backend/schema-forms.sql`。
2. 查策略：

```sql
select policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename = 'form_submissions';
```

3. 缺 grant 时：

```sql
grant usage on schema public to anon;
grant select, insert, delete on public.form_submissions to anon;
```

4. schema cache：

```sql
notify pgrst, 'reload schema';
```

**教学点**：

- RLS 和 grant 是两层：表级权限 + 行级策略。
- SQL Editor 是 postgres，绕过 RLS；测试用户权限要用真实前端/anon key。
- 错误信息里的关键词（`relation`、`RLS`、`permission`）能快速定位方向。

### 5.6 重点问题 5：Git push 了，线上没更新

**现象**：

- GitHub 上代码是新的；
- 打开 Netlify 还是旧页面。

**原因**：

- 当前 Netlify 站点是手动拖拽部署，没有接 Git 自动部署。
- 或者拖拽到了另一个站点/旧 deploy。

**解决**：

1. Netlify → 现有站点 → **Deploys**。
2. 拖 `frontend` 文件夹。
3. 等 **Published**。
4. 无痕窗口/强刷。
5. 检查 `Deploys` 页面最新 deploy 的时间。

**教学点**：

- “代码在 GitHub”不等于“线上已部署”。
- 静态站点的发布物是文件，不是 Git 提交本身。
- 部署也是一个需要验证的步骤。

### 5.7 重点问题 6：拖拽层级错误

**现象**：部署后首页 404，或者打开是目录。

**原因**：

- 拖了 `public-note-webapp` 项目根目录，站点根目录多了一层 `frontend/`。
- 或者只拖了 `index.html`，缺少 `shared/`、`ideas/`、`prd-1212/`。

**解决**：

- 拖整个 `frontend` 文件夹，确保站点根目录直接有 `index.html`、`ideas/`、`shared/`。

**教学点**：

- “发布目录”是部署的核心配置。
- 拖拽工具默认把文件夹内容放到站点根。

### 5.8 重点问题 7：导出预览不出现

**现象**：点“导出 Markdown”，没有预览，也没有提示。

**原因**：

旧代码先 `await navigator.clipboard.writeText(md)`，再显示预览。在某些浏览器/无头环境，剪贴板 Promise 可能一直不 resolve 或没有权限，导致后面的预览代码不执行。

**解决**：

先显示预览，再尝试复制：

```js
document.getElementById('preview-text').textContent = md;
document.getElementById('preview-box').style.display = 'block';

try {
  await navigator.clipboard.writeText(md);
  showToast('✅ 已复制到剪贴板', 'success');
} catch {
  showToast('复制失败，请手动选取', 'error');
}
```

**教学点**：

- 浏览器 API 不是永远成功；要有降级路径。
- 先给用户看到结果，再处理“锦上添花”的复制。
- 剪贴板 API 需要 HTTPS/localhost 安全上下文。

### 5.9 可选字段：第 4 题

需求：第 4 题“你是在什么场景下发现这个需求的？”选填。

实现：

```js
{
  key: 'source',
  required: false,
  ...
}
```

三处都要处理：

1. 校验：只强制 required。
2. 大屏：空值跳过，不显示空行。
3. 导出：写“未填写”。

**教学点**：一个“选填”不是一个属性就完了，要贯穿整个数据流。

### 5.10 其他小问题

- **`.env.sample` 被忽略**：`.gitignore` 的 `.env*` 会忽略它，加 `!.env.sample` 例外。
- **管理密码不是安全**：前端字符串，查看源码可见；真正的权限在 RLS。
- **删除策略风险**：anon 可删除；公开部署可删掉 delete 策略，课后用 SQL Editor 清理。
- **Supabase 免费版暂停**：长期无活动会暂停；上课前提前打开/Dashboard 恢复。
- **浏览器缓存**：强刷/无痕；以 Netlify Deploy 时间为准。
- **旧二维码**：原表单从 `/` 移到 `/prd-1212/`；旧二维码按需重新生成。
- **Supabase 新 key**：publishable/secret 逐步替代 anon/service_role；publishable 可以公开，secret 绝不能进前端。

---

## 6. 课堂讲解建议

### 6.1 一张图讲完架构

先在白板画：

```
手机浏览器 → Netlify（HTML/JS） → Supabase REST → Postgres
```

然后问学生：

1. 如果没有数据库，刷新后数据还在吗？
2. 如果没有 Netlify，别人能打开你的页面吗？
3. 如果没有 API，浏览器能直接读数据库吗？
4. 如果把 secret key 放前端，会发生什么？

### 6.2 10 分钟演示脚本

1. 打开 `/ideas/`，填一条测试数据，提交。
2. 打开 DevTools → Network，指出 `POST /rest/v1/form_submissions`，状态 `201`。
3. 打开 Supabase Table Editor，展示同一条数据。
4. 打开 `/ideas/#display`，展示 3 秒内出现卡片。
5. 点第一张便签右上角的 🙈，再点 👁️ 恢复。
6. 打开 `/ideas/#admin`，输入密码，导出 Markdown。
7. 打开 SQL Editor，展示 RLS 策略，解释 `to anon`。

### 6.3 可以让学生动手的练习

1. 在 `ideas/config.js` 加一个问题，重新拖拽部署。
2. 改标题、placeholder、必填状态。
3. 复制 `ideas/` 成 `my-form/`，改 `id`，做一个新表单。
4. 把管理密码改成别的 4 位数字。
5. 删掉 delete 策略，观察“清空”按钮失败。
6. 把 Supabase URL 改错，观察 Console 报错。
7. 用 curl 直接插入一条数据，理解“前端只是 API 的一个客户端”。

### 6.4 常见误区

| 误区 | 纠正 |
|---|---|
| “前端隐藏按钮就是权限控制” | 不是；API 仍然可以被直接调用 |
| “anon key 是秘密” | 不是；它会公开，安全靠 RLS |
| “把 secret key 放前端也没事” | 绝对不行；它会绕过 RLS |
| “Git push 完就上线了” | 还要部署；当前是手动拖拽 |
| “刷新后数据还在是因为浏览器缓存” | 不是；在数据库里 |
| “SQLite 可以直接放网页里” | 浏览器不能安全直接写 SQLite；需要后端 |
| “WebSocket 一定比轮询好” | 看场景；课堂小工具轮询更简单 |
| “管理密码能保护数据” | 不能；只是前端遮挡 |

---

## 7. 速查表

### 7.1 地址

```
新表单：      https://public-note.netlify.app/ideas/
新表单大屏：  https://public-note.netlify.app/ideas/#display
新表单管理：  https://public-note.netlify.app/ideas/#admin
原表单：      https://public-note.netlify.app/prd-1212/
原表单大屏：  https://public-note.netlify.app/prd-1212/#display
原表单管理：  https://public-note.netlify.app/prd-1212/#admin
```

### 7.2 本地开发

```bash
cd beijing_camp_1212/public-note-webapp/frontend
python3 -m http.server 8000
# 或
npx serve -l 8000 .
```

打开：

```
http://localhost:8000/ideas/
http://localhost:8000/ideas/#display
http://localhost:8000/ideas/#admin
```

### 7.3 Supabase REST 测试

```bash
SUPABASE_URL="https://gcfivxuvhlrrrnenmsms.supabase.co"
SUPABASE_ANON="sb_publishable_..."

# 查询
curl -s "$SUPABASE_URL/rest/v1/form_submissions?select=*" \
  -H "apikey: $SUPABASE_ANON"

# 插入
curl -s -X POST "$SUPABASE_URL/rest/v1/form_submissions" \
  -H "apikey: $SUPABASE_ANON" \
  -H "Content-Type: application/json" \
  -H "Prefer: return=representation" \
  -d '{"form_id":"ideas-1213","student_name":"测试","answers":{"idea":"测试想法","audience":"我自己","source":""}}'
```

### 7.4 常用 SQL

```sql
-- 看新表数据
select * from public.form_submissions order by created_at;

-- 看策略
select policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename = 'form_submissions';

-- 清空某个表单
delete from public.form_submissions where form_id = 'ideas-1213';

-- 刷新 PostgREST schema cache
notify pgrst, 'reload schema';

-- 收紧删除权限
drop policy if exists "anyone can delete form submissions"
  on public.form_submissions;
```

### 7.5 关键文件

```
frontend/ideas/config.js              ← 改问题/标题/密码
frontend/shared/supabase-config.js    ← 改 Supabase 项目
frontend/shared/app.js                ← 通用逻辑
frontend/shared/styles.css            ← 样式
frontend/ideas/index.html             ← 新表单页面壳
frontend/index.html                   ← 根路径跳转
frontend/prd-1212/index.html          ← 旧表单
backend/schema-forms.sql              ← 新表 SQL
tutorial3.md                          ← 多表单部署指南
```

### 7.6 部署

```
Netlify → public-note → Deploys → 拖入 frontend 文件夹 → 等 Published
```

### 7.7 最后一句话

这个项目的核心不是“写了很多代码”，而是：

> **用静态前端 + Supabase 的自动 API + RLS，把“提交 → 存储 → 展示 → 管理”整条链路跑通；再用配置驱动支持多个收集表。**

理解了这条链路，换成 React、换成别的数据库、换成别的托管平台，思路都是一样的。
