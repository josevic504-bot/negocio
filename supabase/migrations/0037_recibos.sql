-- 1.9.117: Recibo (ingreso sin productos, sin ISV). Puede quedar disponible para pagar una factura del mismo cliente.
-- Ventas.recibo: '' venta normal · 'si' recibo · 'disp' recibo disponible para una factura
-- Ventas.usado: cuánto del recibo ya se usó para pagar facturas (los reportes cuentan total − usado)
-- Ventas."pagoRec": en la factura, JSON [{"id":recibo,"n":número,"m":monto}] con los recibos que la pagaron
alter table public."Ventas" add column if not exists recibo text not null default '';
alter table public."Ventas" add column if not exists usado numeric not null default 0;
alter table public."Ventas" add column if not exists "pagoRec" text not null default '';
notify pgrst, 'reload schema';
