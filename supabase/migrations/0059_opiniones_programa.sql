-- Reseñas del programa en molinasoluciones.com/para-tu-negocio/: solo las que el cliente autorizó (p) y Vic publicó desde el Panel (w).
-- Devuelve nada más lo que se ve en la página. Nunca «¿qué le mejorarías?» (c), WhatsApp, código ni el nombre completo del dueño.
-- Salen los negocios que usan el programa hoy (licencia activa o prueba vigente); las cuentas de colaboradores no cuentan.
create or replace function public.opiniones_programa()
returns table (negocio text, giro text, ciudad text, nombre text, estrellas int, texto text, fecha text)
language sql stable security definer set search_path to '' as $$
  select l.negocio, l.giro,
    coalesce((select c.valor from public."Config" c where c.negocio_id = l.id and c.clave = 'dirCiudad' limit 1), ''),
    r.x->>'q', greatest(1, least(5, (r.x->>'n')::numeric))::int, r.x->>'b', left(r.x->>'f', 10)
  from public."Licencias" l
  cross join lateral json_array_elements(case when l.encuesta like '{"r":[%' then l.encuesta::json->'r' else '[]'::json end) as r(x)
  where r.x->>'w' = '1' and r.x->>'p' = '1' and coalesce(r.x->>'b', '') <> ''
    and l."eliminadoEl" = '' and (l.estado = 'Activa' or (l.estado = 'Prueba' and l."vencePrueba" >= to_char(now() at time zone 'America/Tegucigalpa', 'YYYY-MM-DD')))
  order by r.x->>'f' desc limit 12
$$;
revoke all on function public.opiniones_programa() from public;
grant execute on function public.opiniones_programa() to anon, authenticated, service_role;
