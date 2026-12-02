-- Estadísticas del sitio (visitas, visitantes, clics). Correr una vez en Supabase > SQL Editor.
-- No guarda datos personales: solo la página, un id anónimo del navegador, el origen y el país.

create table if not exists public.site_events (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind       text not null check (kind in ('view', 'click')),
  path       text not null,
  target     text,
  visitor    text,
  referrer   text,
  country    text,
  device     text
);

create index if not exists site_events_created_idx on public.site_events (created_at desc);

-- Sin políticas: solo el servidor (service role) puede leer y escribir.
alter table public.site_events enable row level security;

create or replace function public.site_analytics(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
as $$
  with e as (
    select * from public.site_events where created_at >= p_from and created_at < p_to
  )
  select jsonb_build_object(
    'views',    (select count(*) from e where kind = 'view'),
    'visitors', (select count(distinct visitor) from e where kind = 'view'),
    'clicks',   (select coalesce(jsonb_object_agg(target, n), '{}'::jsonb)
                   from (select target, count(*) n from e where kind = 'click' and target is not null group by target) c),
    'daily',    (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'views', v, 'visitors', u) order by d), '[]'::jsonb)
                   from (select (created_at at time zone 'America/Argentina/Salta')::date d,
                                count(*) v, count(distinct visitor) u
                           from e where kind = 'view' group by 1) x),
    'pages',    (select coalesce(jsonb_agg(jsonb_build_object('path', path, 'views', n) order by n desc), '[]'::jsonb)
                   from (select path, count(*) n from e where kind = 'view' group by path order by n desc limit 12) p),
    'sources',  (select coalesce(jsonb_agg(jsonb_build_object('name', referrer, 'n', n) order by n desc), '[]'::jsonb)
                   from (select referrer, count(*) n from e where kind = 'view' and referrer is not null
                          group by referrer order by n desc limit 10) s),
    'countries',(select coalesce(jsonb_agg(jsonb_build_object('name', country, 'n', n) order by n desc), '[]'::jsonb)
                   from (select country, count(distinct visitor) n from e where kind = 'view' and country is not null
                          group by country order by n desc limit 10) c),
    'devices',  (select coalesce(jsonb_object_agg(device, n), '{}'::jsonb)
                   from (select device, count(distinct visitor) n from e where kind = 'view' and device is not null group by device) d)
  );
$$;

revoke execute on function public.site_analytics(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.site_analytics(timestamptz, timestamptz) to service_role;
