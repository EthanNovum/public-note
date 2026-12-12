# 上线手册

把 `frontend/index.html` 部署成一个可以在手机上访问的网页，整个过程约 15 分钟，分两步：先建数据库，再发布网页。

---

## 第一步：在 Supabase 建数据库

### 1. 注册并创建项目

打开 [supabase.com](https://supabase.com)，用 GitHub 账号登录。

点击右上角 **New project**，填写：
- **Name**：随便取，比如 `ai-camp-prd`
- **Database Password**：设一个密码（记下来，以后不常用）
- **Region**：选 `Northeast Asia (Tokyo)`，离北京最近

点 **Create new project**，等大约 1 分钟，页面会刷新进入项目控制台。

### 2. 建表

在左侧菜单找到 **SQL Editor**，点击 **New query**，把下面这段 SQL 粘贴进去，点右下角 **Run**：

```sql
CREATE TABLE user_stories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_name TEXT NOT NULL,
  role        TEXT NOT NULL,
  want        TEXT NOT NULL,
  so_that     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE user_stories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "anyone can insert" ON user_stories FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "anyone can select" ON user_stories FOR SELECT TO anon USING (true);
CREATE POLICY "anyone can delete" ON user_stories FOR DELETE TO anon USING (true);
```

看到 **Success. No rows returned** 就说明建好了。

### 3. 拿到两个配置值

左侧菜单点 **Project Settings**（齿轮图标）→ **API**，找到：

- **Project URL**：形如 `https://xxxxxxxx.supabase.co`
- **Project API keys** 下的 **anon public**：一串以 `eyJ` 开头的长字符串

把这两个值复制出来，接下来要用。

---

## 第二步：修改 index.html

用任意文本编辑器打开 `frontend/index.html`，找到文件顶部的配置区（大约在第 220 行附近），把占位符替换成刚才复制的真实值：

```javascript
// 改之前
const SUPABASE_URL  = 'https://YOUR-PROJECT.supabase.co';
const SUPABASE_ANON = 'YOUR-ANON-KEY';

// 改之后（举例）
const SUPABASE_URL  = 'https://abcdefgh.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
```

保存文件。

---

## 第三步：上传到 Netlify

打开 [app.netlify.com](https://app.netlify.com)，用 GitHub 账号登录。

进入控制台后，页面下方有一个 **Drag and drop your site folder here** 区域。

把 `frontend/` 这整个文件夹拖进去。

等几秒，Netlify 会生成一个随机域名，形如：
```
https://wonderful-fox-123456.netlify.app
```

点 **Domain settings** → **Options** → **Edit site name**，改成你自己的名字，比如 `beijing-ai-camp`，之后访问地址就是：
```
https://beijing-ai-camp.netlify.app
```

---

## 三个页面地址

部署完成后，这一个文件对应三个页面（通过 URL 末尾的 `#` 切换）：

| 页面 | 地址 | 用途 |
|------|------|------|
| 学生提交 | `https://你的域名.netlify.app/#submit` | 学生手机打开，扫码进入 |
| 大屏展示 | `https://你的域名.netlify.app/#display` | 教师笔记本投屏到投影仪 |
| 管理页 | `https://你的域名.netlify.app/#admin` | 课后导出数据，不要公开 |

默认打开（不带 `#`）等同于 `#submit`，直接给学生扫码没问题。

---

## 管理页密码

默认密码是 `1212`（课堂年份后两位）。

如果想改，打开 `index.html`，找到这一行修改：
```javascript
const ADMIN_PWD = '1212';
```
改完后重新拖拽 `frontend/` 文件夹上传到 Netlify 覆盖即可。

---

## 课堂准备

**上课前一天**，做一次完整测试：

1. 手机打开提交页，提交一条测试数据
2. 电脑打开大屏页，确认 3 秒内出现新便签
3. 打开管理页，输入密码进入，点"导出 Markdown"，确认能复制
4. 管理页清空测试数据（输入 DELETE 确认）

**生成二维码**（给学生扫）：

用 [cli.im](https://cli.im) 把提交页地址生成二维码，放在 PPT 的 PRD 互动那一页。

---

## 如果网络出问题

- 先试手机热点：让学生连老师的热点，再访问提交页
- 如果热点也不行：改用纸质便签手写，课后再拍照补录
