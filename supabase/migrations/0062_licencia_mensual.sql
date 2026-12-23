-- 2026-12-22: licencia mensual por cliente (Panel › ficha › «Forma de pago»). Vacío = pago único, como hasta ahora.
-- JSON: m monto, g días de gracia, dia día de cobro, desde, hasta (pagado hasta), q cobro pendiente en CuotasLic, n meses pagados.
alter table public."Licencias" add column if not exists "mensual" text not null default '';
notify pgrst, 'reload schema';
