-- Obiski: otroci živijo pri enem staršu, drugi jih ima nekaj ur na teden.
-- Vsak obisk: {"weekday": 1-7 (pon = 1), "start": "16:00", "end": "19:00", "parent": uuid}
alter table public.custody_schedules
  add column visits jsonb not null default '[]'::jsonb
  check (jsonb_typeof(visits) = 'array' and jsonb_array_length(visits) <= 14);
