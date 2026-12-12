# Prompt 记录 — PRD Webapp 开发过程

这是开发过程中与 AI 对话的真实记录，留作教学素材。

---

## 2026-12-02 · 需求初步对齐

**我问 AI 的**：
> 我要做一个课堂互动工具，学生用手机提交 User Story 格式的需求卡，实时显示在大屏上，像便签纸贴白板。需要后端存储，10-12人同时提交，课后能导出 Markdown。
> 
> 我想用 Supabase + Netlify，前端用原生 HTML/CSS/JS（不用框架）。
> 
> 先帮我想清楚有哪些页面、哪些核心功能，不要写代码。

**AI 回答的关键点**：
- 建议三个页面：学生提交 `/`、大屏展示 `/display`、管理 `/admin`
- 实时更新建议用 Supabase Realtime（WebSocket），而不是轮询
- 管理页用前端密码保护（4位数），不需要真正的 auth
- 数据模型很简单：student_name + role + want + so_that + created_at

**我的决策**：
- 追加而不是覆盖（同一个学生可以提交多条）
- 大屏页新卡片飞入动画（右下角）
- 导出 Markdown 按时间排序

---

## 2026-12-02 · 技术选型确认

**开放问题：同名覆盖还是追加？**

思考过程：
- 覆盖的好处：数据整洁，每人只有一张卡
- 追加的好处：学生看到第二张卡出现会有成就感；可以让思维迭代可见
- 决定：**追加**，但大屏显示时用不同颜色区分（同一个人的两条卡片颜色稍深）

**开放问题：Supabase Realtime 还是轮询？**

思考过程：
- Supabase Realtime 需要在 Supabase 控制台开启 Replication，第一次配置有学习成本
- 轮询（每3秒 fetch 一次）实现简单、可靠，10人场景下 API 请求量极低
- 课堂网络（学校/培训机构 Wi-Fi）可能不稳定，WebSocket 长连接更脆弱
- 决定：**先用轮询实现 MVP**，如果效果不够流畅再升级 Realtime

---

## TODO（待做的 Prompt）

- [ ] 让 AI 生成 Supabase 建表 SQL
- [ ] 让 AI 写便签卡片飞入动画的 CSS
- [ ] 让 AI 生成 Markdown 导出函数
- [ ] 让 AI 检查 Supabase 安全规则（RLS）
