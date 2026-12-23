-- 2026-12-22: cuántas fotos puede llevar cada producto (1 a 6). Lo decide Molina desde el Panel (ficha › «Su negocio»).
-- Los negocios que ya existen quedan con 2 (lo que tenían); los nuevos empiezan con 1.
alter table public."Licencias" add column if not exists "maxFotos" integer not null default 2;
alter table public."Licencias" alter column "maxFotos" set default 1;
-- De la 3.ª foto en adelante, separadas por «|» (foto y foto2 siguen igual)
alter table public."Productos" add column if not exists "fotosMas" text not null default '';
notify pgrst, 'reload schema';
