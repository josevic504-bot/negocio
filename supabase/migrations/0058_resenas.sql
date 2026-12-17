-- 1.9.153: Reseñas de compradores (función en prueba «resenas»), una por venta o pedido. Salen en Tiendas Catrachas.
-- estado: pedida (el negocio mandó el enlace y falta que el cliente opine) | visible | oculta (la quitó Vic desde el Panel).
create table if not exists public."Resenas" (
  negocio_id text not null references public."Licencias"("id") on delete cascade,
  "id" text not null default '', "clave" text not null default '', "ventaId" text not null default '', "pedidoId" text not null default '',
  "pedida" text not null default '', "fecha" text not null default '', "estrellas" numeric not null default 0, "texto" text not null default '',
  "nombre" text not null default '', "respuesta" text not null default '', "respondida" text not null default '', "estado" text not null default '',
  "reporte" text not null default '', "usuarioId" text not null default '',
  _fila bigint generated always as identity, _creado_en timestamptz not null default now(), primary key (negocio_id, "id"));
create index if not exists "Resenas_neg_fila" on public."Resenas" (negocio_id, _fila);
alter table public."Resenas" enable row level security;
revoke all on public."Resenas" from anon, authenticated;
notify pgrst, 'reload schema';
