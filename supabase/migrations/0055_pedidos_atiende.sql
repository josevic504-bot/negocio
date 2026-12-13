-- 1.9.139: salón · el cliente aparta su cita en la tienda en línea y puede escoger con quién se atiende
alter table public."Pedidos"
  add column if not exists atiende text not null default '';
