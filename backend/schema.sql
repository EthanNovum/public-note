-- PRD Webapp — Supabase Schema
-- 执行方式：Supabase 控制台 → SQL Editor → 粘贴运行

-- 建表
CREATE TABLE IF NOT EXISTS user_stories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_name TEXT NOT NULL,
  role        TEXT NOT NULL,
  want        TEXT NOT NULL,
  so_that     TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 开启 Row Level Security
ALTER TABLE user_stories ENABLE ROW LEVEL SECURITY;

-- 允许任何人插入（anon key 即可提交）
CREATE POLICY "anyone can insert"
  ON user_stories
  FOR INSERT
  TO anon
  WITH CHECK (true);

-- 允许任何人读取（大屏展示和管理页用 anon key 拉数据）
CREATE POLICY "anyone can select"
  ON user_stories
  FOR SELECT
  TO anon
  USING (true);

-- 允许任何人删除（admin 页清空数据用）
-- 注意：生产环境应改为 service_role，这里课堂场景用 anon 简化
CREATE POLICY "anyone can delete"
  ON user_stories
  FOR DELETE
  TO anon
  USING (true);
