-- Where the owner's home PC AI bridge is reachable right now (a Cloudflare quick tunnel URL that changes on restart).
-- key_hash = sha256 hex of the key in %USERPROFILE%\dd-ai\key.txt on the home PC (the real hash is set in the live database only).
create table public.ai_host (
  id int primary key default 1 check (id = 1),
  url text,
  updated_at timestamptz not null default now(),
  key_hash text not null
);
alter table public.ai_host enable row level security;
revoke all on public.ai_host from anon, authenticated;
insert into public.ai_host (key_hash) values ('set-me');

-- anyone: current URL (only the URL, never the hash)
create function public.get_ai_host() returns text language sql security definer set search_path = '' stable
as $$ select url from public.ai_host where id = 1 and updated_at > now() - interval '1 day' $$;

-- the bridge on the home PC: set the URL, proving it holds the key
create function public.set_ai_host(key text, new_url text) returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  if new_url is not null and new_url !~ '^https://[a-z0-9-]+\.trycloudflare\.com$' then return false; end if;
  update public.ai_host set url = new_url, updated_at = now()
    where id = 1 and key_hash = encode(sha256(convert_to(key, 'UTF8')), 'hex');
  return found;
end $$;
revoke all on function public.get_ai_host() from public;
revoke all on function public.set_ai_host(text, text) from public;
grant execute on function public.get_ai_host() to anon, authenticated;
grant execute on function public.set_ai_host(text, text) to anon, authenticated;
