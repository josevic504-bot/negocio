-- 1.9.98: carwash · varios servicios por vehículo (lista de servicios del Patio y tipo de vehículo)
alter table public."Ordenes"
  add column if not exists items text not null default '',
  add column if not exists "tipoVeh" text not null default '';
