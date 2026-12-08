-- Daily Digs accounts: one row per player holding their save (coins, skins, streaks).
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique,
  save jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint save_size check (pg_column_size(save) < 200000) -- a save is a few KB; stop junk
);
alter table public.profiles enable row level security;

-- players read and write only their own row, and only the save (usernames are set at sign up)
create policy "read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "update own save" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (save, updated_at) on public.profiles to authenticated;

-- every new login (username, email or Google) gets a profile row
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (new.id, new.raw_user_meta_data ->> 'username');
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
