-- Copia de respaldo del servidor: la última pareja motor (servidor.js) + Codigo.gs que arrancó bien.
-- La función api la usa solo si GitHub no responde al arrancar. Una fila por archivo: 'motor' y 'codigo'.
create table if not exists public."ServidorCopia" (
  nombre text primary key,
  src text not null,
  huella text not null,
  actualizado timestamptz not null default now()
);
-- RLS activo y sin políticas: solo el servidor (service_role) la lee y la escribe; la clave pública no ve nada.
alter table public."ServidorCopia" enable row level security;
