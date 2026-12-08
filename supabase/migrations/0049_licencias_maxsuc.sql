-- 1.9.129: cuántas sucursales puede tener cada negocio (lo decide Molina desde el Panel). Sin decidir = 1.
alter table public."Licencias" add column if not exists "maxSuc" integer not null default 1;
notify pgrst, 'reload schema';
