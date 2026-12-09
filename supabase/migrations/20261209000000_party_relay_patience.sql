-- A host whose phone or tab is asleep polls late: count them as here for 90 s, not 45, so friends can still join.
create or replace function public.party_sync(me text, msgs jsonb default '[]', watch jsonb default '[]', claim boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare live constant interval := interval '90 seconds'; out_msgs jsonb; gone jsonb;
begin
  if me is null or length(me) > 40 or jsonb_typeof(msgs) <> 'array' or jsonb_typeof(watch) <> 'array'
    or jsonb_array_length(msgs) > 40 or jsonb_array_length(watch) > 10 or length(msgs::text) > 16000 then
    raise exception 'bad party message';
  end if;
  if claim then
    if exists (select 1 from public.party_peers where id = me and seen > now() - live) then return jsonb_build_object('taken', true); end if;
    delete from public.party_msgs where to_id = me;
  end if;
  insert into public.party_peers (id, seen) values (me, now()) on conflict (id) do update set seen = now();
  select coalesce(jsonb_agg(distinct t), '[]') into gone
    from (select m->>'to' t from jsonb_array_elements(msgs) m union select w #>> '{}' from jsonb_array_elements(watch) w) x
    where t is not null and not exists (select 1 from public.party_peers p where p.id = t and p.seen > now() - live);
  insert into public.party_msgs (to_id, from_id, body)
    select m->>'to', me, m->'body' from jsonb_array_elements(msgs) m
    where m->>'to' is not null and length(m->>'to') <= 40 and not (gone ? (m->>'to'));
  with taken as (delete from public.party_msgs where to_id = me returning id, from_id, body)
  select coalesce(jsonb_agg(jsonb_build_object('from', from_id, 'body', body) order by id), '[]') into out_msgs from taken;
  if random() < 0.02 then -- housekeeping
    delete from public.party_msgs where at < now() - interval '10 minutes';
    delete from public.party_peers where seen < now() - interval '1 hour';
  end if;
  return jsonb_build_object('msgs', out_msgs, 'gone', gone);
end $$;
