-- Panel Molina › «Dónde lo usa» (2026-12-05): con qué abre el programa cada negocio (Play, APK, navegador, computadora), por equipo. Aplicada.
alter table public."Licencias" add column if not exists equipos text not null default '';
