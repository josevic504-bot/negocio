-- Encuesta de satisfacción (2026-12-05): respuestas y aplazos de cada negocio. Aplicada.
alter table public."Licencias" add column if not exists encuesta text not null default '';
