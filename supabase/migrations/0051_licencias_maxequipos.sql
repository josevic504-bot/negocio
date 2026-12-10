-- 2026-12-10: cuántos equipos (teléfonos o computadoras) puede tener abiertos a la vez cada negocio. Lo decide Molina desde el
-- Panel (ficha › «Dónde lo usa»). Por defecto 2; Motorrepuestos y taller javy (NMX836WWKJV) empieza con 4, los que usa hoy.
alter table public."Licencias" add column if not exists "maxEquipos" integer not null default 2;
update public."Licencias" set "maxEquipos" = 4 where id = 'NMX836WWKJV';
notify pgrst, 'reload schema';
