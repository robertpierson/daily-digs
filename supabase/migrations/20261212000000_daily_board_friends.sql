-- Daily board and friends. Players never touch these tables directly: only the functions below, which check
-- who is asking (auth.uid()). The board shows usernames and depths only, never emails.

-- Email and Google accounts have no username yet; they pick one before joining the board.
create unique index if not exists profiles_username_lower on public.profiles (lower(username));

create table public.daily_scores (
  day int not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  total int not null check (total between 0 and 7000), -- 7 prompts, 1000 m each at most
  at timestamptz not null default now(),
  primary key (day, user_id)
);
create index daily_scores_board on public.daily_scores (day, total desc);

create table public.friends ( -- one way, like following: you see their daily depth, nothing else
  user_id uuid not null references public.profiles (id) on delete cascade,
  friend_id uuid not null references public.profiles (id) on delete cascade,
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
alter table public.daily_scores enable row level security;
alter table public.friends enable row level security;
revoke all on public.daily_scores, public.friends from anon, authenticated;

-- Daily Digs #1 is 2026-12-06 (logic.js). Players' own dates differ by time zone, so a day either side is accepted.
create function public.dd_day() returns int language sql stable set search_path = '' as $$
  select (current_date - date '2026-12-06') + 1
$$;

-- returns an error message, or null when it worked
create function public.set_username(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := lower(trim(name));
begin
  if (select auth.uid()) is null then return 'Sign in first.'; end if;
  if n !~ '^[a-z0-9_]{3,16}$' then return 'Usernames are 3 to 16 letters, numbers or _.'; end if;
  if n ~ '(fuck|shit|bitch|cunt|dick|pussy|nigg|fag|slut|whore|porn|nazi|hitler|rape|penis|vagina|boob|retard)' then return 'Pick a friendlier name.'; end if;
  if exists (select 1 from public.profiles where lower(username) = n and id <> (select auth.uid())) then return 'That username is taken.'; end if;
  update public.profiles set username = n where id = (select auth.uid());
  return null;
end $$;

-- one score per player per day: the first finished daily counts
create function public.submit_daily(d int, score int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or abs(d - public.dd_day()) > 1 or score not between 0 and 7000 then return; end if;
  insert into public.daily_scores (day, user_id, total) values (d, (select auth.uid()), score) on conflict do nothing;
end $$;

-- everything the Friends tab shows for one day
create function public.daily_board(d int) returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) id),
  mine as (select s.total from public.daily_scores s, me where s.day = d and s.user_id = me.id)
  select jsonb_build_object(
    'username', (select p.username from public.profiles p, me where p.id = me.id),
    'count', (select count(*) from public.daily_scores where day = d),
    'total', (select total from mine),
    'rank', (select count(*) + 1 from public.daily_scores s where s.day = d and s.total > (select total from mine)),
    'top', coalesce((select jsonb_agg(jsonb_build_object('name', p.username, 'total', s.total) order by s.total desc, s.at)
      from (select * from public.daily_scores where day = d order by total desc, at limit 100) s
      join public.profiles p on p.id = s.user_id where p.username is not null), '[]'::jsonb),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('name', p.username, 'total', s.total) order by s.total desc nulls last, p.username)
      from public.friends f join public.profiles p on p.id = f.friend_id
      left join public.daily_scores s on s.day = d and s.user_id = p.id
      where f.user_id = (select auth.uid())), '[]'::jsonb)
  )
$$;

create function public.add_friend(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare f uuid;
begin
  if (select auth.uid()) is null then return 'Sign in first.'; end if;
  select id into f from public.profiles where lower(username) = lower(trim(name));
  if f is null then return 'No player with that username.'; end if;
  if f = (select auth.uid()) then return 'That''s you!'; end if;
  if (select count(*) from public.friends where user_id = (select auth.uid())) >= 100 then return 'You have 100 friends already.'; end if;
  insert into public.friends values ((select auth.uid()), f) on conflict do nothing;
  return null;
end $$;

create function public.remove_friend(name text) returns void
language sql security definer set search_path = '' as $$
  delete from public.friends where user_id = (select auth.uid())
    and friend_id = (select id from public.profiles where lower(username) = lower(trim(name)))
$$;

revoke execute on function public.dd_day(), public.set_username(text), public.submit_daily(int, int), public.daily_board(int),
  public.add_friend(text), public.remove_friend(text) from public, anon;
grant execute on function public.set_username(text), public.submit_daily(int, int), public.daily_board(int),
  public.add_friend(text), public.remove_friend(text) to authenticated;
