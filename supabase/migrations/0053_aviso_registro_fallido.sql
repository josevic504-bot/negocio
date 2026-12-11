-- 2026-12-11: aviso al teléfono de Vic cuando un registro de negocio nuevo falla en el servidor.
-- La función «api» cuenta los errores con el nombre de la acción (error:registrar); uso_sumar los ve llegar y devuelve una alerta
-- tipo «registros» (máximo una cada 15 minutos) que se manda a los teléfonos del Panel. El resto de uso_sumar queda igual.
CREATE OR REPLACE FUNCTION public.uso_sumar(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare x jsonb; t text; k text; hoy_hn date := (now() at time zone 'America/Tegucigalpa')::date;
  ini date; fin date; desde date; transc numeric; quedan numeric; ll numeric; bb numeric; pl numeric; pb numeric; msg text := ''; nf bigint;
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

  -- Un registro de negocio nuevo falló en el servidor: aviso inmediato (máximo uno cada 15 minutos)
  if exists (select 1 from jsonb_array_elements(coalesce(p->'filas', '[]'::jsonb)) f where f->>'t' = 'a' and f->>'k' = 'error:registrar')
     and not exists (select 1 from "Propiedades" where clave = 'REG_FALLO_AVISO' and valor ~ '^\d{4}-' and valor::timestamptz > now() - interval '15 minutes') then
    insert into "Propiedades"(clave, valor) values ('REG_FALLO_AVISO', now()::text) on conflict (clave) do update set valor = excluded.valor, actualizado = now();
    select coalesce(sum(llamadas), 0) into nf from "UsoServidor" where tipo = 'a' and clave = 'error:registrar' and dia = to_char(hoy_hn, 'YYYY-MM-DD');
    return jsonb_build_object('alerta', jsonb_build_object('tipo', 'registros', 'tag', 'reg-fallo', 'titulo', '🚨 Falló un registro de negocio nuevo',
        'cuerpo', 'Alguien intentó registrarse y el servidor dio error (' || nf || case when nf = 1 then ' intento' else ' intentos' end || ' hoy). Los clientes nuevos no pueden entrar: revisa el servidor.'),
      'vapid', jsonb_build_object('pub', (select valor from "Propiedades" where clave = 'VAPID_PUBLICA'), 'priv', (select valor from "Propiedades" where clave = 'VAPID_PRIVADA')));
  end if;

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
end $function$;
