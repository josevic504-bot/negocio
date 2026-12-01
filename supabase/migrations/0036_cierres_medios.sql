-- 1.9.108: cierre de caja con lo recibido en tarjeta, transferencias y otros medios.
-- Cierres.medios guarda un JSON en texto: {"tarjeta":{"s":sistema,"r":recibido|null},"transferencia":{...},"otros":[{"d":detalle,"m":monto}]}
alter table public."Cierres" add column if not exists medios text not null default '';
