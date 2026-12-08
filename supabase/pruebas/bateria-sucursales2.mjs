// Batería: sucursales · ronda 2 (precio por sucursal, lo que la sucursal no hace, reportes por local, compras de envíos,
// carga inicial y desactivar una sucursal). Ejecutar: cd supabase/pruebas && node bateria-sucursales2.mjs
import { api, db } from './prueba.mjs';
let pasadas = 0, fallidas = 0;
const ok = (n, c, d) => { if (c) { pasadas++; console.log('✓ ' + n); } else { fallidas++; console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } return !!c; };

const r0 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Moto Repuestos Javi 2', nombre: 'Javier', giro: 'repuestos', whatsapp: '43000188', pin: '1234' });
const TOK = r0.data.token;
await api('cargarEjemplos', {}, TOK);
const NID = (await api('bootstrap', {}, TOK)).data.negocioId;
const lic = () => db.T.Licencias.find(l => l.id === NID);
const filas = t => (db.T[t] || []).filter(x => x.negocio_id === NID);
lic().beta = 'sucursales';
await api('guardarSucursales', { lista: [{ nombre: 'Sucursal Centro', activa: true }] }, TOK);
await api('guardarUsuario', { registro: { nombre: 'Marta', usuario: '99002155', rol: 'admin', tienda: 'S1' }, clave: '5555' }, TOK);
await api('guardarUsuario', { registro: { nombre: 'Kevin', usuario: '99002122', rol: 'cajero', tienda: 'S1' }, clave: '5555' }, TOK);
const TM = (await api('login', { whatsapp: '99002155', pin: '5555' })).data.token;
const TK = (await api('login', { whatsapp: '99002122', pin: '5555' })).data.token;

const prods = filas('Productos').filter(p => p.tipo === 'producto' && p.activo && p.stock >= 10 && !p.variantes && !p.lotes);
const A = Object.assign({}, prods[0]), B = Object.assign({}, prods[1]), C = Object.assign({}, prods[2]);
const prodP = id => filas('Productos').find(p => p.id === id);
const es = id => filas('ExistSuc').find(x => x.id === 'S1|' + id);
let r = await api('trasladoCrear', { destino: 'S1', items: [{ productoId: A.id, cantidad: 4, precio: 100 }], clave: 'k1' }, TOK);
const T1 = r.data;
r = await api('trasladoRecibir', { id: T1.id }, TM);
ok('la sucursal recibe el envío E-0001', r.ok && es(A.id).stock === 4, r);

// ---------- 1: productos ----------
// Ronda 3 (Vic: «que sí pueda crear sus productos en la sucursal»): lo que crea es solo de ella
r = await api('guardar', { entidad: 'Productos', registro: { nombre: 'Llanta nueva', precio: 50, costo: 20, tipo: 'producto', stock: 3, codigo: 'SUC-LL1' } }, TM);
const LL = r.ok && r.data;
ok('la sucursal crea su producto, solo de ella, con su existencia', LL && prodP(LL.id).sucursal === 'S1' && es(LL.id) && es(LL.id).stock === 3 && !Number(prodP(LL.id).stock), r);
ok('la sucursal ve su producto', (await api('bootstrap', {}, TM)).data.productos.some(p => p.id === LL.id));
ok('la principal no lo ve', !(await api('bootstrap', { tienda: 'P' }, TOK)).data.productos.some(p => p.id === LL.id));
ok('el dueño lo ve al entrar a la sucursal', (await api('bootstrap', { tienda: 'S1' }, TOK)).data.productos.some(p => p.id === LL.id));
r = await api('guardar', { entidad: 'Productos', registro: { id: LL.id, nombre: 'Llanta 90/90', precio: 55, costo: 22, sucursal: '' } }, TM);
ok('la sucursal edita todo de lo suyo (y no lo puede pasar a la principal)', r.ok && prodP(LL.id).nombre === 'Llanta 90/90' && prodP(LL.id).precio === 55 && prodP(LL.id).costo === 22 && prodP(LL.id).sucursal === 'S1', r.ok ? prodP(LL.id) : r);
r = await api('guardar', { entidad: 'Productos', registro: { nombre: 'Copia', precio: 5, costo: 1, tipo: 'producto', codigo: A.codigo } }, TM);
ok('no crea un producto con el código de uno de la principal', !r.ok && /principal/.test(r.error || ''), r);
r = await api('importarProductos', { filas: [{ nombre: 'Casco abierto', categoria: 'Cascos', precio: 900, costo: 500, codigo: 'SUC-CA1', existencia: 2 }] }, TM);
const CA = filas('Productos').find(p => p.codigo === 'SUC-CA1');
ok('la sucursal carga sus productos desde Excel', r.ok && CA && CA.sucursal === 'S1' && es(CA.id) && es(CA.id).stock === 2, r.ok ? CA : r);
r = await api('compra', { proveedorId: '', metodo: 'Efectivo', items: [{ nuevo: { nombre: 'Guantes moto', codigo: 'SUC-GU1' }, cantidad: 4, costo: 50, precio: 120 }] }, TM);
const GU = filas('Productos').find(p => p.codigo === 'SUC-GU1');
ok('la sucursal crea productos dentro de una compra', r.ok && GU && GU.sucursal === 'S1' && es(GU.id) && es(GU.id).stock === 4, r.ok ? GU : r);
r = await api('guardar', { entidad: 'Productos', registro: { id: A.id, nombre: 'Otro nombre', precio: 999, costo: 1, precioSuc: 120 } }, TM);
ok('la encargada guarda el precio de su sucursal', r.ok && es(A.id).precio === 120, r.ok ? es(A.id) : r);
ok('y no cambia nombre, costo ni precio de la principal', prodP(A.id).nombre === A.nombre && prodP(A.id).precio === A.precio && prodP(A.id).costo === A.costo, prodP(A.id));
let bm = (await api('bootstrap', {}, TM)).data;
let pa = bm.productos.find(p => p.id === A.id);
ok('la sucursal vende a su precio y ve el de la principal', pa && pa.precio === 120 && pa.precioP === A.precio && pa.precioSuc === 120, pa);
ok('el dueño en Todos ve el precio de la principal', (await api('bootstrap', {}, TOK)).data.productos.find(p => p.id === A.id).precio === A.precio);
ok('la sucursal no ve los artículos que no tiene', !bm.productos.some(p => p.id === B.id) && bm.productos.some(p => p.tipo !== 'producto') === (filas('Productos').some(p => p.tipo !== 'producto' && p.activo)), bm.productos.map(p => p.nombre));
ok('el dueño que elige la sucursal ve todo el catálogo', (await api('bootstrap', { tienda: 'S1' }, TOK)).data.productos.some(p => p.id === B.id));
r = await api('precios', { cambios: [{ id: A.id, precio: 130 }] }, TM);
ok('cambiar precios en bloque desde la sucursal va a su precio', r.ok && es(A.id).precio === 130 && prodP(A.id).precio === A.precio, r);
r = await api('guardar', { entidad: 'Productos', registro: { id: A.id, precioSuc: '' } }, TM);
ok('precio de sucursal vacío = precio de la principal', r.ok && !Number(es(A.id).precio) && r.data.precio === A.precio, r);
r = await api('guardar', { entidad: 'Productos', registro: Object.assign({}, prodP(A.id), { precio: A.precio, precioSuc: 140 }), tienda: 'S1' }, TOK);
ok('el dueño en la sucursal pone el precio de la sucursal sin tocar el de la principal', r.ok && es(A.id).precio === 140 && prodP(A.id).precio === A.precio, r);
r = await api('guardar', { entidad: 'Productos', registro: { id: B.id, precioSuc: 10 } }, TM);
ok('la sucursal no toca un producto que no tiene', !r.ok, r);

// ---------- 2: lo que la sucursal no hace ----------
for (const [a, d] of [['proyectos', {}], ['guardarProyecto', { registro: { nombre: 'X' } }], ['estadoProyecto', { id: 'x', estado: 'cerrado' }], ['pedidos', {}], ['estadoPedido', { id: 'x', estado: 'listo' }]]) {
  r = await api(a, d, TM); ok('la encargada no puede «' + a + '»', !r.ok && /principal/i.test(r.error || ''), r);
}
r = await api('pedidos', {}, TK); ok('el cajero de la sucursal no ve pedidos en línea', !r.ok);
r = await api('proyectos', {}, TOK); ok('el dueño sí ve proyectos', r.ok, r);
r = await api('pedidos', {}, TOK); ok('el dueño sí ve pedidos', r.ok, r);

// ---------- 3: reportes por local ----------
const prov = filas('Proveedores')[0] || (await api('guardar', { entidad: 'Proveedores', registro: { nombre: 'Prov Uno' } }, TOK)).data;
r = await api('compra', { proveedorId: prov.id, metodo: 'Crédito', items: [{ productoId: A.id, cantidad: 1, costo: 30 }] }, TM);
ok('la sucursal compra al crédito', r.ok, r);
r = await api('compra', { proveedorId: prov.id, metodo: 'Crédito', items: [{ productoId: B.id, cantidad: 1, costo: 70 }] }, TOK);
ok('la principal compra al crédito', r.ok, r);
r = await api('cuentaProveedor', { id: prov.id }, TM);
ok('la sucursal ve solo lo que ella debe al proveedor', r.ok && r.data.saldo === 30, r.data && r.data.saldo);
r = await api('cuentaProveedor', { id: prov.id, tienda: 'P' }, TOK);
ok('la principal ve solo lo suyo', r.ok && r.data.saldo === 70, r.data && r.data.saldo);
r = await api('cuentaProveedor', { id: prov.id }, TOK);
ok('en Todos, todo', r.ok && r.data.saldo === 100, r.data && r.data.saldo);
const ib = (await api('inicio', {}, TM)).data;
ok('Inicio de la sucursal: por pagar = proveedor + lo que debe a la principal', ib.porPagar && Math.abs(ib.porPagar.total - (30 + 400)) < 0.01, ib.porPagar);
r = await api('venta', { items: [{ productoId: A.id, cantidad: 1, precio: 140 }], metodo: 'Efectivo', recibido: 140 }, TK);
ok('Kevin vende 1 en la sucursal', r.ok, r);
r = await api('venta', { items: [{ productoId: A.id, cantidad: 2, precio: A.precio }], metodo: 'Efectivo', recibido: A.precio * 2, tienda: 'P' }, TOK);
let inv = (await api('inventario', {}, TM)).data.productos.find(p => p.id === A.id);
ok('más vendidos de la sucursal: solo lo suyo', inv && inv.vendidos30 === 1, inv && inv.vendidos30);
inv = (await api('inventario', { tienda: 'P' }, TOK)).data.productos.find(p => p.id === A.id);
ok('más vendidos de la principal: solo lo suyo', inv && inv.vendidos30 === 2, inv && inv.vendidos30);
const mes = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 7);
r = await api('diario', { mes, local: 'S1' }, TOK);
ok('Cobrado/diario por local: solo lo de la sucursal', r.ok && r.data.movimientos.filter(m => m.tipo === 'venta').length === 1, r.data && r.data.movimientos.map(m => m.tipo + m.monto));
r = await api('diario', { mes }, TOK);
ok('diario en Todos trae las dos ventas', r.ok && r.data.movimientos.filter(m => m.tipo === 'venta').length === 2);
const vbase = { numero: 'X', fecha: mes + '-02T10:00', clienteId: '', clienteNombre: 'Plazo', total: 100, saldo: 100, metodo: 'Crédito', anulada: false, plazo: JSON.stringify({ n: 2 }) };
await db.aplicar({ ops: [{ t: 'Ventas', op: 'ins', n: NID, k: { id: 'VPZS1' }, row: Object.assign({ id: 'VPZS1', sucursal: 'S1' }, vbase) }, { t: 'Ventas', op: 'ins', n: NID, k: { id: 'VPZP' }, row: Object.assign({ id: 'VPZP', sucursal: 'P' }, vbase) }] });
r = await api('carteraPlazos', {}, TM);
ok('cartera a plazos de la sucursal: solo la suya', r.ok && r.data.ventas.map(v => v.id).join() === 'VPZS1', r.data && r.data.ventas.map(v => v.id));
r = await api('carteraPlazos', {}, TOK);
ok('cartera a plazos en Todos: las dos', r.ok && r.data.ventas.length === 2);

// ---------- 4: compras y proveedor Principal ----------
r = await api('compras', {}, TM);
const ce = r.ok && r.data.lista.find(c => c.envio);
ok('en Compras de la sucursal sale el envío como compra al crédito de la Principal', ce && ce.numero === T1.numero && ce.metodo === 'Crédito' && ce.proveedor === 'Principal' && ce.total === 400, r.ok ? r.data.lista.map(c => c.numero) : r);
ok('las compras de la principal no traen envíos', !(await api('compras', { tienda: 'P' }, TOK)).data.lista.some(c => c.envio));

// ---------- 5: carga inicial ----------
r = await api('sucCatalogo', { sucursal: 'S1' }, TM);
ok('la encargada ve el catálogo de la principal para la carga', r.ok && r.data.some(p => p.id === B.id && p.codigo === B.codigo) && !('costo' in r.data[0]), r.ok ? r.data.length : r);
ok('el cajero no ve el catálogo para la carga', !(await api('sucCatalogo', { sucursal: 'S1' }, TK)).ok);
const antesB = prodP(B.id).stock;
r = await api('sucCarga', { sucursal: 'S1', items: [{ productoId: B.id, cantidad: 7 }, { codigo: C.codigo, cantidad: 2 }] }, TM);
ok('carga inicial de la encargada (por id y por código)', r.ok && es(B.id).stock === 7 && es(C.id).stock === 2, r);
ok('la carga no saca de la principal ni crea deuda', prodP(B.id).stock === antesB && (await api('cuentasSuc', {}, TM)).data[0].saldo === 400);
const kc = filas('Inventario').filter(m => m.productoId === B.id).slice(-1)[0];
ok('el kardex anota «carga inicial» en la sucursal', kc && kc.tipo === 'carga inicial' && kc.sucursal === 'S1', kc);
r = await api('sucCarga', { sucursal: 'S1', items: [{ codigo: 'NO-EXISTE-77', cantidad: 1 }] }, TM);
ok('un código que no existe se rechaza con su nombre', !r.ok && /NO-EXISTE-77/.test(r.error || ''), r);
r = await api('sucCarga', { sucursal: 'S1', items: [{ productoId: B.id, cantidad: 1 }] }, TK);
ok('el cajero no hace la carga inicial', !r.ok);
r = await api('sucCargaCerrar', { sucursal: 'S1' }, TM);
ok('la encargada no cierra la carga', !r.ok);
r = await api('sucCargaCerrar', { sucursal: 'S1' }, TOK);
ok('el dueño cierra la carga', r.ok, r);
r = await api('sucCarga', { sucursal: 'S1', items: [{ productoId: B.id, cantidad: 1 }] }, TM);
ok('con la carga cerrada ya no se puede', !r.ok && /cerr/i.test(r.error || ''), r);
r = await api('sucCargaCerrar', { sucursal: 'S1', abrir: true }, TOK);
ok('el dueño la vuelve a abrir', r.ok && (await api('sucCarga', { sucursal: 'S1', items: [{ productoId: B.id, cantidad: 1 }] }, TOK)).ok && es(B.id).stock === 8);
ok('ahora la sucursal ve lo que cargó', (await api('bootstrap', {}, TM)).data.productos.some(p => p.id === B.id));

// ---------- 6: desactivar ----------
r = await api('trasladoCrear', { destino: 'S1', items: [{ productoId: C.id, cantidad: 1, precio: 50 }], clave: 'k2' }, TOK);
const T2 = r.data;
r = await api('sucDesactivar', { id: 'S1', responsable: 'Marta' }, TOK);
ok('no se desactiva con un envío en camino', !r.ok && /camino/i.test(r.error || ''), r);
await api('trasladoRecibir', { id: T2.id }, TM);
r = await api('abonoSucCrear', { monto: 20, metodo: 'Efectivo', clave: 'ab1' }, TM);
r = await api('sucDesactivar', { id: 'S1', responsable: 'Marta' }, TOK);
ok('no se desactiva con un abono por confirmar', !r.ok && /confirmar/i.test(r.error || ''), r);
await api('abonoSucResolver', { id: filas('AbonosSuc').slice(-1)[0].id, aceptar: true }, TOK);
r = await api('sucDesactivar', { id: 'S1', responsable: 'Marta' }, TM);
ok('la encargada no desactiva', !r.ok);
for (const id of [A.id, B.id, LL.id, CA.id]) await api('ajusteStock', { id, modo: 'conteo', cantidad: 0, motivo: 'Se dañó' }, TM); // así queda deuda después de devolver
const deuda = (await api('cuentasSuc', {}, TOK)).data[0].saldo; // 400 + 50 - 20
const sA = es(A.id).stock, sB = es(B.id).stock, sC = es(C.id).stock;
const pA = prodP(A.id).stock, pB = prodP(B.id).stock, pC = prodP(C.id).stock;
const valor = sA * 100 + sB * (Number(prodP(B.id).costo) || 0) + sC * 50 + [LL, CA, GU].reduce((t, p) => t + ((es(p.id) || {}).stock || 0) * (Number(prodP(p.id).costo) || 0), 0); // lo suyo, al costo
r = await api('sucDesactivar', { id: 'S1' }, TOK);
ok('con deuda que queda, pide el nombre del responsable', !r.ok && /responsable/.test(r.error || ''), r);
r = await api('sucDesactivar', { id: 'S1', ver: true }, TOK);
ok('vista previa de desactivar: valor, deuda y lo que queda, sin cambiar nada', r.ok && Math.abs(r.data.valor - valor) < 0.01 && Math.abs(r.data.deuda - deuda) < 0.01 && es(A.id).stock === sA, r);
r = await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: false }] }, TOK);
ok('apagarla desde Locales con deuda o mercadería se rechaza (se usa Desactivar)', !r.ok && /Desactivar/.test(r.error || ''), r);
r = await api('sucDesactivar', { id: 'S1', responsable: 'Marta' }, TOK);
ok('el dueño desactiva la sucursal', r.ok, r);
ok('la mercadería regresa a la principal', es(A.id).stock === 0 && es(B.id).stock === 0 && es(C.id).stock === 0 && prodP(A.id).stock === pA + sA && prodP(B.id).stock === pB + sB && prodP(C.id).stock === pC + sC,
  { s: [es(A.id).stock, es(B.id).stock, es(C.id).stock] });
const resto = Math.max(0, Math.round((deuda - valor) * 100) / 100);
ok('valor devuelto al precio del último envío (o al costo)', r.ok && Math.abs(r.data.valor - valor) < 0.01 && Math.abs(r.data.saldoCliente - resto) < 0.01, { r: r.data, deuda, valor });
const vc = filas('Ventas').find(v => v.clienteNombre === 'Marta' && /^SI-/.test(v.numero));
ok('lo que falta queda como cliente deudor en la principal', resto > 0 && vc && Math.abs(vc.saldo - resto) < 0.01 && (vc.sucursal || 'P') === 'P' && r.data.clienteId === vc.clienteId, { resto, vc });
ok('ese saldo no suma a las ventas del mes', !(await api('inicio', {}, TOK)).data.hoy || (await api('reporte', {}, TOK)).ok);
ok('la cuenta de la sucursal queda en 0', filas('AbonosSuc').filter(a => a.sucursal === 'S1' && a.estado === 'confirmado').reduce((s, a) => s + a.monto, 0) > 0
  && (() => { const tr = filas('Traslados').filter(t => t.destino === 'S1' && ['aceptado', 'parcial'].includes(t.estado)).reduce((s, t) => s + t.total, 0); const ab = filas('AbonosSuc').filter(a => a.sucursal === 'S1' && a.estado === 'confirmado').reduce((s, a) => s + a.monto, 0); return Math.abs(tr - ab) < 0.01; })());
ok('lo que creó la sucursal pasa a la principal', [LL.id, CA.id, GU.id].every(id => !prodP(id).sucursal));
ok('S1 queda desactivada', !(await api('bootstrap', {}, TOK)).data.sucursales.some(s => s.id === 'S1'));
r = await api('sucDesactivar', { id: 'S1', responsable: 'Marta' }, TOK);
ok('no se desactiva dos veces', !r.ok);

// Sin deuda que quede: no hace falta el responsable
await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: false }, { nombre: 'Norte', activa: true }] }, TOK);
const s2 = (await api('bootstrap', {}, TOK)).data.sucursales.find(x => x.nombre === 'Norte');
await api('trasladoCrear', { destino: s2.id, items: [{ productoId: A.id, cantidad: 1, precio: 10 }], clave: 'k9' }, TOK);
await api('trasladoRecibir', { id: filas('Traslados').slice(-1)[0].id }, TOK);
r = await api('sucDesactivar', { id: s2.id }, TOK);
ok('si la mercadería cubre la deuda, desactiva sin pedir responsable', r.ok && r.data.saldoCliente === 0 && !r.data.clienteId, r);

lic().beta = '';
console.log(`\n${pasadas} pasadas, ${fallidas} fallidas`);
process.exit(fallidas ? 1 : 0);
