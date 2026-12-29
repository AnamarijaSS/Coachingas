-- Ko starš prosi drugega za prevoz na trening, ta dobi obvestilo.
create or replace function public.notify_driver_change()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  a record;
begin
  if new.driver_id is null or new.driver_id = new.set_by then return new; end if;
  if tg_op = 'UPDATE' and old.driver_id is not distinct from new.driver_id then return new; end if;
  select title, start_time into a from public.recurring_activities where id = new.activity_id;
  perform public.notify(new.driver_id, new.family_id, 'activity',
    'Prošnja za prevoz: ' || a.title,
    public.member_label(new.family_id, new.set_by) || ' prosi, da otroka peljete ' || to_char(new.day, 'FMDD. FMMM.') || ' ob ' || replace(a.start_time, ':', '.') || '. Če ne morete, to označite v aplikaciji.',
    '/sola', 'drv:' || new.activity_id || ':' || new.day || ':' || new.driver_id || ':' || extract(epoch from now())::bigint);
  return new;
end;
$$;
drop trigger if exists notify_driver_change on public.activity_drivers;
create trigger notify_driver_change after insert or update on public.activity_drivers
  for each row execute function public.notify_driver_change();
revoke execute on function public.notify_driver_change() from public, anon, authenticated;
