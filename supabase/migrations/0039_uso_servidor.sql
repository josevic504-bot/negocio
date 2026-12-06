-- Panel Molina › Uso de Supabase (2026-12-05): el servidor cuenta sus llamadas y los datos que responde, por día, función y negocio.
-- La función «api» junta los conteos unos segundos y los manda con uso_sumar(); el Panel los lee con uso_ver().
-- tipo: a = función (acción), n = negocio (PANEL = Panel Molina, SIN = sin sesión). Se guardan 70 días.
create table if not exists public."UsoServidor" (dia text not null, tipo text not null, clave text not null, llamadas bigint not null default 0, bytes bigint not null default 0, primary key (dia, tipo, clave));
alter table public."UsoServidor" enable row level security;

-- Suma los conteos. Las sesiones del programa (tok) y las tiendas (tienda) se convierten en el código del negocio.
-- Devuelve una alerta (una vez al día) si a este ritmo el mes pasa del 80 % del plan gratis.
create or replace function public.uso_sumar(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare x jsonb; t text; k text; hoy_hn date := (now() at time zone 'America/Tegucigalpa')::date;
  ini date; fin date; desde date; transc numeric; quedan numeric; ll numeric; bb numeric; pl numeric; pb numeric; msg text := '';
begin
  for x in select * from jsonb_array_elements(coalesce(p->'filas', '[]'::jsonb)) loop
    t := x->>'t'; k := left(coalesce(x->>'k', ''), 120);
    if t = 'tok' then
      select nullif(split_part(valor, '|', 1), '') into k from "Cache" where clave = 'S_' || k;
      t := 'n'; k := coalesce(k, 'SIN');
    elsif t = 'tienda' then
      select id into k from "Licencias" where id = upper(left(coalesce(x->>'k', ''), 40)) or enlace = left(coalesce(x->>'k', ''), 40) limit 1;
      t := 'n'; k := coalesce(k, 'SIN');
    end if;
    if t not in ('a', 'n') or coalesce(x->>'d', '') !~ '^\d{4}-\d{2}-\d{2}$' then continue; end if;
    insert into "UsoServidor" as u (dia, tipo, clave, llamadas, bytes) values (x->>'d', t, k, greatest(0, coalesce((x->>'n')::bigint, 0)), greatest(0, coalesce((x->>'b')::bigint, 0)))
      on conflict (dia, tipo, clave) do update set llamadas = u.llamadas + excluded.llamadas, bytes = u.bytes + excluded.bytes;
  end loop;
  delete from "UsoServidor" where dia < to_char(hoy_hn - 70, 'YYYY-MM-DD');
  -- ¿Alerta? Solo después de 3 días contando en el mes y una vez al día
  if exists (select 1 from "Propiedades" where clave = 'USO_ALERTA_DIA' and valor = to_char(hoy_hn, 'YYYY-MM-DD')) then return '{}'::jsonb; end if;
  ini := date_trunc('month', hoy_hn)::date; fin := (ini + interval '1 month')::date;
  select coalesce(min(dia)::date, hoy_hn), coalesce(sum(llamadas), 0), coalesce(sum(bytes), 0) into desde, ll, bb from "UsoServidor" where tipo = 'a' and dia >= to_char(ini, 'YYYY-MM-DD');
  transc := extract(epoch from (now() - greatest(desde::timestamp at time zone 'America/Tegucigalpa', coalesce((select valor::timestamptz from "Propiedades" where clave = 'USO_DESDE'), '-infinity'::timestamptz)))) / 86400;
  quedan := extract(epoch from ((fin::timestamp at time zone 'America/Tegucigalpa') - now())) / 86400;
  if transc < 3 then return '{}'::jsonb; end if;
  pl := ll + ll / transc * quedan; pb := bb + bb / transc * quedan;
  if pl >= 400000 then msg := 'Llamadas al servidor: a este ritmo ' || to_char(round(pl), 'FM999,999,999') || ' de 500,000 a fin de mes (' || round(pl * 100 / 500000) || '%).'; end if;
  if pb >= 4 * 1073741824::numeric then msg := msg || case when msg <> '' then ' ' else '' end || 'Datos enviados: a este ritmo ' || round(pb / 1073741824, 2) || ' GB de 5 GB (' || round(pb * 100 / (5 * 1073741824::numeric)) || '%).'; end if;
  if msg = '' then return '{}'::jsonb; end if;
  insert into "Propiedades"(clave, valor) values ('USO_ALERTA_DIA', to_char(hoy_hn, 'YYYY-MM-DD')) on conflict (clave) do update set valor = excluded.valor;
  return jsonb_build_object('alerta', jsonb_build_object('titulo', '⚠️ Supabase cerca del límite', 'cuerpo', msg),
    'vapid', jsonb_build_object('pub', (select valor from "Propiedades" where clave = 'VAPID_PUBLICA'), 'priv', (select valor from "Propiedades" where clave = 'VAPID_PRIVADA')));
end $f$;
revoke all on function public.uso_sumar(jsonb) from public, anon, authenticated;

-- Para el Panel: el mes (con proyección a fin de mes), los días y lo que más gasta en el rango (mes, 7 o hoy)
create or replace function public.uso_ver(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $f$
declare hoy_hn date := (now() at time zone 'America/Tegucigalpa')::date; ini date; fin date; desde date; d0 text; ll numeric; bb numeric; transc numeric; quedan numeric; r text := coalesce(p->>'rango', 'mes');
begin
  ini := date_trunc('month', hoy_hn)::date; fin := (ini + interval '1 month')::date;
  select coalesce(min(dia)::date, hoy_hn), coalesce(sum(llamadas), 0), coalesce(sum(bytes), 0) into desde, ll, bb from "UsoServidor" where tipo = 'a' and dia >= to_char(ini, 'YYYY-MM-DD');
  transc := greatest(extract(epoch from (now() - greatest(desde::timestamp at time zone 'America/Tegucigalpa', coalesce((select valor::timestamptz from "Propiedades" where clave = 'USO_DESDE'), '-infinity'::timestamptz)))) / 86400, 0.04);
  quedan := greatest(extract(epoch from ((fin::timestamp at time zone 'America/Tegucigalpa') - now())) / 86400, 0);
  d0 := case r when 'hoy' then to_char(hoy_hn, 'YYYY-MM-DD') when '7' then to_char(hoy_hn - 6, 'YYYY-MM-DD') else to_char(ini, 'YYYY-MM-DD') end;
  return jsonb_build_object(
    'mes', to_char(ini, 'YYYY-MM'), 'desde', to_char(desde, 'YYYY-MM-DD'), 'hoy', to_char(hoy_hn, 'YYYY-MM-DD'),
    'llamadas', ll, 'bytes', bb, 'transc', round(transc, 2),
    'proyLlamadas', round(ll + ll / transc * quedan), 'proyBytes', round(bb + bb / transc * quedan),
    'limLlamadas', 500000, 'limBytes', 5 * 1073741824::numeric,
    'dias', case when r = 'resumen' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'llamadas', s, 'bytes', b) order by dia) from (select dia, sum(llamadas) s, sum(bytes) b from "UsoServidor" where tipo = 'a' and dia >= to_char(ini, 'YYYY-MM-DD') group by dia) q), '[]'::jsonb) end,
    'acciones', case when r = 'resumen' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('k', clave, 'llamadas', s, 'bytes', b) order by s desc) from (select clave, sum(llamadas) s, sum(bytes) b from "UsoServidor" where tipo = 'a' and dia >= d0 group by clave order by 2 desc limit 10) q), '[]'::jsonb) end,
    'negocios', case when r = 'resumen' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('k', clave, 'nombre', coalesce(l.negocio, ''), 'llamadas', s, 'bytes', b) order by s desc) from (select clave, sum(llamadas) s, sum(bytes) b from "UsoServidor" where tipo = 'n' and dia >= d0 group by clave order by 2 desc limit 10) q left join "Licencias" l on l.id = q.clave), '[]'::jsonb) end,
    'total', case when r = 'resumen' then 0 else (select coalesce(sum(llamadas), 0) from "UsoServidor" where tipo = 'a' and dia >= d0) end);
end $f$;
revoke all on function public.uso_ver(jsonb) from public, anon, authenticated;
-- Desde cuándo se cuenta (el primer mes empezó a medias): la proyección se calcula desde aquí
insert into public."Propiedades"(clave, valor) values ('USO_DESDE', now()::text) on conflict (clave) do nothing;
