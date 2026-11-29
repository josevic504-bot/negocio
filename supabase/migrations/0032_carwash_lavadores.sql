-- 1.9.102: Carwash — lavadores (horario, asistencia, pago semanal, bonos, adelantos y descuentos)
-- · Lavadores: dias = días que trabaja (0 = domingo … 6 = sábado, separados por coma); entra = hora de entrada (HH:MM).
-- · LavMovs: tipo adelanto | descuento | pago; semana = lunes (primer día) de la semana; gastoId = gasto «Planilla» en la caja.
-- · Asistencia: una fila por lavador y día con la hora en que llegó (la marca el encargado).
create table if not exists public."Lavadores" (
  negocio_id text not null references public."Licencias"("id") on delete cascade,
  "id" text not null default '', "nombre" text not null default '', "telefono" text not null default '', "dias" text not null default '',
  "entra" text not null default '', "activo" boolean not null default false, "nota" text not null default '', "creado" text not null default '', "actualizado" text not null default '',
  _fila bigint generated always as identity, _creado_en timestamptz not null default now(), primary key (negocio_id, "id"));
create index if not exists "Lavadores_neg_fila" on public."Lavadores" (negocio_id, _fila);
alter table public."Lavadores" enable row level security;
revoke all on public."Lavadores" from anon, authenticated;
create table if not exists public."LavMovs" (
  negocio_id text not null references public."Licencias"("id") on delete cascade,
  "id" text not null default '', "lavadorId" text not null default '', "tipo" text not null default '', "monto" numeric not null default 0,
  "detalle" text not null default '', "semana" text not null default '', "gastoId" text not null default '', "usuarioId" text not null default '',
  "anulado" boolean not null default false, "creado" text not null default '',
  _fila bigint generated always as identity, _creado_en timestamptz not null default now(), primary key (negocio_id, "id"));
create index if not exists "LavMovs_neg_fila" on public."LavMovs" (negocio_id, _fila);
alter table public."LavMovs" enable row level security;
revoke all on public."LavMovs" from anon, authenticated;
create table if not exists public."Asistencia" (
  negocio_id text not null references public."Licencias"("id") on delete cascade,
  "id" text not null default '', "lavadorId" text not null default '', "dia" text not null default '', "hora" text not null default '',
  "usuarioId" text not null default '', "creado" text not null default '',
  _fila bigint generated always as identity, _creado_en timestamptz not null default now(), primary key (negocio_id, "id"));
create index if not exists "Asistencia_neg_fila" on public."Asistencia" (negocio_id, _fila);
alter table public."Asistencia" enable row level security;
revoke all on public."Asistencia" from anon, authenticated;
