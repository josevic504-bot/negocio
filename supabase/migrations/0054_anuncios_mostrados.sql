-- 2026-12-12: mensaje flotante de los mensajes del Panel. Negocios a los que ya les apareció el mensaje en pantalla
-- (aunque todavía no hayan tocado «Entendido»); el Panel lo muestra como «Le apareció».
alter table public."Anuncios" add column if not exists "mostrados" text not null default '';
notify pgrst, 'reload schema';
