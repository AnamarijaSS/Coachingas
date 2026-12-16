-- Del samo za Supabase (shramba); lokalni testi ga preskočijo.
-- Shramba nima omejitve po paketih: edine datoteke so fotografije računov (okoli 0,3 MB),
-- zato tudi zelo dejavna družina v desetih letih ne porabi 1 GB. Omejitev po paketih bi stala
-- vzdrževanje, ne da bi starš kaj pridobil. Zaščita pred zlorabo je omejitev ene datoteke.
update storage.buckets
   set file_size_limit = 5 * 1024 * 1024,
       allowed_mime_types = array['image/jpeg', 'image/png', 'image/heic', 'image/webp', 'application/pdf']
 where id = 'receipts';
