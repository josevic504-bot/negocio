-- Historial de tareas automáticas (cron.job_run_details): antes solo se limpiaba la tarea tc-sitio (cada minuto).
-- Ahora la misma tarea diaria «tc-sitio-limpiar-registro» (10:23 UTC) limpia todas: se guardan 7 días de cada tarea
-- (para poder revisar fallas recientes) y 2 días de tc-sitio, que corre cada minuto.
select cron.alter_job(
  (select jobid from cron.job where jobname = 'tc-sitio-limpiar-registro'),
  command := $$delete from cron.job_run_details where end_time < now() - interval '7 days' or (jobid = (select jobid from cron.job where jobname = 'tc-sitio') and end_time < now() - interval '2 days')$$
);
-- Limpieza de una vez de lo acumulado
delete from cron.job_run_details where end_time < now() - interval '7 days';
