// Batería: carwash · varios servicios por vehículo (1.9.98)
// Ejecutar: cd supabase/pruebas && node bateria-carwash-servicios.mjs
const R = Date; const FIJO = R.UTC(2026, 11, 1, 16, 40, 0); // martes 1 dic 2026, 10:40 a. m. en Honduras
class D extends R { constructor(...a) { if (a.length) super(...a); else super(FIJO); } static now() { return FIJO; } }
globalThis.Date = D;
const { api, db } = await import('./prueba.mjs');
db.push = q => (q.lista ? [] : true);
let pasadas = 0, fallidas = 0;
const ok = (n, c, det) => { if (c) { pasadas++; console.log('✓', n); } else { fallidas++; console.log('✗', n, det === undefined ? '' : JSON.stringify(det).slice(0, 400)); } return !!c; };
const sec = t => console.log('\n── ' + t + ' ──');
const HOY = '2026-12-01';
const it = o => JSON.parse(o.items || '[]');

const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Lavado Express', nombre: 'Marvin', giro: 'carwash', whatsapp: '53000001', pin: '1234' });
const tok = r.data.token, A = (a, d) => api(a, d, tok);
await A('cargarEjemplos', {});
const b = (await A('bootstrap', {})).data, neg = b.negocioId;
const P = n => b.productos.find(p => p.nombre === n);
const lav = P('Lavado y aspirado'), pul = P('Pulido y encerado'), aro = P('Aromatizante'), moto = P('Lavado de moto');
// Cajero
const rc = await A('guardarUsuario', { registro: { nombre: 'Caja Uno', usuario: '53000002', rol: 'cajero', activo: true }, clave: '5678' });
const lc = await api('login', { whatsapp: '53000002', pin: '5678' });
if (!lc.ok) console.log('· login cajero:', rc.error, lc.error);
const tokC = lc.ok ? lc.data.token : null, C = (a, d) => api(a, d, tokC);

sec('Recibir con varios servicios');
let o = await A('ordenGuardar', { registro: { cliente: 'Carlos', equipo: 'Ford Explorer', placa: 'HTR 7710', falla: '', lavador: 'Marvin', tipoVeh: 'Camioneta',
  items: [{ productoId: lav.id }, { productoId: pul.id }] } });
ok('se recibe con servicios', o.ok, o.error);
let L = o.ok ? it(o.data) : [];
ok('cada servicio toma el precio de camioneta (320 y 1200)', L.length === 2 && L[0].precio === 320 && L[1].precio === 1200 && L[0].variante === 'Tamaño: Camioneta', L);
ok('el total es la suma (1520)', o.data.presupuesto === 1520, o.data.presupuesto);
ok('sin indicaciones, el servicio se llena con los nombres', /Lavado y aspirado, Pulido y encerado/.test(o.data.falla), o.data.falla);
ok('cada línea guarda su lavador (vacío = el del carro) y su hora', L[0].hora === '2026-12-01T10:40' && L[0].lavador === '', L[0]);
const O1 = o.data;

sec('Agregar mientras está en el Patio');
let g = await A('ordenAgregar', { id: O1.id, items: [{ productoId: aro.id, lavador: 'Kevin' }] });
ok('se agrega un extra', g.ok && it(g.data).length === 3, g.error);
ok('el total sube a 1580', g.data.presupuesto === 1580, g.data.presupuesto);
ok('el extra guarda quién lo hizo', it(g.data)[2].lavador === 'Kevin');
g = await C('ordenAgregar', { id: O1.id, items: [{ productoId: lav.id, precio: 1 }] });
ok('un cajero no puede cambiar el precio (vale 320)', g.ok && it(g.data)[3].precio === 320, g.data && it(g.data)[3]);
// Quitar la última línea editando la orden
const sin = it(g.data).slice(0, 3);
g = await A('ordenGuardar', { registro: { id: O1.id, items: sin } });
ok('quitar una línea recalcula el total (1580)', g.ok && g.data.presupuesto === 1580 && it(g.data).length === 3, g.data && g.data.presupuesto);
ok('las líneas que quedan conservan su hora y lavador', it(g.data)[2].lavador === 'Kevin' && it(g.data)[0].hora === '2026-12-01T10:40');
g = await A('ordenAgregar', { id: O1.id, items: [{ productoId: 'NOEXISTE' }] });
ok('un servicio que no existe da error', !g.ok);
// Sedán y producto sin variantes
o = await A('ordenGuardar', { registro: { cliente: 'Ana', equipo: 'Yaris', falla: 'x', tipoVeh: 'Sedán', items: [{ productoId: lav.id }, { productoId: moto.id }] } });
ok('Sedán: 250; sin variantes: su precio normal (80)', o.ok && it(o.data)[0].precio === 250 && it(o.data)[1].precio === 80, o.data && it(o.data));
// Tipo que no coincide con ninguna variante: precio base
o = await A('ordenGuardar', { registro: { cliente: 'Luis', equipo: 'Bus', falla: 'x', tipoVeh: 'Rastra', items: [{ productoId: lav.id }] } });
ok('tipo que no coincide: precio base (250)', o.ok && it(o.data)[0].precio === 250, o.data && it(o.data));

sec('Cobrar: una línea por servicio');
const fin = it((await A('ordenes', {})).data.find(x => x.id === O1.id));
const stock0 = (db.T.Productos || []).find(p => p.id === aro.id).stock;
const v = await A('venta', { items: fin.map(x => ({ productoId: x.productoId, descripcion: x.nombre, cantidad: x.cantidad, precio: x.precio, variante: x.variante })), metodo: 'Efectivo', recibido: 2000, ordenId: O1.id, clave: 'cw-s-1' });
ok('se cobra la orden con sus líneas', v.ok && v.data.venta.total === 1580, v.error || v.data.venta.total);
ok('la venta tiene una línea por servicio', v.ok && v.data.detalle.length === 3, v.data && v.data.detalle.length);
ok('el aromatizante bajó su existencia al cobrar', (db.T.Productos || []).find(p => p.id === aro.id).stock === stock0 - 1);
g = await A('ordenAgregar', { id: O1.id, items: [{ productoId: aro.id }] });
ok('a una orden cobrada ya no se le agrega', !g.ok);

sec('Cita de la tienda: trae los servicios y su anticipo');
await A('guardar', { entidad: 'Config', registro: { tienda: 'si', tiendaAbre: '07:00', tiendaCierra: '17:00', tiendaDias: '0,1,2,3,4,5,6' } });
const tl = (await api('tiendaInfo', { negocio: neg })).data.productos;
const lavT = tl.find(p => p.nombre === 'Lavado y aspirado'), pulT = tl.find(p => p.nombre === 'Pulido y encerado');
const pd = await api('pedir', { negocio: neg, nombre: 'Daniela', telefono: '99887722', entrega: 'recoger', cita: HOY, hora: '12:00', vehiculo: 'Civic', placa: 'PDA-2210', pago: 'Efectivo', nota: '',
  items: [{ id: lavT.id, cantidad: 1, opcion: 'Tamaño: Sedán' }, { id: pulT.id, cantidad: 1, opcion: 'Tamaño: Sedán' }] });
ok('pedido con cita', pd.ok, pd.error);
const cf = await A('estadoPedido', { id: pd.data.id, estado: 'confirmado' });
const an = await A('anticipoPedido', { id: pd.data.id, monto: 100, metodo: 'Efectivo' });
ok('anticipo de L 100 en el pedido', an.ok, an.error);
o = await A('ordenGuardar', { registro: { cliente: 'Daniela', equipo: 'Civic', placa: 'pda 2210', falla: '' } });
ok('la orden se liga a la cita', o.ok && o.data.citaId === cf.data.citaId, o.data || o.error);
L = o.ok ? it(o.data) : [];
ok('trae los servicios del pedido con su precio (250 + 900)', L.length === 2 && L[0].precio === 250 && L[1].precio === 900 && L[0].variante === 'Tamaño: Sedán', L);
ok('trae el tipo de vehículo de la cita', o.data.tipoVeh === 'Sedán', o.data.tipoVeh);
ok('total 1150', o.data.presupuesto === 1150);
const ol = (await A('ordenes', {})).data.find(x => x.id === o.data.id);
ok('el Patio sabe del anticipo de la tienda (100)', ol.cita && ol.cita.anticipo === 100, ol.cita);
const v2 = await A('venta', { items: L.map(x => ({ productoId: x.productoId, descripcion: x.nombre, cantidad: 1, precio: x.precio, variante: x.variante })), metodo: 'Efectivo', recibido: 1050, ordenId: o.data.id, clave: 'cw-s-2' });
ok('al cobrar se descuenta el anticipo de la tienda (paga 1050)', v2.ok && v2.data.venta.anticipo === 100 && v2.data.venta.recibido === 1050, v2.error || v2.data.venta);
const pe = (db.T.Pedidos || []).find(x => x.id === pd.data.id);
ok('el pedido quedó entregado con la venta', pe.estado === 'entregado' && pe.ventaId === v2.data.venta.id);
ok('el anticipo ya no queda pendiente', (await A('ordenes', {})).data.find(x => x.id === o.data.id).cita.anticipo === 0);
const pfx = await A('ordenGuardar', { registro: { cliente: 'Hack', equipo: 'X', falla: 'x', tipoVeh: 'Sedán', items: [{ productoId: lav.id, precio: 1, _pedido: 1 }] } });
const pfxC = await C('ordenGuardar', { registro: { cliente: 'Hack', equipo: 'X', falla: 'x', tipoVeh: 'Sedán', items: [{ productoId: lav.id, precio: 1, _pedido: 1 }] } });
ok('un cajero no puede fingir el precio de un pedido', pfxC.ok && it(pfxC.data)[0].precio === 250, pfxC.data && it(pfxC.data));
ok('el administrador sí puede poner otro precio', pfx.ok && it(pfx.data)[0].precio === 1);

sec('Otros giros sin cambios');
const t = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Taller', nombre: 'Beto', giro: 'repuestos', whatsapp: '53000009', pin: '1234' });
const ot = await api('ordenGuardar', { registro: { cliente: 'Z', equipo: 'Moto', falla: 'Frenos', presupuesto: 500 } }, t.data.token);
ok('taller: la orden sigue con su precio escrito', ot.ok && ot.data.presupuesto === 500 && !ot.data.items, ot.data || ot.error);

console.log(`\n==== RESULTADO: ${pasadas} pasadas · ${fallidas} fallidas ====`);
process.exit(fallidas ? 1 : 0);
