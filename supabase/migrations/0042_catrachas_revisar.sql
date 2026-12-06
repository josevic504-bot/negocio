-- Panel › Revisar Tiendas Catrachas (2026-12-05): Vic destaca tiendas y oculta tiendas o productos solo del directorio.
-- Licencias.catrachas = {"o":1 (oculta), "d":1 (destacada), "x":["id de producto oculto", …]}
-- Función nueva (directorio_tiendas2) en vez de cambiar la anterior: el sitio la usa y, si no existe, sigue con directorio_tiendas.
alter table public."Licencias" add column if not exists catrachas text not null default '';
create or replace function public.directorio_tiendas2()
returns table (id text, visitas bigint, destacada boolean, ocultos text)
language sql stable security definer set search_path = public
as $$
  select l.id,
         (select count(*) from "Visitas" v
           where v.pagina = 't-' || lower(l.id)
             and v.fecha >= to_char((now() at time zone 'America/Tegucigalpa') - interval '30 days', 'YYYY-MM-DD')) as visitas,
         coalesce(case when l.catrachas like '{%' then (l.catrachas::jsonb->>'d') = '1' end, false) as destacada,
         coalesce(case when l.catrachas like '{%' then (select string_agg(x, ',') from jsonb_array_elements_text(coalesce(l.catrachas::jsonb->'x', '[]'::jsonb)) x) end, '') as ocultos
    from "Licencias" l
    join "Config" c on c.negocio_id = l.id and c.clave = 'dirOn' and c.valor = 'si'
   where coalesce(l."eliminadoEl", '') = '' and lower(coalesce(l.estado, '')) <> 'duplicada'
     and coalesce(case when l.catrachas like '{%' then (l.catrachas::jsonb->>'o') = '1' end, false) = false
$$;
revoke all on function public.directorio_tiendas2() from public;
grant execute on function public.directorio_tiendas2() to anon, service_role;
