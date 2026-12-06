-- Panel Molina › Errores de la app (2026-12-05): la app de cada negocio manda aquí lo que se le traba.
-- Una fila por error y negocio (id = grupo|negocio). La llena la acción pública «errorApp» (con frenos por conexión) y la lee el Panel.
create table if not exists public."ErroresApp" (id text not null default '' primary key, grupo text not null default '', "negocioId" text not null default '', negocio text not null default '', contexto text not null default '', donde text not null default '', mensaje text not null default '', detalle text not null default '', pasos text not null default '', version text not null default '', equipo text not null default '', veces text not null default '', primero text not null default '', ultimo text not null default '', estado text not null default '', "verResuelto" text not null default '', _fila bigint generated always as identity, _creado_en timestamptz not null default now());
create index if not exists "ErroresApp__fila_idx" on public."ErroresApp" (_fila);
create index if not exists "ErroresApp_negocioId_idx" on public."ErroresApp" ("negocioId");
alter table public."ErroresApp" enable row level security;
