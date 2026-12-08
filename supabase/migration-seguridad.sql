-- Seguridad: los comentarios del público entran SOLO por la API (que limita y valida),
-- no directo a Supabase con la clave pública. El servidor usa service_role y no necesita esta policy.
drop policy if exists "comments insert public" on public.comments;
