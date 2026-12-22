-- Menos datos (dic-2026): Licencias, Accesos y Contratos solo con las filas del negocio que hace la llamada.
-- El servidor manda "mNeg" (tablas que llegan parciales) y "negPub" (código o enlace de la tienda, si no hay sesión).
-- Si no manda "mNeg" todo queda igual que antes (compatible con el servidor anterior).
-- La respuesta dice qué tablas llegaron parciales ("mParcial") y de qué negocio ("mNegIds"): si el código necesita la tabla completa, el servidor la pide (Falta).
create or replace function public.api_cargar(p jsonb)
 returns json
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  r text; x text; filas text; cols text; t text; neg text; tabs jsonb; sneg text; sep text; ids text[]; lids text[]; mp text := ''; donde text;
begin
  -- El negocio de la sesión se resuelve primero (lo usan las tablas parciales y las del negocio)
  if coalesce(p->>'sesion', '') <> '' then
    select split_part(valor, '|', 1) into sneg from public."Cache" where clave = 'S_' || (p->>'sesion') and expira > now();
    if sneg is not null and sneg <> '' and not exists (select 1 from public."Licencias" where id = sneg) then sneg := null; end if;
    if sneg = '' then sneg := null; end if;
  end if;
  ids := array_remove(array[sneg, nullif(p->>'negPub', '')], null);
  -- Códigos de negocio que valen para las tablas parciales (la tienda puede venir por su enlace con nombre)
  if coalesce(jsonb_array_length(p->'mNeg'), 0) > 0 then
    select coalesce(array_agg(id), '{}') into lids from public."Licencias" where id = any(ids) or enlace = any(ids);
  else lids := '{}'; end if;

  -- Se arma como texto JSON (json_agg) y no como jsonb: el mismo resultado con mucho menos trabajo para la base
  -- Las columnas y las tablas van en el mismo orden que las dejaba jsonb (largo y luego alfabético)
  r := '{"m":{'; sep := '';
  for t in select k from (select distinct jsonb_array_elements_text(coalesce(p->'m', '[]')) k) q order by octet_length(k), k collate "C" loop
    select string_agg(quote_ident(attname), ',' order by octet_length(attname::text), attname::text collate "C") into cols from pg_attribute
      where attrelid = format('public.%I', t)::regclass and attnum > 0 and not attisdropped and attname <> '_creado_en';
    donde := '';
    if coalesce(p->'mNeg', '[]') ? t and t in ('Licencias', 'Accesos', 'Contratos') then
      donde := case when t = 'Licencias' then ' where id = any($1)' else ' where "negocioId" = any($1)' end;
      mp := mp || case when mp = '' then '' else ',' end || to_json(t)::text;
    end if;
    execute format('select coalesce(json_agg(q_ order by q_._fila)::text, ''[]'') from (select %s from public.%I%s) q_', cols, t, donde) using lids into filas;
    r := r || sep || to_json(t)::text || ':' || filas; sep := ',';
  end loop;
  r := r || '}';
  if mp <> '' then r := r || ',"mParcial":[' || mp || '],"mNegIds":' || to_json(lids)::text; end if;

  if sneg is not null then
    p := jsonb_set(p, array['n'], coalesce(p->'n', '{}') || jsonb_build_object(sneg, coalesce(p->'n'->sneg, '[]') || coalesce(p->'nSesion', '[]')));
    -- Claves de caché que dependen del negocio (p. ej. la venta repetida «VK_{neg}_…»)
    p := jsonb_set(p, array['c'], coalesce(p->'c', '[]') || coalesce((select jsonb_agg(replace(k, '{neg}', sneg)) from jsonb_array_elements_text(coalesce(p->'cSesion', '[]')) k), '[]'));
    r := r || ',"sesionNeg":' || to_json(sneg)::text;
  end if;

  -- Ingreso: se traen de una vez los usuarios de todos los negocios de ese WhatsApp
  if p ? 'nWa' and coalesce(p->'nWa'->>'wa', '') <> '' then
    for neg in select distinct "negocioId" from public."Accesos" where whatsapp = p->'nWa'->>'wa' loop
      p := jsonb_set(p, array['n'], coalesce(p->'n', '{}') || jsonb_build_object(neg, coalesce(p->'n'->neg, '[]') || coalesce(p->'nWa'->'t', '[]')));
    end loop;
  end if;

  r := r || ',"n":{'; sep := '';
  for neg, tabs in select * from jsonb_each(coalesce(p->'n', '{}')) loop
    x := '{"_v":' || coalesce((select v from public."Versiones" where negocio_id = neg), 0)::text;
    for t in select k from (select distinct jsonb_array_elements_text(tabs) k) q order by octet_length(k), k collate "C" loop
      select string_agg(quote_ident(attname), ',' order by octet_length(attname::text), attname::text collate "C") into cols from pg_attribute
        where attrelid = format('public.%I', t)::regclass and attnum > 0 and not attisdropped and attname not in ('_creado_en', 'negocio_id');
      execute format('select coalesce(json_agg(q_ order by q_._fila)::text, ''[]'') from (select %s from public.%I where negocio_id = $1) q_', cols, t) using neg into filas;
      x := x || ',' || to_json(t)::text || ':' || filas;
    end loop;
    r := r || sep || to_json(neg)::text || ':' || x || '}'; sep := ',';
  end loop;
  r := r || '}';

  r := r || ',"c":' || (
    select coalesce(json_object_agg(k.clave, case when c.clave is null then null else json_build_object('v', c.valor, 'e', floor(extract(epoch from c.expira) * 1000)) end), '{}')::text
    from (select distinct jsonb_array_elements_text(coalesce(p->'c', '[]')) as clave) k
    left join public."Cache" c on c.clave = k.clave and c.expira > now());

  if coalesce((p->>'props')::boolean, false) then
    r := r || ',"props":' || (select coalesce(json_object_agg(clave, valor), '{}')::text from public."Propiedades");
  end if;
  if coalesce((p->>'espacio')::boolean, false) then
    r := r || ',"espacio":' || json_build_object(
      'db', (select sum(pg_database_size(datname)) from pg_database),
      'arch', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects),
      'archN', (select count(*) from storage.objects))::text;
  end if;
  return (r || '}')::json;
end $function$;
