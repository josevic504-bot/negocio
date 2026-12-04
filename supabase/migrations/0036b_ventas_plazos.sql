-- 1.9.115: columnas de ventas a plazos. Se aplicó tarde (2026-12-03 ~23:55 UTC) tras el error 42703 «column "plazo" of relation "Ventas" does not exist».
alter table public."Ventas" add column if not exists "interes" numeric default 0, add column if not exists "plazo" text default '';
alter table public."Clientes" add column if not exists "dni" text default '', add column if not exists "trabajo" text default '', add column if not exists "referencias" text default '', add column if not exists "aval" text default '';
notify pgrst, 'reload schema';
