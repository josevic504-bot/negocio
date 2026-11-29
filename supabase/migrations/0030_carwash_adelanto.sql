-- 1.9.97: carwash · adelantar citas cuando se libera un espacio
-- Agenda: duración y tipo de vehículo de la cita, su placa, la hora original y la invitación a pasar antes
alter table public."Agenda"
  add column if not exists dura text not null default '',
  add column if not exists "tipoVeh" text not null default '',
  add column if not exists placa text not null default '',
  add column if not exists "horaOrig" text not null default '',
  add column if not exists "horaNueva" text not null default '',
  add column if not exists adelanto text not null default '';

-- Ordenes: el vehículo del Patio que vino con cita
alter table public."Ordenes"
  add column if not exists "citaId" text not null default '';
