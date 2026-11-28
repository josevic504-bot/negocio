-- Modo sin internet: la clave del cobro queda guardada en la venta para que una venta hecha sin señal
-- y reenviada días después no se registre dos veces (la caché solo dura horas)
alter table public."Ventas"
  add column if not exists clave text not null default '';
