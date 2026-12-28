-- 2026-12-28: contratos por enlace (Panel › Contratos): proyectos a medida de clientes que no usan el programa.
-- Solo el servidor (service_role) lee y escribe: RLS activo, sin políticas y sin permisos para la clave pública.
create table if not exists public."ContratosEnlace" (id text not null default '' primary key, token text not null default '', estado text not null default '', fecha text not null default '', cliente text not null default '', whatsapp text not null default '', titulo text not null default '', subtitulo text not null default '', "miIdentidad" text not null default '', texto text not null default '', opciones text not null default '', opcion text not null default '', firma text not null default '', "firmadoPor" text not null default '', identidad text not null default '', domicilio text not null default '', "firmadoEl" text not null default '', huella text not null default '', visto text not null default '', creado text not null default '', _fila bigint generated always as identity, _creado_en timestamptz not null default now());
create index if not exists "ContratosEnlace__fila_idx" on public."ContratosEnlace" (_fila);
alter table public."ContratosEnlace" enable row level security;
revoke all on public."ContratosEnlace" from anon, authenticated;
notify pgrst, 'reload schema';
-- Un contrato firmado no se cambia por ningún camino (tampoco si dos personas tocan «Firmar» a la vez): solo se puede anular.
create or replace function public.contratos_enlace_cerrado() returns trigger language plpgsql set search_path to '' as $$
begin
  if old.firma <> '' and (to_jsonb(new) - 'estado' - 'visto') is distinct from (to_jsonb(old) - 'estado' - 'visto') then raise exception 'Este contrato ya está firmado'; end if;
  if old.firma <> '' and new.estado not in ('firmado', 'anulado') then raise exception 'Este contrato ya está firmado'; end if;
  return new;
end $$;
revoke all on function public.contratos_enlace_cerrado() from public, anon, authenticated;
drop trigger if exists contratos_enlace_cerrado on public."ContratosEnlace";
create trigger contratos_enlace_cerrado before update on public."ContratosEnlace" for each row execute function public.contratos_enlace_cerrado();
