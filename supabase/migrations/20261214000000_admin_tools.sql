-- Admin tools for the owner's desktop admin app (tools/admin). Every admin_* function takes the same secret the
-- home AI bridge uses (%USERPROFILE%\dd-ai\key.txt on the owner's PC, sha256 in ai_host.key_hash), so no master
-- database key exists anywhere. Wrong key = nothing happens.
alter table public.profiles add column if not exists banned boolean not null default false;

-- gifts wait here until the player's game picks them up (writing into a save directly would be overwritten
-- by the game's next save)
create table public.mail (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  coins int not null default 0 check (coins between 0 and 100000),
  skin text check (skin ~ '^[a-z0-9_]{1,30}$'),
  note text check (length(note) <= 120),
  at timestamptz not null default now(),
  claimed_at timestamptz
);
create index mail_open on public.mail (user_id) where claimed_at is null;

-- "Wrong call?" reports from players about the AI judge
create table public.reports (
  id bigint generated always as identity primary key,
  prompt text not null check (length(prompt) <= 120),
  answer text not null check (length(answer) <= 60),
  accepted boolean not null,
  why text check (length(why) <= 160),
  at timestamptz not null default now(),
  done boolean not null default false
);
alter table public.mail enable row level security;
alter table public.reports enable row level security;
revoke all on public.mail, public.reports from anon, authenticated;

create function public.dd_admin(key text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ai_host where key_hash = encode(sha256(convert_to(coalesce(key, ''), 'UTF8')), 'hex'))
$$;
revoke all on function public.dd_admin(text) from public, anon, authenticated;

-- one set of username rules for players and the admin
create function public.dd_name_problem(n text, uid uuid) returns text language sql stable security definer set search_path = '' as $$
  select case
    when n !~ '^[a-z0-9_]{3,16}$' then 'Usernames are 3 to 16 letters, numbers or _.'
    when n ~ '(fuck|shit|bitch|cunt|dick|pussy|nigg|fag|slut|whore|porn|nazi|hitler|rape|penis|vagina|boob|retard)' then 'Pick a friendlier name.'
    when exists (select 1 from public.profiles where lower(username) = n and id <> uid) then 'That username is taken.'
  end
$$;
revoke all on function public.dd_name_problem(text, uuid) from public, anon, authenticated;

create or replace function public.set_username(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := lower(trim(name)); bad text;
begin
  if (select auth.uid()) is null then return 'Sign in first.'; end if;
  if (select banned from public.profiles where id = (select auth.uid())) then return 'This account is blocked from the boards.'; end if;
  bad := public.dd_name_problem(n, (select auth.uid()));
  if bad is not null then return bad; end if;
  update public.profiles set username = n where id = (select auth.uid());
  return null;
end $$;

-- banned players stay off the board
create or replace function public.submit_daily(d int, score int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or abs(d - public.dd_day()) > 1 or score not between 0 and 7000 then return; end if;
  if (select banned from public.profiles where id = (select auth.uid())) then return; end if;
  insert into public.daily_scores (day, user_id, total) values (d, (select auth.uid()), score) on conflict do nothing;
end $$;

-- the player's game: pick up gifts (each one only once)
create function public.claim_mail() returns jsonb language sql security definer set search_path = '' as $$
  with got as (
    update public.mail set claimed_at = now()
    where user_id = (select auth.uid()) and claimed_at is null
    returning coins, skin, note
  )
  select coalesce(jsonb_agg(jsonb_build_object('coins', coins, 'skin', skin, 'note', note)), '[]'::jsonb) from got
$$;

-- anyone (guests too): report a judge call. ponytail: one global cap, per-device limits if someone floods it
create function public.report_call(prompt text, answer text, accepted boolean, why text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports where at > now() - interval '1 hour') >= 300 then return; end if;
  if exists (select 1 from public.reports where not done and reports.prompt = left(report_call.prompt, 120)
    and lower(reports.answer) = lower(left(report_call.answer, 60))) then return; end if; -- same call already waiting
  insert into public.reports (prompt, answer, accepted, why)
  values (left(prompt, 120), left(answer, 60), coalesce(accepted, false), left(why, 160));
end $$;

-- ---------- admin ----------
create function public.admin_stats(key text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.dd_admin(key) then return null; end if;
  return jsonb_build_object(
    'accounts', (select count(*) from public.profiles),
    'named', (select count(*) from public.profiles where username is not null),
    'banned', (select count(*) from public.profiles where banned),
    'today', (select count(*) from public.daily_scores where day = public.dd_day()),
    'day', public.dd_day(),
    'mail', (select count(*) from public.mail where claimed_at is null),
    'reports', (select count(*) from public.reports where not done));
end $$;

-- search by username or email (the admin sees emails; the game never shows them)
create function public.admin_find(key text, q text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.dd_admin(key) then return null; end if;
  return coalesce((select jsonb_agg(x order by x->>'seen' desc nulls last) from (
    select jsonb_build_object(
      'id', p.id, 'username', p.username, 'email', u.email, 'banned', p.banned,
      'joined', u.created_at, 'seen', p.updated_at,
      'coins', coalesce((p.save->>'coins')::int, 0),
      'skins', (select count(*) from jsonb_object_keys(coalesce(p.save->'locker', '{}'::jsonb))),
      'digs', (select count(*) from jsonb_object_keys(coalesce(p.save->'days', '{}'::jsonb))),
      'best_streak', coalesce((p.save->>'bestStreak')::int, 0),
      'today', (select total from public.daily_scores s where s.day = public.dd_day() and s.user_id = p.id),
      'waiting', (select count(*) from public.mail m where m.user_id = p.id and m.claimed_at is null)) x
    from public.profiles p join auth.users u on u.id = p.id
    where coalesce(q, '') = '' or p.username ilike '%' || q || '%' or u.email ilike '%' || q || '%'
    limit 50) t), '[]'::jsonb);
end $$;

create function public.admin_give(key text, uid uuid, coins int, skin text, note text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.dd_admin(key) then return 'Wrong key.'; end if;
  if not exists (select 1 from public.profiles where id = uid) then return 'No such player.'; end if;
  if coalesce(coins, 0) = 0 and skin is null then return 'Pick coins or a skin.'; end if;
  insert into public.mail (user_id, coins, skin, note) values (uid, greatest(0, coalesce(coins, 0)), nullif(skin, ''), nullif(left(note, 120), ''));
  return null;
end $$;

create function public.admin_ban(key text, uid uuid, on_ boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.dd_admin(key) then return 'Wrong key.'; end if;
  update public.profiles set banned = on_ where id = uid;
  if on_ then delete from public.daily_scores where user_id = uid; end if; -- off every board, today and before
  return null;
end $$;

create function public.admin_rename(key text, uid uuid, name text) returns text
language plpgsql security definer set search_path = '' as $$
declare n text := nullif(lower(trim(name)), ''); bad text;
begin
  if not public.dd_admin(key) then return 'Wrong key.'; end if;
  bad := case when n is null then null else public.dd_name_problem(n, uid) end;
  if bad is not null then return bad; end if;
  update public.profiles set username = n where id = uid; -- empty name: they pick a new one next time
  return null;
end $$;

-- wipe a save on every device: a non-empty save that has nothing in it replaces each device's copy when it loads.
-- ponytail: a tab already open keeps its copy until reloaded; ban first if they're mid-game cheating
create function public.admin_reset(key text, uid uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.dd_admin(key) then return 'Wrong key.'; end if;
  update public.profiles set save = jsonb_build_object('reset', now()), updated_at = now() where id = uid;
  delete from public.mail where user_id = uid and claimed_at is null;
  return null;
end $$;

create function public.admin_reports(key text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.dd_admin(key) then return null; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.at desc) from
    (select * from public.reports where not done order by at desc limit 200) r), '[]'::jsonb);
end $$;

create function public.admin_report_done(key text, rid bigint) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.dd_admin(key) then return 'Wrong key.'; end if;
  update public.reports set done = true where id = rid;
  return null;
end $$;

revoke all on function public.claim_mail(), public.report_call(text, text, boolean, text),
  public.admin_stats(text), public.admin_find(text, text), public.admin_give(text, uuid, int, text, text),
  public.admin_ban(text, uuid, boolean), public.admin_rename(text, uuid, text), public.admin_reset(text, uuid),
  public.admin_reports(text), public.admin_report_done(text, bigint) from public;
grant execute on function public.claim_mail() to authenticated;
grant execute on function public.report_call(text, text, boolean, text) to anon, authenticated;
-- the admin app calls these with the publishable key; the secret argument is the real lock
grant execute on function public.admin_stats(text), public.admin_find(text, text), public.admin_give(text, uuid, int, text, text),
  public.admin_ban(text, uuid, boolean), public.admin_rename(text, uuid, text), public.admin_reset(text, uuid),
  public.admin_reports(text), public.admin_report_done(text, bigint) to anon;
revoke execute on function public.claim_mail() from anon;
