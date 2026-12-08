// Batería: hallazgos de la revisión final de Sucursales (cada uno se vio fallar antes de corregirlo)
// Ejecutar: cd supabase/pruebas && node bateria-sucursales-revision.mjs
import { api, db, srv } from './prueba.mjs';
let pasadas = 0, fallidas = 0;
const ok = (n, c, d) => { if (c) { pasadas++; console.log('✓ ' + n); } else { fallidas++; console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } return !!c; };
await db.aplicar({ props: { TAREAS_CLAVE: 'tt' } });
const FOTO = 'https://x.supabase.co/storage/v1/object/public/archivos/f.jpg';
const prodFoto = (id) => ({ id, codigo: id, nombre: 'Foto ' + id, categoria: 'General', tipo: 'producto', unidad: 'unidad', precio: 10, costo: 5, stock: 7, stockMin: 0, foto: FOTO, fotoFecha: '2026-01-01', activo: true, tienda: true, creado: '2026-01-01T10:00' });

// Negocio A: sin la función
const rA = await api('registrar', { ciudad: 'SPS', negocio: 'Sin Suc', nombre: 'A', giro: 'boutique', whatsapp: '43000780', pin: '1234' });
const TA = rA.data.token, NA = (await api('bootstrap', {}, TA)).data.negocioId;
const fA = t => (db.T[t] || []).filter(x => x.negocio_id === NA);
await db.aplicar({ ops: [{ t: 'Productos', op: 'ins', n: NA, k: { id: 'RFOTOA' }, row: prodFoto('RFOTOA') }] });
// Negocio B: con sucursales
const rB = await api('registrar', { ciudad: 'SPS', negocio: 'Con Suc', nombre: 'B', giro: 'boutique', whatsapp: '43000781', pin: '1234' });
const TB = rB.data.token, NB = (await api('bootstrap', {}, TB)).data.negocioId;
const fB = t => (db.T[t] || []).filter(x => x.negocio_id === NB);
const licB = () => db.T.Licencias.find(l => l.id === NB);
licB().beta = 'sucursales';
await api('guardarSucursales', { lista: [{ nombre: 'Centro', activa: true }] }, TB);
await api('guardarUsuario', { registro: { nombre: 'Marta', usuario: '99007758', rol: 'admin', tienda: 'S1' }, clave: '5555' }, TB);
await api('guardarUsuario', { registro: { nombre: 'Kevin', usuario: '99007759', rol: 'cajero', tienda: 'S1' }, clave: '5555' }, TB);
const TM = (await api('login', { whatsapp: '99007758', pin: '5555' })).data.token;
const TK = (await api('login', { whatsapp: '99007759', pin: '5555' })).data.token;
await db.aplicar({ ops: [{ t: 'Productos', op: 'ins', n: NB, k: { id: 'RFOTOB' }, row: prodFoto('RFOTOB') }] });
let r;

// C2: la limpieza diaria de fotos desde el arranque de la encargada de S1 no borra fotos de lo que tiene la principal
const cB = fB('Config').find(c => c.clave === 'sysLimpieza'); if (cB) cB.valor = '2000-01-01';
await api('bootstrap', {}, TM);
ok('C2: la limpieza de fotos desde S1 respeta la existencia de la principal', fB('Productos').find(p => p.id === 'RFOTOB').foto === FOTO);
// C1: lo de una sucursal no se queda pegado en las tareas programadas
await api('inicio', {}, TK);
r = await srv.atender({ tarea: 'limpiarFotosTodos', clave: 'tt' });
ok('C1: la tarea de fotos no toca a un negocio sin la función después de una solicitud de sucursal', fA('Productos').find(p => p.id === 'RFOTOA').foto === FOTO, { r, foto: fA('Productos').find(p => p.id === 'RFOTOA').foto });
ok('C1: ni a la principal del negocio con sucursales', fB('Productos').find(p => p.id === 'RFOTOB').foto === FOTO);

// C3 / I-1: editar un producto con opciones desde S1
r = await api('guardar', { entidad: 'Productos', registro: { nombre: 'Camisa', precio: 100, costo: 50, tipo: 'producto', categoria: 'Ropa', opciones: 'Talla: S, M', variantes: JSON.stringify({ 'Talla: S': { s: 10, p: 0 }, 'Talla: M': { s: 10, p: 0 } }) } }, TB);
const pv = r.data;
r = await api('trasladoCrear', { destino: 'S1', items: [{ productoId: pv.id, variante: 'Talla: S', cantidad: 2 }, { productoId: pv.id, variante: 'Talla: M', cantidad: 3 }], clave: 'x1' }, TB);
await api('trasladoRecibir', { id: r.data.id }, TM);
const exV = () => { const e = fB('ExistSuc').find(x => x.id === 'S1|' + pv.id); return e ? { s: e.stock, v: JSON.parse(e.variantes || '{}') } : null; };
const pm = (await api('bootstrap', {}, TM)).data.productos.find(p => p.id === pv.id);
const send = {}; Object.keys(JSON.parse(pm.variantes)).forEach(k => { send[k] = { p: 0 }; });
r = await api('guardar', { entidad: 'Productos', registro: { id: pm.id, nombre: pm.nombre, precio: 110, opciones: pm.opciones, variantes: JSON.stringify(send) } }, TM);
const e3 = exV();
ok('C3: editar el precio desde S1 no cambia la existencia por opción de S1', r.ok && e3.s === 5 && e3.v['Talla: S'].s === 2 && e3.v['Talla: M'].s === 3, { ok: r.ok, err: r.error, e3 });
ok('C3: ni la de la principal', fB('Productos').find(p => p.id === pv.id).stock === 15);
ok('I-1: la respuesta de guardar desde S1 trae la existencia de S1', r.ok && r.data.stock === 5, r.data && r.data.stock);

// C4: anular y editar mueven la existencia del local del documento
const p = fB('Productos').find(x => x.id === 'RFOTOB');
await api('trasladoRecibir', { id: (await api('trasladoCrear', { destino: 'S1', items: [{ productoId: p.id, cantidad: 3 }], clave: 'k1' }, TB)).data.id }, TM);
const st = () => ({ P: fB('Productos').find(x => x.id === p.id).stock, S1: (fB('ExistSuc').find(x => x.id === 'S1|' + p.id) || {}).stock });
const s0 = st();
r = await api('venta', { items: [{ productoId: p.id, cantidad: 1, precio: 10 }], metodo: 'Efectivo', recibido: 10 }, TK);
const vS1 = fB('Ventas').slice(-1)[0].id;
r = await api('anularVenta', { id: vS1, motivo: 'x' }, TB);
ok('C4: el dueño en Todos anula una venta de S1 y la existencia regresa a S1', r.ok && st().S1 === s0.S1 && st().P === s0.P, { r: r.ok || r.error, st: st(), s0 });
await api('venta', { items: [{ productoId: p.id, cantidad: 1, precio: 10 }], metodo: 'Efectivo', recibido: 10 }, TB);
const vP = fB('Ventas').slice(-1)[0].id;
r = await api('anularVenta', { id: vP, motivo: 'x' }, TM);
ok('C4: la encargada de S1 no puede anular una venta de la principal', !r.ok, r.ok);
ok('C4: y la existencia no se movió', st().P === s0.P - 1 && st().S1 === s0.S1, st());
r = await api('compra', { items: [{ productoId: p.id, cantidad: 4, costo: 5 }], metodo: 'Efectivo' }, TM);
const cS1 = fB('Compras').slice(-1)[0].id;
r = await api('anularCompra', { id: cS1 }, TB);
ok('C4: el dueño anula una compra de S1 y baja la existencia de S1', r.ok && st().S1 === s0.S1 && st().P === s0.P - 1, { r: r.ok || r.error, st: st() });
await api('venta', { items: [{ productoId: p.id, cantidad: 1, precio: 10 }], metodo: 'Efectivo', recibido: 10 }, TK);
const vE = fB('Ventas').slice(-1)[0].id;
r = await api('editarVenta', { id: vE, motivo: 'cambio', items: [{ productoId: p.id, cantidad: 2, precio: 10 }], metodo: 'Efectivo', recibido: 20 }, TB);
ok('C4: el dueño edita una venta de S1 y la diferencia sale de S1', r.ok && st().S1 === s0.S1 - 2 && st().P === s0.P - 1, { r: r.ok || r.error, st: st() });

// I-2: la encargada de una sucursal no cambia lo de todo el negocio
r = await api('guardar', { entidad: 'Config', registro: { nombre: 'HACKED', fondoCaja: '999' } }, TM);
ok('I-2: la encargada de S1 no cambia el nombre ni el fondo de todo el negocio', fB('Config').find(c => c.clave === 'nombre').valor !== 'HACKED' && (fB('Config').find(c => c.clave === 'fondoCaja') || {}).valor !== '999', r);

// I-3: lo de todo el negocio no depende del local elegido por el dueño
await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Cli P', telefono: '9900-1111', activo: true } }, TB);
await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Cli S1', telefono: '9900-2222', activo: true } }, TK);
r = await api('misDatos', { tienda: 'S1' }, TB);
ok('I-3: misDatos con S1 elegido trae todos los clientes y la existencia de la principal', r.ok && (r.data.Clientes || []).length === 2 && r.data.Productos.find(x => x.id === p.id).stock === st().P, r.ok ? { n: (r.data.Clientes || []).length, st: r.data.Productos.find(x => x.id === p.id).stock } : r);

// I-5: la encargada ve su inventario aunque la app mande el local como «giro»
r = await api('inventario', { giro: 'S1' }, TM);
ok('I-5: inventario de la encargada con giro=S1 trae productos y movimientos', r.ok && r.data.productos.length > 0 && r.data.movimientos.length > 0, r.ok ? { p: r.data.productos.length, m: r.data.movimientos.length } : r);

// I-4: apagar la función o desactivar su sucursal no vuelve dueña a la encargada
await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Centro', activa: false }] }, TB);
r = await api('misDatos', {}, TM);
ok('I-4: con su sucursal desactivada, la encargada no hace cosas del dueño', !r.ok, r.ok);
await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Centro', activa: true }] }, TB).catch(() => {});
licB().beta = '';
r = await api('misDatos', {}, TM);
ok('I-4: con la función apagada, la encargada no hace cosas del dueño', !r.ok, r.ok);
r = await api('misDatos', {}, TB);
ok('I-4: el dueño sí', r.ok);

console.log(`\n${pasadas} pasadas, ${fallidas} fallidas`);
process.exit(fallidas ? 1 : 0);
