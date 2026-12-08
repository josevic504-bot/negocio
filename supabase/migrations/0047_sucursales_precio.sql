-- 1.9.126: Sucursales ronda 2. ExistSuc.precio = precio de venta del producto en esa sucursal (0 = el de la principal).
alter table public."ExistSuc" add column if not exists "precio" numeric not null default 0;
notify pgrst, 'reload schema';
