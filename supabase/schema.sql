-- XavierLabs IDE: accounts and cloud save.
-- Run this once in Supabase: SQL Editor, New query, paste, Run.

create table if not exists public.projects (
  id          text        not null,
  user_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  name        text        not null default '',
  data        jsonb       not null default '{}'::jsonb,
  updated_at  timestamptz not null default now(),
  -- A deleted project keeps its row, marked deleted, so the delete reaches the person's other devices.
  deleted     boolean     not null default false,
  primary key (user_id, id)
);

-- Each person sees and changes only their own projects.
alter table public.projects enable row level security;

drop policy if exists "Read own projects" on public.projects;
drop policy if exists "Add own projects" on public.projects;
drop policy if exists "Change own projects" on public.projects;
drop policy if exists "Delete own projects" on public.projects;

create policy "Read own projects" on public.projects
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own projects" on public.projects
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own projects" on public.projects
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own projects" on public.projects
  for delete to authenticated using ((select auth.uid()) = user_id);
