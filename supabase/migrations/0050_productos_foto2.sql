-- 1.9.134: segunda foto del producto (Productos.foto2; vacío = solo la principal).
alter table public."Productos" add column if not exists "foto2" text not null default '';
notify pgrst, 'reload schema';
