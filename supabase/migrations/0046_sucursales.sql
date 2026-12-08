-- 1.9.125: Sucursales (función en prueba «sucursales»). Un negocio de un solo giro puede tener sucursales:
-- · ExistSuc: existencia de cada sucursal (id = «S1|<producto>»). La de la principal sigue en Productos.stock.
-- · Traslados: envíos de la principal a una sucursal. items en JSON [{productoId, variante, nombre, cantidad, precio, recibido}];
--   estado camino | aceptado | parcial | anulado; total = lo aceptado (lo no aceptado regresa a la principal).
-- · AbonosSuc: abonos de una sucursal a la principal. estado pendiente | confirmado | rechazado; anulacion y confMs = marca en ms
--   del rechazo o de la confirmación (la caja los usa para saber cuándo salió o entró el efectivo).
-- · Clientes.sucursal: local del cliente (vacío = principal). Inventario.sucursal: local del movimiento (vacío = principal).
create table if not exists public."ExistSuc" (
  negocio_id text not null references public."Licencias"("id") on delete cascade,
  "id" text not null default '', "productoId" text not null default '', "sucursal" text not null default '', "stock" numeric not null default 0,
  "variantes" text not null default '', "actualizado" text not null default '',
  _fila bigint generated always as identity, _creado_en timestamptz not null default now(), primary key (negocio_id, "id"));
create index if not exists "ExistSuc_neg_fila" on public."ExistSuc" (negocio_id, _fila);
alter table public."ExistSuc" enable row level security;
revoke all on public."ExistSuc" from anon, authenticated;
create table if not exists public."Traslados" (
  negocio_id text not null references public."Licencias"("id") on delete cascade,
  "id" text not null default '', "numero" text not null default '', "fecha" text not null default '', "destino" text not null default '',
  "items" text not null default '', "total" numeric not null default 0, "estado" text not null default '', "nota" text not null default '',
  "notaRecibe" text not null default '', "usuarioId" text not null default '', "recibidoPor" text not null default '', "recibidoEl" text not null default '',
  "anulacion" text not null default '', "creado" text not null default '',
  _fila bigint generated always as identity, _creado_en timestamptz not null default now(), primary key (negocio_id, "id"));
create index if not exists "Traslados_neg_fila" on public."Traslados" (negocio_id, _fila);
alter table public."Traslados" enable row level security;
revoke all on public."Traslados" from anon, authenticated;
create table if not exists public."AbonosSuc" (
  negocio_id text not null references public."Licencias"("id") on delete cascade,
  "id" text not null default '', "fecha" text not null default '', "sucursal" text not null default '', "monto" numeric not null default 0,
  "metodo" text not null default '', "foto" text not null default '', "nota" text not null default '', "estado" text not null default '',
  "motivo" text not null default '', "usuarioId" text not null default '', "confirmadoPor" text not null default '', "confirmadoEl" text not null default '',
  "creado" text not null default '', "anulacion" text not null default '', "confMs" text not null default '',
  _fila bigint generated always as identity, _creado_en timestamptz not null default now(), primary key (negocio_id, "id"));
create index if not exists "AbonosSuc_neg_fila" on public."AbonosSuc" (negocio_id, _fila);
alter table public."AbonosSuc" enable row level security;
revoke all on public."AbonosSuc" from anon, authenticated;
alter table public."Clientes" add column if not exists "sucursal" text not null default '';
alter table public."Inventario" add column if not exists "sucursal" text not null default '';
notify pgrst, 'reload schema';
