-- 1.9.140: salón · cuánto dura cada servicio y cuánto dura la cita apartada en la tienda
alter table public."Productos"
  add column if not exists dura text not null default '';
alter table public."Pedidos"
  add column if not exists dura text not null default '';
