-- Respaldo por correo cada quincena (1.9.122): el administrador lo enciende en Ajustes con su correo confirmado.
-- · Licencias.respCorreo: correo confirmado (vacío = apagado). Licencias.respUltimo: inicio de la quincena ya enviada.
-- · pg_cron negocio-respaldo-correo: días 1 y 15, 09:00–11:55 UTC (3–5:55 a. m. Honduras), cada 5 min; cada vuelta atiende 2 negocios.
alter table public."Licencias" add column if not exists "respCorreo" text not null default '';
alter table public."Licencias" add column if not exists "respUltimo" text not null default '';
select cron.schedule('negocio-respaldo-correo', '*/5 9-11 1,15 * *', $$select public.api_tarea('respaldoCorreoDia')$$);
