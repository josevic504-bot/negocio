-- Panel Molina › Uso de Supabase › Fotos (2027-01-01). La función «uso-fotos» lee los registros 4 veces al día y guarda aquí el resumen.
-- tipo: t = teléfono (iPhone, Android, Otros), n = negocio. bc = bytes en caché, bs = bytes sin caché. Se guardan 70 días.
create table if not exists public."UsoFotos" (dia text not null, tipo text not null, clave text not null, bajadas bigint not null default 0, unicas bigint not null default 0, equipos bigint not null default 0, bc bigint not null default 0, bs bigint not null default 0, primary key (dia, tipo, clave));
alter table public."UsoFotos" enable row level security;
revoke all on public."UsoFotos" from anon, authenticated;

create or replace function public.uso_fotos_guardar(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $f$
declare d text := p->>'dia'; ult timestamptz; cierre timestamptz; x jsonb;
begin
  if d !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'dia'; end if;
  select valor::timestamptz into ult from "Propiedades" where clave = 'USO_FOTOS_LEIDO' and valor <> '';
  if coalesce((p->>'pregunta')::boolean, false) then
    cierre := (d::date + 1)::timestamp at time zone 'America/Tegucigalpa'; -- día ya cerrado y leído casi al final: no se repite
    if ult > now() - interval '10 minutes' or (now() > cierre and ult >= cierre - interval '10 minutes') then return '{"ok":false}'::jsonb; end if;
    return '{"ok":true}'::jsonb;
  end if;
  if p ? 'error' then
    insert into "Propiedades"(clave, valor) values ('USO_FOTOS_ERROR', left(p->>'error', 120)) on conflict (clave) do update set valor = excluded.valor;
    return '{"ok":true}'::jsonb;
  end if;
  delete from "UsoFotos" where dia = d or dia < to_char(now() at time zone 'America/Tegucigalpa' - interval '70 days', 'YYYY-MM-DD');
  for x in select * from jsonb_array_elements(coalesce(p->'filas', '[]'::jsonb)) loop
    if x->>'t' not in ('t', 'n') then continue; end if;
    insert into "UsoFotos" as u values (d, x->>'t', left(coalesce(nullif(x->>'k', ''), 'Otros'), 40), (x->>'n')::bigint, (x->>'u')::bigint, (x->>'eq')::bigint, (x->>'bc')::bigint, (x->>'bs')::bigint)
      on conflict (dia, tipo, clave) do update set bajadas = u.bajadas + excluded.bajadas, bc = u.bc + excluded.bc, bs = u.bs + excluded.bs;
  end loop;
  insert into "Propiedades"(clave, valor) values ('USO_FOTOS_LEIDO', now()::text), ('USO_FOTOS_ERROR', '') on conflict (clave) do update set valor = excluded.valor;
  return '{"ok":true}'::jsonb;
end $f$;
revoke all on function public.uso_fotos_guardar(jsonb) from public, anon, authenticated;
grant execute on function public.uso_fotos_guardar(jsonb) to service_role;

-- Datos del mes: normales (fotos sin caché + lecturas de la base + respuestas, estas dos estimadas) y fotos en caché
create or replace function public.uso_datos_mes(ini date) returns table (fs numeric, fc numeric, base numeric, resp numeric, hay boolean) language sql stable security definer set search_path = public as $f$
  select coalesce((select sum(bs) from "UsoFotos" where tipo = 't' and dia >= to_char(ini, 'YYYY-MM-DD')), 0), coalesce((select sum(bc) from "UsoFotos" where tipo = 't' and dia >= to_char(ini, 'YYYY-MM-DD')), 0),
    coalesce((select sum(bytes) from "UsoServidor" where tipo = 'l' and clave = 'base' and dia >= to_char(ini, 'YYYY-MM-DD')), 0), coalesce((select sum(bytes) from "UsoServidor" where tipo = 'l' and clave = 'resp' and dia >= to_char(ini, 'YYYY-MM-DD')), 0),
    exists (select 1 from "UsoFotos" where dia >= to_char(ini, 'YYYY-MM-DD'));
$f$;
revoke all on function public.uso_datos_mes(date) from public, anon, authenticated;

-- uso_ver: lo de siempre (uso_ver_base) más las fotos
do $m$ begin if to_regprocedure('public.uso_ver_base(jsonb)') is null then alter function public.uso_ver(jsonb) rename to uso_ver_base; end if; end $m$;
create or replace function public.uso_ver(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $f$
declare r jsonb := uso_ver_base(p); m record; rango text := coalesce(p->>'rango', 'mes'); tr numeric; q numeric; hn timestamp := now() at time zone 'America/Tegucigalpa'; ini date; d0 text; b numeric; f jsonb;
begin
  ini := date_trunc('month', hn)::date;
  select * into m from uso_datos_mes(ini);
  if not m.hay then return r; end if;
  tr := greatest((r->>'transc')::numeric, 0.04); q := greatest(extract(epoch from ((ini + interval '1 month') - hn)) / 86400, 0); b := m.fs + m.base + m.resp;
  d0 := case rango when 'hoy' then to_char(hn, 'YYYY-MM-DD') when '7' then to_char(hn - interval '6 days', 'YYYY-MM-DD') else to_char(ini, 'YYYY-MM-DD') end;
  f := jsonb_build_object('leido', (select valor from "Propiedades" where clave = 'USO_FOTOS_LEIDO'), 'error', coalesce((select valor from "Propiedades" where clave = 'USO_FOTOS_ERROR'), ''), 'base', m.base, 'resp', m.resp, 'sin', m.fs);
  if rango <> 'resumen' then
    f := f || jsonb_build_object(
      'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'c', c, 's', s) order by dia) from (select dia, sum(bc) c, sum(bs) s from "UsoFotos" where tipo = 't' and dia >= case when rango = '7' then d0 else to_char(ini, 'YYYY-MM-DD') end group by dia) z), '[]'::jsonb),
      'tel', coalesce((select jsonb_agg(jsonb_build_object('k', clave, 'n', n, 'u', u, 'eq', eq, 'b', by) order by array_position(array['iPhone', 'Android', 'Otros'], clave)) from (select clave, sum(bajadas) n, sum(unicas) u, max(equipos) eq, sum(bc + bs) by from "UsoFotos" where tipo = 't' and dia >= d0 group by clave) z), '[]'::jsonb),
      'negocios', coalesce((select jsonb_agg(jsonb_build_object('k', clave, 'nombre', coalesce(l.negocio, ''), 'n', n, 'b', by) order by by desc) from (select clave, sum(bajadas) n, sum(bc + bs) by from "UsoFotos" where tipo = 'n' and dia >= d0 group by clave order by 3 desc limit 10) z left join "Licencias" l on l.id = z.clave), '[]'::jsonb));
  end if;
  return r || jsonb_build_object('fotos', f, 'bytes', b, 'proyBytes', round(b + b / tr * q), 'bytesC', m.fc, 'proyBytesC', round(m.fc + m.fc / tr * q));
end $f$;
revoke all on function public.uso_ver(jsonb) from public, anon, authenticated;
grant execute on function public.uso_ver(jsonb) to service_role;

-- uso_sumar: acepta las lecturas (tipo l), avisa si se repiten fotos y calcula el límite con los datos completos
do $m$
declare s text := pg_get_functiondef('public.uso_sumar(jsonb)'::regprocedure); a text[]; i int;
begin
  if position('USO_FOTOS_DIA' in s) > 0 then return; end if;
  a := array[
    'msg text := '''';', 'msg text := ''''; cc numeric := 0; pc numeric; dm record; rp record;',
    't not in (''a'', ''n'')', 't not in (''a'', ''n'', ''l'')',
    '  if exists (select 1 from "Propiedades" where clave = ''USO_ALERTA_DIA''', $x$  -- ¿Un tipo de teléfono está bajando las mismas fotos varias veces? (lo normal es 1 por foto)
  select clave, round(bajadas::numeric / greatest(unicas, 1), 1) v into rp from "UsoFotos" where tipo = 't' and clave <> 'Otros' and dia = to_char(hoy_hn, 'YYYY-MM-DD') and bajadas >= 300 and bajadas >= unicas * 1.5 order by 2 desc limit 1;
  if found and not exists (select 1 from "Propiedades" where clave = 'USO_FOTOS_DIA' and valor = to_char(hoy_hn, 'YYYY-MM-DD')) then
    insert into "Propiedades"(clave, valor) values ('USO_FOTOS_DIA', to_char(hoy_hn, 'YYYY-MM-DD')) on conflict (clave) do update set valor = excluded.valor;
    return jsonb_build_object('alerta', jsonb_build_object('tag', 'fotos', 'titulo', '📷 Se están repitiendo fotos', 'cuerpo', 'En ' || rp.clave || ' cada foto se bajó ' || rp.v || ' veces hoy (lo normal es 1). Míralo en Panel › Uso de Supabase › Fotos.'),
      'vapid', jsonb_build_object('pub', (select valor from "Propiedades" where clave = 'VAPID_PUBLICA'), 'priv', (select valor from "Propiedades" where clave = 'VAPID_PRIVADA')));
  end if;
  if exists (select 1 from "Propiedades" where clave = 'USO_ALERTA_DIA'$x$,
    '  pl := ll + ll / transc * quedan;', $x$  select * into dm from uso_datos_mes(ini); if dm.hay then bb := dm.fs + dm.base + dm.resp; cc := dm.fc; end if;
  pl := ll + ll / transc * quedan; pc := cc + cc / transc * quedan;$x$,
    '  if msg = '''' then return ''{}''::jsonb; end if;', $x$  if pc >= 4 * 1073741824::numeric then msg := msg || case when msg <> '' then ' ' else '' end || 'Fotos en caché: a este ritmo ' || round(pc / 1073741824, 2) || ' GB de 5 GB (' || round(pc * 100 / (5 * 1073741824::numeric)) || '%).'; end if;
  if msg = '' then return '{}'::jsonb; end if;$x$];
  for i in 1..array_length(a, 1) / 2 loop
    if (length(s) - length(replace(s, a[2*i-1], ''))) <> length(a[2*i-1]) then raise exception 'uso_sumar cambió: %', a[2*i-1]; end if;
    s := replace(s, a[2*i-1], a[2*i]);
  end loop;
  execute s;
end $m$;

-- 4 veces al día (la de las 11:57 p. m. cierra el día) y una de repuesto a las 12:25 a. m.
select cron.schedule('negocio-uso-fotos', '57 5,11,17,23 * * *', $c$select net.http_post('https://qvhtlezxjklhwlnvexje.supabase.co/functions/v1/uso-fotos', '{}'::jsonb, '{}'::jsonb, '{"Content-Type":"application/json"}'::jsonb, 60000)$c$);
select cron.schedule('negocio-uso-fotos-2', '25 6 * * *', $c$select net.http_post('https://qvhtlezxjklhwlnvexje.supabase.co/functions/v1/uso-fotos', '{}'::jsonb, '{}'::jsonb, '{"Content-Type":"application/json"}'::jsonb, 60000)$c$);
