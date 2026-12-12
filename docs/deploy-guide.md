# PRD Webapp 部署指南

**目标**：在 12 月 11 日前完成部署测试，确保 12 月 12 日上午课堂可用。

---

## 一、准备工作

### 1.1 注册 Supabase

1. 访问 [supabase.com](https://supabase.com)
2. 用 GitHub 账号登录（或邮箱注册）
3. 点击 **New Project**
4. 填写：
   - Project name: `beijing-ai-camp-prd`（或任意名称）
   - Database Password: 自己设一个强密码（记下来，后面可能要用）
   - Region: **Northeast Asia (Tokyo)** 或 **Southeast Asia (Singapore)**（离北京最近）
5. 等待 1-2 分钟，项目创建完成

### 1.2 执行建表 SQL

1. 在 Supabase 控制台左侧点击 **SQL Editor**
2. 点击 **New query**
3. 把 `backend/schema.sql` 的内容粘贴进去
4. 点击右下角 **Run** 按钮
5. 看到 ✅ Success 提示即可

### 1.3 获取 API 密钥

1. 左侧点击 **Settings** → **API**
2. 找到两个值（下一步会用到）：
   - **Project URL**：形如 `https://xxxxxx.supabase.co`
   - **anon public**：一串很长的 JWT（以 `eyJ` 开头）
3. 复制这两个值，暂时保存在记事本里

---

## 二、修改前端代码

把 Supabase 的真实值替换到三个 HTML 文件里。

### 2.1 修改 `frontend/index.html`

找到第 180-181 行：

```javascript
const SUPABASE_URL = 'https://YOUR-PROJECT.supabase.co';
const SUPABASE_ANON_KEY = 'YOUR-ANON-KEY';
```

替换为：

```javascript
const SUPABASE_URL = 'https://你的项目ID.supabase.co';
const SUPABASE_ANON_KEY = '你的anon-public-key';
```

### 2.2 修改 `frontend/display.html`

找到第 223-224 行，同样替换。

### 2.3 修改 `frontend/admin.html`

找到第 168-169 行，同样替换。

---

## 三、部署到 Netlify

### 3.1 注册 Netlify

1. 访问 [netlify.com](https://netlify.com)
2. 用 GitHub 账号登录
3. 进入控制台（Dashboard）

### 3.2 拖拽部署

1. 把 `prd-webapp/frontend/` 整个文件夹拖到 Netlify 控制台的 **Drag & Drop** 区域
2. Netlify 会自动上传并生成一个临时域名，形如：
   ```
   https://random-name-123456.netlify.app
   ```
3. 点击 **Domain settings**，可以改名字（改成 `beijing-ai-camp-prd` 之类的更好记）

### 3.3 获取三个 URL

部署完成后，你会得到：

- 学生提交页：`https://你的域名.netlify.app/`
- 大屏展示页：`https://你的域名.netlify.app/display.html`
- 管理页：`https://你的域名.netlify.app/admin.html`

把这三个链接保存好，课堂用。

---

## 四、测试（必做！）

### 4.1 功能测试（单人）

1. 打开学生提交页，填一条测试数据，提交
2. 打开大屏展示页，看新卡片是否飞入（3 秒内）
3. 打开管理页，输入密码 `1212`，点击"导出 Markdown"，确认能导出
4. 管理页点"清空所有数据"，输入 `DELETE` 确认，刷新大屏页确认卡片消失

### 4.2 压力测试（多人）

找 2-3 个人，同时在手机上打开提交页，各自提交一条，看大屏页是否全部出现。

### 4.3 网络测试

**关键**：用手机 4G/5G 网络测试（不要只在 Wi-Fi 环境测），因为课堂可能是学校网络。

---

## 五、课堂准备清单

### 5.1 设备

- **教师笔记本**：打开大屏展示页，投屏到教室投影仪
- **教师手机**：备用（万一笔记本有问题，手机也能显示大屏）
- **学生手机**：每人自己的手机，打开提交页

### 5.2 二维码

用草料二维码（[cli.im](https://cli.im)）生成三个二维码：

1. 学生提交页二维码（贴在 PPT 第 13 页）
2. 大屏展示页二维码（备用，万一教师笔记本挂了）
3. 管理页二维码（只给老师，不要公开）

### 5.3 备用方案

如果现场网络崩溃：

- **Plan B**：用手机热点，学生连到老师的热点，再访问 webapp
- **Plan C**：改用纸质便签（前面买的 3M 便签纸），手写后贴白板

---

## 六、课后导出

1. 课程结束后，打开管理页
2. 点击"导出 Markdown"
3. 复制内容，保存为 `outputs/prd-collection-1212.md`
4. 如果第二天（12月13日）还要用，不要清空数据；如果不用了，清空

---

## 七、成本

- **Supabase**：免费版（包含 500MB 数据库 + 2GB 文件存储 + 50,000 API 请求/月）
- **Netlify**：免费版（100GB 流量/月）
- **总成本**：0 元

如果课后不再使用，可以在 Supabase 和 Netlify 控制台删除项目。

---

## 八、常见问题

**Q1：提交后没有反应？**
- 检查浏览器控制台（F12），看有没有 CORS 错误
- 确认 Supabase URL 和 Key 替换正确
- 确认 Supabase 表已创建（回到 SQL Editor 执行 `SELECT * FROM user_stories;`）

**Q2：大屏页不更新？**
- 刷新页面（F5）
- 检查网络连接
- 看右下角状态点：绿色 = 在线，红色 = 断线

**Q3：管理页密码忘了？**
- 密码硬编码在 `admin.html` 第 170 行，默认是 `1212`
- 如果改过，搜索 `ADMIN_PASSWORD` 找到

**Q4：学生提交时显示"❌ 提交失败"？**
- 检查 Supabase RLS 策略是否正确（见 `schema.sql`）
- 确认 anon key 没有过期（Supabase 免费版 key 不会过期）

---

## 附：修改密码

如果不想用默认密码 `1212`，修改 `frontend/admin.html` 第 170 行：

```javascript
const ADMIN_PASSWORD = '你的新密码'; // 改这里
```

保存后重新上传到 Netlify（拖拽 `frontend/` 文件夹覆盖旧版本）。

---

**部署完成后，记得把三个 URL 分享给助教和备课组！**
