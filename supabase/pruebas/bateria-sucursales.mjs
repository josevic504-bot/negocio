// Batería: sucursales (función en prueba «sucursales»)
// Ejecutar: cd supabase/pruebas && node bateria-sucursales.mjs
import { api, db } from './prueba.mjs';
let pasadas = 0, fallidas = 0;
const ok = (n, c, d) => { if (c) { pasadas++; console.log('✓ ' + n); } else { fallidas++; console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } return !!c; };

// ---------- Tarea 1: locales y usuarios asignados ----------
const r0 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Moto Repuestos Javi', nombre: 'Javier', giro: 'repuestos', whatsapp: '43000088', pin: '1234' });
const TOK = r0.data.token;
await api('cargarEjemplos', {}, TOK);
const NID = (await api('bootstrap', {}, TOK)).data.negocioId;
const lic = () => db.T.Licencias.find(l => l.id === NID);
const filas = t => (db.T[t] || []).filter(x => x.negocio_id === NID);

let r = await api('guardarSucursales', { lista: [{ nombre: 'Centro', activa: true }] }, TOK);
ok('sin la función: guardarSucursales se rechaza', !r.ok, r);
ok('sin la función: bootstrap no trae sucursales', !((await api('bootstrap', {}, TOK)).data.sucursales || []).length);

lic().beta = 'sucursales';
r = await api('guardarSucursales', { lista: [{ nombre: 'Sucursal Centro', activa: true }] }, TOK);
ok('crea S1', r.ok && r.data[0].id === 'P' && r.data[1].id === 'S1' && r.data[1].nombre === 'Sucursal Centro', r);
r = await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: true }, { nombre: 'Sucursal Norte', activa: true }], nomPrincipal: 'Casa matriz' }, TOK);
ok('agrega S2 y renombra la principal', r.ok && r.data.length === 3 && r.data[2].id === 'S2' && r.data[0].nombre === 'Casa matriz', r);
r = await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: true }, { id: 'S2', nombre: 'Sucursal Norte', activa: false }], nomPrincipal: 'Principal' }, TOK);
ok('desactivar S2 la saca de la lista', r.ok && r.data.length === 2, r);
r = await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: true }, { nombre: 'Otra', activa: true }] }, TOK);
ok('una nueva no reusa el id S2', r.ok && r.data[2] && r.data[2].id === 'S3', r);
await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: true }, { id: 'S3', nombre: 'Otra', activa: false }] }, TOK);
const b0 = (await api('bootstrap', {}, TOK)).data;
ok('bootstrap trae P y S1', (b0.sucursales || []).map(s => s.id).join(',') === 'P,S1', b0.sucursales);

r = await api('guardarUsuario', { registro: { nombre: 'Kevin', usuario: '99001122', rol: 'cajero', tienda: 'S1' }, clave: '5555' }, TOK);
ok('crea a Kevin', r.ok, r);
const kev = filas('Usuarios').find(u => u.nombre === 'Kevin');
ok('Kevin queda en S1', kev && kev.sucursal === 'S1', kev && kev.sucursal);
r = await api('guardarUsuario', { registro: { nombre: 'Ana', usuario: '99001133', rol: 'cajero', tienda: 'P' }, clave: '5555' }, TOK);
ok('Ana queda fija en la principal', r.ok && filas('Usuarios').find(u => u.nombre === 'Ana').sucursal === 'P', r);
const TK = (await api('login', { whatsapp: '99001122', pin: '5555' })).data.token;
r = await api('tiendas', {}, TK);
ok('Kevin solo ve su local', r.ok && r.data.tiendas.length === 1 && r.data.tiendas[0].id === 'S1' && r.data.tiendas[0].nombre === 'Sucursal Centro', r.data);
r = await api('tiendas', {}, TOK);
ok('el dueño ve P y S1', r.ok && r.data.tiendas.map(t => t.id).join(',') === 'P,S1', r.data);
await api('guardarUsuario', { registro: { nombre: 'Rosa', usuario: '99001144', rol: 'cajero' }, clave: '5555' }, TOK);
const TR = (await api('login', { whatsapp: '99001144', pin: '5555' })).data.token;
r = await api('tiendas', {}, TR);
ok('un cajero sin local asignado trabaja en la principal', r.ok && r.data.tiendas.length === 1 && r.data.tiendas[0].id === 'P', r.data);
r = await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'X', activa: true }] }, TK);
ok('Kevin no puede guardar sucursales', !r.ok);

// Con 2 giros no hay sucursales
const r2 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Dos Giros', nombre: 'Luis', giro: 'boutique', whatsapp: '43000099', pin: '1234' });
const T2 = r2.data.token, N2 = (await api('bootstrap', {}, T2)).data.negocioId;
db.T.Licencias.find(l => l.id === N2).giros = 'streaming'; db.T.Licencias.find(l => l.id === N2).beta = 'sucursales';
r = await api('guardarSucursales', { lista: [{ nombre: 'Centro', activa: true }] }, T2);
ok('con 2 giros no hay sucursales', !r.ok, r);

// ---------- Tarea 2: existencia por local ----------
const prod = () => filas('Productos').find(p => p.tipo === 'producto' && p.activo && p.stock >= 5 && !p.variantes && !p.lotes);
const P0 = Object.assign({}, prod()), PID = P0.id;
const es = () => filas('ExistSuc').find(x => x.id === 'S1|' + PID);
await db.aplicar({ ops: [{ t: 'ExistSuc', op: 'ins', n: NID, k: { id: 'S1|' + PID }, row: { id: 'S1|' + PID, productoId: PID, sucursal: 'S1', stock: 5, variantes: '', actualizado: '' } }] });
const stockP = () => filas('Productos').find(p => p.id === PID).stock;
const antesP = stockP();
let bk = (await api('bootstrap', {}, TK)).data;
ok('Kevin ve la existencia de S1 en bootstrap', bk.productos.find(p => p.id === PID).stock === 5, bk.productos.find(p => p.id === PID).stock);
const otro = bk.productos.find(p => p.tipo === 'producto' && p.id !== PID && p.activo);
ok('un producto sin fila en S1 sale con 0 para Kevin', otro && otro.stock === 0, otro && otro.stock);
r = await api('venta', { items: [{ productoId: PID, cantidad: 1, precio: P0.precio }], metodo: 'Efectivo', recibido: P0.precio }, TK);
ok('Kevin vende 1', r.ok, r);
ok('venta en S1 baja solo la existencia de S1', es().stock === 4 && stockP() === antesP, { s1: es().stock, p: stockP(), antesP });
const kx = filas('Inventario').filter(m => m.productoId === PID).slice(-1)[0];
ok('el kardex anota la sucursal', kx && kx.sucursal === 'S1' && kx.stock === 4, kx);
r = await api('venta', { items: [{ productoId: PID, cantidad: 1, precio: P0.precio }], metodo: 'Efectivo', recibido: P0.precio }, TOK);
ok('dueño en Todos vende de la principal', r.ok && stockP() === antesP - 1 && es().stock === 4, { p: stockP(), s1: es().stock });
r = await api('venta', { items: [{ productoId: PID, cantidad: 1, precio: P0.precio }], metodo: 'Efectivo', recibido: P0.precio, tienda: 'S1' }, TOK);
ok('el dueño en S1 vende de S1', r.ok && es().stock === 3 && stockP() === antesP - 1, { p: stockP(), s1: es().stock });
await api('guardarUsuario', { registro: { nombre: 'Marta', usuario: '99001155', rol: 'admin', tienda: 'S1' }, clave: '5555' }, TOK);
const TM = (await api('login', { whatsapp: '99001155', pin: '5555' })).data.token;
const pm = (await api('bootstrap', {}, TM)).data.productos.find(p => p.id === PID);
r = await api('guardar', { entidad: 'Productos', registro: Object.assign({}, pm, { precio: P0.precio + 5 }) }, TM);
ok('encargada de S1 edita el precio', r.ok && filas('Productos').find(p => p.id === PID).precio === P0.precio + 5, r);
ok('y no pisa la existencia de la principal', stockP() === antesP - 1 && es().stock === 3, { p: stockP(), s1: es().stock });
r = await api('ajusteStock', { id: PID, modo: 'conteo', cantidad: 10, motivo: 'Conteo' }, TM);
ok('ajuste en S1 deja la existencia de S1 en 10', r.ok && es().stock === 10 && stockP() === antesP - 1, { r, s1: es().stock, p: stockP() });
r = await api('inventario', {}, TOK);
const pi = r.ok && r.data.productos.find(p => p.id === PID);
ok('inventario en Todos trae porLocal', pi && pi.porLocal && pi.porLocal.P === antesP - 1 && pi.porLocal.S1 === 10, pi && pi.porLocal);
r = await api('inventario', {}, TM);
ok('inventario de la encargada de S1 trae su existencia y no porLocal', r.ok && r.data.productos.find(p => p.id === PID).stock === 10 && !r.data.productos.find(p => p.id === PID).porLocal);
lic().beta = '';
bk = (await api('bootstrap', {}, TOK)).data;
ok('apagar la función: el dueño ve la existencia de la principal', bk.productos.find(p => p.id === PID).stock === antesP - 1 && !(bk.sucursales || []).length);
ok('apagar la función conserva ExistSuc', es() && es().stock === 10);
lic().beta = 'sucursales';
bk = (await api('bootstrap', {}, TK)).data;
ok('al encender de nuevo Kevin ve lo mismo', bk.productos.find(p => p.id === PID).stock === 10);

// ---------- Tarea 3: clientes por local ----------
await db.aplicar({ ops: [{ t: 'Clientes', op: 'ins', n: NID, k: { id: 'CVIEJO1' }, row: { id: 'CVIEJO1', nombre: 'Cliente de antes', telefono: '9900-0001', activo: true, creado: '2026-11-01T10:00', sucursal: '' } }] });
const cliP = filas('Clientes').find(c => c.id === 'CVIEJO1');
ok('un cliente de antes (sin local) es de la principal', (await api('bootstrap', { tienda: 'P' }, TOK)).data.clientes.some(c => c.id === 'CVIEJO1'));
r = await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Cliente del dueño', telefono: '9911-0000', activo: true } }, TOK);
ok('un cliente creado por el dueño en Todos queda en la principal', r.ok && filas('Clientes').find(c => c.nombre === 'Cliente del dueño').sucursal === 'P');
r = await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Cliente de Kevin', telefono: '9911-2233', activo: true } }, TK);
ok('Kevin crea un cliente', r.ok, r);
const cliK = filas('Clientes').find(c => c.nombre === 'Cliente de Kevin');
ok('el cliente creado por Kevin queda en S1', cliK && cliK.sucursal === 'S1', cliK && cliK.sucursal);
bk = (await api('bootstrap', {}, TK)).data;
ok('Kevin solo ve los clientes de S1', bk.clientes.length === 1 && bk.clientes[0].id === cliK.id, bk.clientes.map(c => c.nombre));
let bd = (await api('bootstrap', {}, TOK)).data;
ok('el dueño en Todos ve todos', bd.clientes.some(c => c.id === cliK.id) && bd.clientes.some(c => c.id === cliP.id));
bd = (await api('bootstrap', { tienda: 'P' }, TOK)).data;
ok('el dueño en la principal ve solo los de la principal', !bd.clientes.some(c => c.id === cliK.id) && bd.clientes.some(c => c.id === cliP.id));
const TA = (await api('login', { whatsapp: '99001133', pin: '5555' })).data.token;
ok('Ana (principal) no ve los de S1', !(await api('bootstrap', {}, TA)).data.clientes.some(c => c.id === cliK.id));
r = await api('abono', { clienteId: cliP.id, monto: 10, metodo: 'Efectivo' }, TK);
ok('Kevin no puede cobrarle a un cliente de la principal por id', !r.ok, r);
r = await api('venta', { items: [{ productoId: PID, cantidad: 1, precio: 100 }], metodo: 'Crédito', clienteId: cliP.id }, TK);
ok('Kevin no puede venderle al crédito a un cliente de la principal', !r.ok, r.ok);
r = await api('venta', { items: [{ productoId: PID, cantidad: 1, precio: 300 }], metodo: 'Crédito', clienteId: cliK.id }, TK);
ok('Kevin le vende al crédito a su cliente', r.ok, r);
r = await api('venta', { items: [{ productoId: PID, cantidad: 1, precio: 200 }], metodo: 'Crédito', clienteId: cliP.id }, TOK);
ok('el dueño le vende al crédito a un cliente de la principal', r.ok, r);
r = await api('cuentas', {}, TM);
ok('las cuentas por cobrar de S1 solo traen a su cliente', r.ok && r.data.cobrar.length === 1 && r.data.cobrar[0].id === cliK.id, r.data && r.data.cobrar.map(c => c.nombre));
r = await api('clienteLocal', { id: cliP.id, local: 'S1' }, TK);
ok('Kevin no puede pasar clientes de local', !r.ok);
r = await api('clienteLocal', { id: cliP.id, local: 'S1' }, TOK);
ok('el dueño pasa un cliente a S1', r.ok && filas('Clientes').find(c => c.id === cliP.id).sucursal === 'S1', r);
r = await api('cuentas', {}, TM);
ok('su saldo se va con él a S1', r.ok && r.data.cobrar.some(c => c.id === cliP.id && c.total >= 199.99), r.data && r.data.cobrar);
r = await api('abono', { clienteId: cliP.id, monto: 10, metodo: 'Efectivo' }, TK);
ok('ahora Kevin sí le cobra', r.ok, r);

// ---------- Tarea 4: movimientos, caja y reportes por local ----------
const hoyL = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
const vS1 = () => filas('Ventas').filter(v => !v.anulada && v.fecha.slice(0, 10) === hoyL && v.sucursal === 'S1');
const vP = () => filas('Ventas').filter(v => !v.anulada && v.fecha.slice(0, 10) === hoyL && (v.sucursal || 'P') === 'P');
ok('las ventas de Kevin quedan en S1', vS1().length >= 2 && vS1().every(v => v.usuarioId === kev.id || v.usuarioId === filas('Usuarios').find(u => u.nombre === 'Javier').id));
ok('las ventas del dueño en Todos quedan en P', vP().length >= 1 && vP().every(v => v.sucursal === 'P'), vP().map(v => v.sucursal));
let ck = await api('caja', {}, TK);
const efS1 = vS1().filter(v => v.metodo === 'Efectivo').reduce((a, v) => a + v.recibido - v.cambio, 0);
ok('la caja de Kevin solo cuenta lo de S1', ck.ok && ck.data.tienda === 'S1' && Math.abs(ck.data.k.ventas - efS1) < 0.01, ck.data && { k: ck.data.k.ventas, efS1, t: ck.data.tienda });
let cd = await api('caja', {}, TOK);
ok('el dueño en Todos ve una caja por local', cd.ok && (cd.data.cajas || []).map(c => c.id).join(',') === 'P,S1', cd.data && cd.data.cajas);
const espS1 = ck.data.fondo + ck.data.k.ventas + ck.data.k.cobros - ck.data.k.gastos - ck.data.k.pagos - ck.data.k.compras;
const cajaPAntes = (await api('caja', { tienda: 'P' }, TOK)).data.k;
r = await api('cerrarCaja', { contado: Math.round(espS1 * 100) / 100 }, TK);
ok('Kevin cierra la caja de S1', r.ok && filas('Cierres').slice(-1)[0].sucursal === 'S1', r);
const cajaPDesp = (await api('caja', { tienda: 'P' }, TOK)).data.k;
ok('el cierre de S1 no toca la caja de P', cajaPDesp.ventas === cajaPAntes.ventas, { a: cajaPAntes.ventas, d: cajaPDesp.ventas });
let rp = await api('reporte', { desde: hoyL, hasta: hoyL, tienda: 'S1' }, TOK);
const totS1 = vS1().reduce((a, v) => a + v.total, 0), totP = vP().reduce((a, v) => a + v.total, 0);
ok('reporte del dueño en S1 trae solo S1', rp.ok && Math.abs(rp.data.kpi.ventas - totS1) < 0.01, rp.data && { k: rp.data.kpi.ventas, totS1 });
rp = await api('reporte', { desde: hoyL, hasta: hoyL }, TOK);
ok('reporte del dueño en Todos suma P+S1', rp.ok && Math.abs(rp.data.kpi.ventas - totS1 - totP) < 0.01, rp.data && { k: rp.data.kpi.ventas, totS1, totP });
rp = await api('reporte', { desde: hoyL, hasta: hoyL }, TM);
ok('reporte de la encargada de S1 trae solo S1', rp.ok && Math.abs(rp.data.kpi.ventas - totS1) < 0.01, rp.data && rp.data.kpi.ventas);
const s1Antes = es().stock, pAntesC = stockP();
r = await api('compra', { items: [{ productoId: PID, cantidad: 6, costo: P0.costo }], metodo: 'Efectivo' }, TM);
ok('una compra de la encargada de S1 sube la existencia de S1', r.ok && es().stock === s1Antes + 6 && stockP() === pAntesC, { r: r.ok || r.error, s1: es().stock, p: stockP() });
ok('la compra queda en S1', filas('Compras').slice(-1)[0].sucursal === 'S1');
r = await api('guardarGasto', { registro: { categoria: 'Otros', detalle: 'Agua', monto: 50, metodo: 'Efectivo', fechaGasto: hoyL } }, TK);
ok('un gasto de Kevin queda en S1', r.ok && filas('Gastos').slice(-1)[0].sucursal === 'S1', r);
r = await api('ordenGuardar', { registro: { cliente: 'Pedro', equipo: 'Moto CG150', falla: 'Frenos', items: [{ productoId: PID, cantidad: 1 }] } }, TK);
ok('Kevin abre una orden de taller con un repuesto', r.ok, r);

console.log(`\n${pasadas} pasadas, ${fallidas} fallidas`);
process.exit(fallidas ? 1 : 0);
