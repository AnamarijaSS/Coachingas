-- Izbris računa: družino, v kateri je uporabnik sam, je mogoče izbrisati v celoti.
-- Nespremenljivi zapisi (sporočila, branja, vračila) se brišejo samo prek purge_family,
-- ki jo kliče le strežniška funkcija izbris-racuna in preveri, da v družini ni drugih članov.
create or replace function public.forbid_change()
returns trigger language plpgsql
as $$
begin
  if tg_op = 'DELETE' and current_setting('nestalong.purge', true) = 'on' then
    return old;
  end if;
  raise exception 'Zapisa v tabeli % ni mogoče spreminjati ali brisati.', tg_table_name;
end;
$$;

create or replace function public.purge_family(p_family uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from public.family_members where family_id = p_family and user_id <> p_user) then
    raise exception 'V družini so še drugi člani.';
  end if;
  perform set_config('nestalong.purge', 'on', true);
  delete from public.families where id = p_family;
  perform set_config('nestalong.purge', 'off', true);
end;
$$;
revoke all on function public.purge_family(uuid, uuid) from public, anon, authenticated;
grant execute on function public.purge_family(uuid, uuid) to service_role;
