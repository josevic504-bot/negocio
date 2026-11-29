-- 1.9.104: Lavadores — pago parcial y saldo que pasa a la semana siguiente.
-- LavMovs.tipo ahora también puede ser «saldo» (monto + se le quedó debiendo, − él quedó debiendo); origen = id del pago que lo generó.
alter table public."LavMovs" add column if not exists origen text not null default '';
