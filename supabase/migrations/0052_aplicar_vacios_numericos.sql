-- 2026-12-11: un valor vacío ("") en una columna que no es de texto (maxSuc, maxEquipos…) hacía fallar el registro de negocios
-- nuevos desde el 8 de diciembre. Ahora esos vacíos se quitan de la fila: al insertar se usa el valor por defecto de la columna
-- y al actualizar se deja el valor que tenía.
CREATE OR REPLACE FUNCTION public.api_aplicar(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  neg text; ev jsonb; cur bigint; op jsonb; t text; cols text; cond text; kc text; fila jsonb; n_ops int := 0; enc jsonb;
begin
  if jsonb_array_length(coalesce(p->'chk', '[]')) > 0 then
    select jsonb_object_agg(c.clave, jsonb_build_object('v', c.valor, 'e', floor(extract(epoch from c.expira) * 1000))) into enc
    from public."Cache" c where c.clave in (select jsonb_array_elements_text(p->'chk')) and c.expira > now();
    if enc is not null then return jsonb_build_object('cache', enc); end if;
  end if;

  for neg, ev in select * from jsonb_each(coalesce(p->'v', '{}')) order by 1 loop
    insert into public."Versiones"(negocio_id, v) values (neg, 0) on conflict do nothing;
    select v into cur from public."Versiones" where negocio_id = neg for update;
    if cur <> (ev #>> '{}')::bigint then
      return jsonb_build_object('conflicto', true, 'negocio', neg);
    end if;
  end loop;

  for op in select * from jsonb_array_elements(coalesce(p->'ops', '[]')) loop
    t := op->>'t';
    fila := coalesce(op->'row', '{}');
    -- Vacíos en columnas que no son de texto: se quitan (al insertar queda el valor por defecto; al actualizar, el que tenía)
    if fila @? '$.* ? (@ == "")' then
      select coalesce(jsonb_object_agg(e.k, e.v), '{}') into fila
      from jsonb_each(fila) e(k, v)
      where not (e.v = '""'::jsonb and exists (
        select 1 from pg_attribute a
        where a.attrelid = format('public.%I', t)::regclass and a.attname = e.k and not a.attisdropped
          and a.atttypid not in ('text'::regtype, 'varchar'::regtype, 'bpchar'::regtype, 'jsonb'::regtype, 'json'::regtype)));
    end if;
    if op ? 'n' then fila := fila || jsonb_build_object('negocio_id', op->>'n'); end if;
    cond := '';
    for kc in select jsonb_object_keys(coalesce(op->'k', '{}')) loop
      cond := cond || format(' and %I = %L', kc, op->'k'->>kc);
    end loop;
    if op ? 'n' then cond := cond || format(' and negocio_id = %L', op->>'n'); end if;
    cond := substr(cond, 6);
    -- Sin llave: «del» borra toda la tabla del negocio (o toda la tabla maestra); lo usa la importación desde Google
    if cond = '' then cond := 'true'; end if;
    if op->>'op' = 'del' then
      execute format('delete from public.%I where %s', t, cond);
    else
      select string_agg(format('%I', k), ', ') into cols from jsonb_object_keys(fila) k;
      if op->>'op' = 'ins' then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) on conflict do nothing', t, cols, cols, t) using fila;
      elsif cols is not null then
        execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where %s', t, cols, cols, t, cond) using fila;
      end if;
    end if;
    n_ops := n_ops + 1;
  end loop;

  update public."Versiones" set v = v + 1 where negocio_id in (select jsonb_object_keys(coalesce(p->'v', '{}')));

  for op in select * from jsonb_array_elements(coalesce(p->'c', '[]')) loop
    if op->>'op' = 'del' then delete from public."Cache" where clave = op->>'k';
    else insert into public."Cache"(clave, valor, expira) values (op->>'k', coalesce(op->>'v', ''), now() + make_interval(secs => coalesce((op->>'s')::int, 600)))
      on conflict (clave) do update set valor = excluded.valor, expira = excluded.expira;
    end if;
  end loop;
  for kc, ev in select * from jsonb_each(coalesce(p->'props', '{}')) loop
    if jsonb_typeof(ev) = 'null' then delete from public."Propiedades" where clave = kc;
    else insert into public."Propiedades"(clave, valor) values (kc, ev #>> '{}') on conflict (clave) do update set valor = excluded.valor, actualizado = now();
    end if;
  end loop;
  if random() < 0.02 then delete from public."Cache" where expira < now(); end if;
  return jsonb_build_object('ok', true, 'ops', n_ops);
end $function$;
