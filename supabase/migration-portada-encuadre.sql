-- Encuadre de la portada (posicion y acercamiento de la foto). Correr una vez en Supabase > SQL Editor.
alter table public.excursions add column if not exists cover_pos text;
