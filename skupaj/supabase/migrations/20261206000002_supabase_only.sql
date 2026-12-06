-- Deli, ki obstajajo samo v Supabase (shramba, realtime); lokalni testi jih preskočijo.
-- Fotografije računov: zasebna shramba, pot se začne z id-jem družine (<family_id>/<datoteka>).
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

create policy receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.can_read_private(((storage.foldername(name))[1])::uuid));

create policy receipts_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.can_write(((storage.foldername(name))[1])::uuid));

-- Nova sporočila v živo (Supabase Realtime).
alter publication supabase_realtime add table public.messages;
