# 多收集表部署与使用指南（tutorial3）

> 适用代码：`beijing_camp_1212/public-note-webapp/`
> 本文描述 **2026-12-13 之后的多表单结构**。旧的单表单教程 `tutorial2.md` 仍可用于理解 Supabase / Netlify 基础，但目录和 URL 以本文为准。

---

## 1. 当前结构

```
frontend/
├── index.html                 ← 根路径：自动跳到 /ideas/
├── shared/
│   ├── app.js                 ← 通用：渲染表单 / 提交 / 大屏 / 管理
│   ├── styles.css             ← 通用样式
│   └── supabase-config.js     ← Supabase URL + publishable key
├── prd-1212/
│   └── index.html             ← 原表单（12/12 PRD 收集）
└── ideas/
    ├── index.html             ← 新表单（12/13 Web App / 小程序想法）
    └── config.js              ← 新表单的问题配置
```

对应地址：

| 页面 | 地址 |
|---|---|
| 根路径（自动跳新表单） | `https://public-note.netlify.app/` |
| 新表单学生页 | `https://public-note.netlify.app/ideas/` |
| 新表单大屏 | `https://public-note.netlify.app/ideas/#display` |
| 新表单管理 | `https://public-note.netlify.app/ideas/#admin` |
| 原表单学生页 | `https://public-note.netlify.app/prd-1212/` |
| 原表单大屏 | `https://public-note.netlify.app/prd-1212/#display` |
| 原表单管理 | `https://public-note.netlify.app/prd-1212/#admin` |

当前两个表单的管理密码都是 `1234`。这个密码只是前端遮挡，不是安全边界。

---

## 2. 数据表

### 2.1 新表 `form_submissions`

多表单共用一张表：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | uuid | 主键 |
| `form_id` | text | 表单 ID，例如 `ideas-1213` |
| `student_name` | text | 学生姓名 |
| `answers` | jsonb | 该表单所有问题的答案 |
| `created_at` | timestamptz | 提交时间 |

旧表 `public.user_stories` 完全保留，原表单继续使用它；新表单只写 `form_submissions`。

### 2.2 首次执行 SQL

在 Supabase Dashboard → **SQL Editor** → New query，执行：

```
backend/schema-forms.sql
```

脚本会创建 `form_submissions`、索引、RLS 策略和 anon 权限。

验证：

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename = 'form_submissions';

select policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename = 'form_submissions'
order by policyname;
```

应看到 3 条策略：insert / select / delete。

> 如果公开部署后不想让 anon 删除数据，可以删掉 delete 策略；管理页的“清空”会失效，课后改用 SQL Editor 执行 `delete from public.form_submissions where form_id = '...';`。

---

## 3. Supabase 配置

新表单共用：

```
frontend/shared/supabase-config.js
```

```js
window.SUPABASE_CONFIG = {
  url: 'https://<project-ref>.supabase.co',
  anonKey: 'sb_publishable_...'
};
```

说明：

- 这里只放可以公开的 URL 和 anon / publishable key。
- 不要放 `service_role` / `sb_secret_`。
- 原表单 `frontend/prd-1212/index.html` 里还有一份独立配置，修改项目时要同步。

---

## 4. 新表单的问题配置

打开：

```
frontend/ideas/config.js
```

当前字段：

| key | 问题 | 类型 | 必填 |
|---|---|---|---|
| `student_name` | 你的姓名 | text | 是 |
| `idea` | 想做一个什么 Web App？先起名字，再用一句话说明 | textarea | 是 |
| `audience` | 这个 App 主要给谁用？ | text（自由填写） | 是 |
| `source` | 你是在什么场景下发现这个需求的？ | textarea | 否 |

第 4 题会自动显示“（选填）”，空着也能提交；大屏卡片会跳过空字段，导出时写“未填写”。

### 4.1 修改问题文案

```js
{
  key: 'audience',
  label: '这个 App 主要给谁用？',
  type: 'text',
  required: true,
  maxLength: 60,
  placeholder: '写具体一点，例如：我自己、养猫的同学',
  card: true,
  cardLabel: '👥 用户',
  exportLabel: '给谁用'
}
```

常用配置项：

| 配置 | 作用 |
|---|---|
| `key` | 存进 `answers` 的字段名，不能重复 |
| `label` | 页面上显示的问题 |
| `type` | `text` / `textarea` / `select` |
| `required` | 是否必填，默认 `false` |
| `maxLength` | 最大字数 |
| `placeholder` | 输入框提示 |
| `card` | 是否显示在大屏卡片上 |
| `cardTitle` | 作为大屏卡片的主标题（字号更大） |
| `cardLabel` | 卡片上的小标签，例如 `👥 用户` |
| `exportLabel` | 导出 Markdown 时的字段名 |

### 4.2 加一道新问题

在 `fields` 数组里加一项即可，不需要改数据库：

```js
{
  key: 'similar_app',
  label: '你见过类似的 App 吗？',
  type: 'textarea',
  required: false,
  maxLength: 120,
  placeholder: '没有也可以不填',
  card: true,
  cardLabel: '🔎',
  exportLabel: '类似产品'
}
```

重新部署 `frontend` 后生效。

---

## 5. 新增一个收集表

不需要新建数据库表。复制一个表单文件夹：

```bash
cd beijing_camp_1212/public-note-webapp/frontend
cp -R ideas my-new-form
```

然后修改 `my-new-form/config.js`：

1. 把 `id` 改成唯一值，例如 `my-new-form-1214`。
2. 改 `title`、`subtitle`、`intro`。
3. 改 `fields`。
4. 如需不同管理密码，改 `adminPassword`。

地址就是：

```
https://public-note.netlify.app/my-new-form/
https://public-note.netlify.app/my-new-form/#display
https://public-note.netlify.app/my-new-form/#admin
```

所有表单共用 `frontend/shared/app.js`、`styles.css` 和 `form_submissions` 表；数据通过 `form_id` 隔离。

---

## 6. 部署 / 更新

Netlify 的 Publish directory 仍是：

```
frontend
```

更新时：

1. Netlify → `public-note` 站点 → **Deploys**。
2. 把整个 `frontend` 文件夹拖到 Deploys 页面的拖拽区。
3. 等最新 deploy 变成 **Published**。
4. 用无痕窗口验证。

不要只拖 `ideas` 子文件夹，否则站点根目录会缺少 `index.html` 和 `shared/`。

### 6.1 部署后验收

- [ ] 打开 `/`，自动跳到 `/ideas/`
- [ ] `/ideas/` 显示「你想做一个什么 Web App / 小程序？」表单
- [ ] 直接打开 `/ideas/#display`，状态显示「实时更新中」
- [ ] `/ideas/#admin` 输入 `1234` 后能看到管理面板
- [ ] 提交一条测试数据，大屏 3 秒内出现
- [ ] 每张便签右上角有 🙈 按钮，点击后该便签变为「🙈 已隐藏」
- [ ] 隐藏一张不影响其他便签；点 👁️ 能恢复
- [ ] 导出 Markdown 正常
- [ ] 清空后大屏卡片消失
- [ ] 旧表单 `/prd-1212/` 仍能打开
- [ ] 手机 4G/5G 网络能打开 `/ideas/`

### 6.2 单张便签隐藏 / 显示

大屏页 `/ideas/#display` 的每张便签右上角有一个小按钮：

- **🙈 隐藏这张便签**：保持原来的卡片大小，内容替换为「🙈 已隐藏」，其他便签不受影响。
- **👁️ 显示这张便签**：在隐藏卡片的右上角再点一次，恢复原来的内容。

说明：

- 只影响大屏展示，不影响学生提交、管理页、Supabase 数据。
- 隐藏时卡片宽高保持不变，只把内容替换为「🙈 已隐藏」。
- 隐藏的便签仍然计入顶部「N 条」。
- 刷新页面后默认全部显示（隐藏状态不持久化）。
- 隐藏状态下点击卡片本身不会打开详情，避免意外露出内容。

---

## 7. 安全说明

- `supabase-config.js` 里的 publishable key 会公开，这是正常的；安全边界在 RLS。
- 管理密码写在前端，任何人查看源码都能看到，只能防止误入。
- `form_submissions` 当前允许 anon insert / select / delete，和旧表一致；公开站点如果担心被清空，按第 2.2 节删掉 delete 策略。
- 不要在任何前端文件里放 `service_role` / `sb_secret_`。
- 课后导出 Markdown，并按需清理学生数据。

---

## 8. 常见问题

### 8.1 `/ideas/` 打开是空白

打开 DevTools → Console / Network：

- `supabase is not defined`：SDK 没加载。确认 `ideas/index.html` 的 script 地址是 `dist/umd/supabase.js`，不是旧的 `dist/main.umd.min.js`。
- 缺少 `FORM_CONFIG`：`ideas/config.js` 没加载，检查路径。
- 缺少 `SUPABASE_CONFIG`：`shared/supabase-config.js` 没加载。
- 页面显示「页面加载失败」：按提示检查对应配置文件。

### 8.2 提交报 `relation "public.form_submissions" does not exist`

没有执行 `backend/schema-forms.sql`，或执行到了别的 Supabase 项目。

如果刚建完表仍然报 `Could not find the table 'public.form_submissions' in the schema cache`，在 SQL Editor 执行：

```sql
notify pgrst, 'reload schema';
```

或者等几秒再刷新页面。

### 8.3 提交报 RLS / permission denied

检查：

```sql
select policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename = 'form_submissions';
```

如果缺 grant：

```sql
grant usage on schema public to anon;
grant select, insert, delete on public.form_submissions to anon;
```

### 8.4 `/ideas/#display` 一直显示「连接中」

- 确认部署的是最新 `frontend`，`shared/app.js` 末尾有 `route();`，且在 `let pollingStarted` 之后。
- 如果 Console 报 `Cannot access 'pollingStarted' before initialization`，说明还是旧版 `app.js` / `index.html`。
- 检查 Network 里 `form_submissions` 请求是否超时；网络问题会先显示「连接中」，超时后变「连接失败」。

### 8.5 根路径没有跳到 `/ideas/`

确认 `frontend/index.html` 是重定向页，且 `frontend/ideas/index.html` 存在。直接访问 `/ideas/` 测试。

### 8.6 旧表单打不开

确认 `frontend/prd-1212/index.html` 存在；旧表单的地址是 `/prd-1212/`，不是 `/`。

---

## 9. 与 tutorial2 的关系

| 文档 | 用途 |
|---|---|
| `tutorial2.md` | 单表单版本的完整教程，保留用于理解 Supabase、RLS、Netlify 基础 |
| `tutorial3.md`（本文） | 当前多表单结构、`/ideas/` 新表单、`form_submissions` 表和新增表单流程 |
| `manual.md` | 早期 15 分钟速查版，部分路径已过时 |
| `backend/schema.sql` | 旧表 `user_stories` |
| `backend/schema-forms.sql` | 新表 `form_submissions` |
| `frontend/ideas/config.js` | 新表单问题配置 |
| `frontend/shared/app.js` | 通用表单/大屏/管理逻辑 |

---

完成以上步骤后，学生扫 `/ideas/` 的二维码提交，老师打开 `/ideas/#display` 投屏，课后在 `/ideas/#admin` 导出 Markdown。
