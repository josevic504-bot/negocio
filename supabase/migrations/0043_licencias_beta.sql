-- Funciones en prueba (2026-12-05): claves encendidas solo para este negocio; las publicadas para todos van en Propiedades.BETA_TODOS. Aplicada.
alter table public."Licencias" add column if not exists beta text not null default '';
