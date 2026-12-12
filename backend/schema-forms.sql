-- 多收集表通用提交表
-- 执行方式：Supabase 控制台 → SQL Editor → 粘贴运行
-- 旧表 public.user_stories 不受影响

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

drop policy if exists "anyone can insert form submissions" on public.form_submissions;
create policy "anyone can insert form submissions"
  on public.form_submissions
  for insert
  to anon
  with check (true);

drop policy if exists "anyone can select form submissions" on public.form_submissions;
create policy "anyone can select form submissions"
  on public.form_submissions
  for select
  to anon
  using (true);

-- 管理页“清空”需要；如果公开部署不想要，删掉这条策略，
-- 课后改用 SQL Editor 执行 delete。
drop policy if exists "anyone can delete form submissions" on public.form_submissions;
create policy "anyone can delete form submissions"
  on public.form_submissions
  for delete
  to anon
  using (true);

grant usage on schema public to anon;
grant select, insert, delete on public.form_submissions to anon;
