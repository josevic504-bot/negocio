-- 1.9.127: los productos que crea una sucursal son solo de ella (Productos.sucursal = 'S1'…; vacío = de la principal / comunes).
alter table public."Productos" add column if not exists "sucursal" text not null default '';
notify pgrst, 'reload schema';
