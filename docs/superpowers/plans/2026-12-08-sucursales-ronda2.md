# Sucursales · ronda 2 (1.9.126)

Vic aprobó la vista previa (h0-h2 y el ícono) con «Procexe» y agregó: «que permita hacer la primera carga de inventario manual o de otra forma».

## Decisiones de Vic
- Desactivar una sucursal: su mercadería regresa a la principal y baja la deuda; lo que falte queda como cliente deudor a nombre del responsable que escoja el dueño.
- La sucursal cambia precio solo en su sucursal.
- Reportes por local: Cobrado, cartera a plazos, más vendidos (30 días), cuentas por pagar.
- La sucursal no hace cosas de la principal (proyectos), no ve los artículos de la principal, no crea productos, no tiene pedidos ni tienda en línea.
- Al dueño se le quita la tarjeta Sucursales de Inicio (la sucursal conserva su aviso de envíos).
- Al enviar: escanear código de barras.
- Proveedores de la sucursal: «Principal (casa matriz)» con su saldo y botón Pagar (abono por confirmar).
- Compras de la sucursal: cada envío aceptado sale como compra al crédito de «Principal».
- Carga inicial de inventario de la sucursal: a mano (buscar o escanear) o desde Excel (código y cantidad).

## Reglas mías (Vic puede corregirlas)
- «Usuario de sucursal» = usuario con local fijo S… El dueño que elige ver una sucursal sigue viendo todo el catálogo.
- Precio de sucursal: columna ExistSuc.precio. Vacío = precio de la principal. Las opciones (variantes) usan el precio de la principal.
- La carga inicial NO crea deuda ni saca existencia de la principal: es mercadería que ya estaba en la sucursal. Queda en el kardex como «carga inicial». La puede hacer el dueño o el encargado de esa sucursal mientras la carga esté abierta; el dueño la cierra (y la puede reabrir). Códigos que no existen en el catálogo se rechazan con su lista (la sucursal no crea productos).
- Desactivar: exige que no haya envíos en camino ni abonos por confirmar. Lo que regresa se valora al precio del último envío de cada producto (si nunca se envió, al costo). Si la mercadería vale más que la deuda, la deuda queda en 0 (no hay saldo a favor). El cliente deudor queda en la principal; su deuda es una venta al crédito «Saldo de la sucursal X» que no suma a las ventas del mes (marcada como saldo inicial).
- Los productos visibles para la sucursal: los que tienen fila en ExistSuc (los que recibió o cargó) y los servicios.

## Tareas (TDD, batería nueva bateria-sucursales2.mjs)
1. Servidor: sucursal no crea productos ni importa; precio de sucursal (guardar y precios); productos visibles solo los suyos.
2. Servidor: bloquear proyectos y pedidos en línea al usuario de sucursal.
3. Servidor: reportes por local (diario con local, carteraPlazos, vendidos30, saldos de proveedores).
4. Servidor: compras virtuales de la sucursal y proveedor Principal (lista de envíos aceptados como compras; cuentaSuc ya existe).
5. Servidor: carga inicial (sucCarga, sucCargaCerrar) con migración ExistSuc.precio + Config sucursales.carga.
6. Servidor: desactivar sucursal (sucDesactivar).
7. App: menú, productos, precio de sucursal, escanear, proveedor Principal, compras, reportes, Inicio del dueño, carga inicial, desactivar, ícono. Capturas.
