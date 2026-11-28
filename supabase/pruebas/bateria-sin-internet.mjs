// Batería: ventas hechas sin señal que llegan después (modo sin internet)
// Ejecutar: cd supabase/pruebas && node bateria-sin-internet.mjs
import { api, db } from './prueba.mjs';

let pasadas = 0, fallidas = 0; const fallos = [];
const ok = (nombre, cond, detalle) => { if (cond) { pasadas++; console.log('✓ ' + nombre); } else { fallidas++; fallos.push(nombre); console.log('✗ ' + nombre + (detalle !== undefined ? ' → ' + (typeof detalle === 'string' ? detalle : JSON.stringify(detalle)).slice(0, 300) : '')); } return !!cond; };
const sec = t => console.log('\n── ' + t + ' ──');
const pad = n => String(n).padStart(2, '0');
const local = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const haceDias = n => local(new Date(Date.now() - n * 864e5));

const r0 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Repuestos Sin Señal', nombre: 'Dueño', giro: 'repuestos', whatsapp: '42000001', pin: '1234' });
if (!r0.ok) throw new Error(r0.error);
const TOK = r0.data.token;
const G = (e, reg) => api('guardar', { entidad: e, registro: reg }, TOK);
const pr = (await G('Productos', { nombre: 'Pastillas de freno', categoria: 'Frenos', precio: 950, costo: 600, stock: 1, tipo: 'producto' })).data;
const cli = (await G('Clientes', { nombre: 'Taller Don Beto', telefono: '9999-1111', limite: 500 })).data;

sec('Existencia');
let r = await api('venta', { items: [{ productoId: pr.id, cantidad: 2, precio: 950 }], metodo: 'Efectivo', recibido: 1900, clave: 'n1' }, TOK);
ok('sin señal NO: falta existencia → rechazada', !r.ok && /suficiente/.test(r.error), r.error);
r = await api('venta', { items: [{ productoId: pr.id, cantidad: 2, precio: 950 }], metodo: 'Efectivo', recibido: 1900, clave: 'off1', offline: { fecha: haceDias(0), prov: 'P-001' } }, TOK);
ok('sin señal: falta existencia → entra igual', r.ok, r.error);
const pDesp = r.ok && r.data.productos.find(x => x.id === pr.id);
ok('existencia queda en −1', pDesp && pDesp.stock === -1, pDesp && pDesp.stock);
ok('responde «demas» con el producto', r.ok && Array.isArray(r.data.demas) && r.data.demas.some(x => x.id === pr.id && x.stock === -1), r.data && r.data.demas);

sec('Límite de crédito');
r = await api('venta', { clienteId: cli.id, items: [{ productoId: pr.id, cantidad: 1, precio: 950 }], metodo: 'Crédito', recibido: 0, clave: 'n2', offline: undefined }, TOK);
ok('con señal: supera límite → rechazada', !r.ok, r.error);
r = await api('venta', { clienteId: cli.id, items: [{ productoId: pr.id, cantidad: 1, precio: 950 }], metodo: 'Crédito', recibido: 0, clave: 'off2', offline: { fecha: haceDias(0), prov: 'P-002' } }, TOK);
ok('sin señal: supera límite → entra igual', r.ok && r.data.saldoCliente === 950, r.error || r.data.saldoCliente);

sec('Fecha de la venta');
const f2 = haceDias(2);
r = await api('venta', { items: [{ descripcion: 'Mano de obra', cantidad: 1, precio: 200 }], metodo: 'Efectivo', recibido: 200, clave: 'off3', offline: { fecha: f2, prov: 'P-003' } }, TOK);
ok('hecha hace 2 días → conserva su fecha', r.ok && r.data.venta.fecha.slice(0, 16) === f2, r.data && r.data.venta.fecha);
r = await api('venta', { items: [{ descripcion: 'Mano de obra', cantidad: 1, precio: 200 }], metodo: 'Efectivo', recibido: 200, clave: 'off4', offline: { fecha: haceDias(10), prov: 'P-004' } }, TOK);
ok('hace 10 días → fecha del envío', r.ok && r.data.venta.fecha.slice(0, 10) === haceDias(0).slice(0, 10), r.data && r.data.venta.fecha);
r = await api('venta', { items: [{ descripcion: 'Mano de obra', cantidad: 1, precio: 200 }], metodo: 'Efectivo', recibido: 200, clave: 'off5', offline: { fecha: local(new Date(Date.now() + 3 * 864e5)), prov: 'P-005' } }, TOK);
ok('fecha futura → fecha del envío', r.ok && r.data.venta.fecha.slice(0, 10) === haceDias(0).slice(0, 10), r.data && r.data.venta.fecha);
r = await api('venta', { items: [{ descripcion: 'Mano de obra', cantidad: 1, precio: 200 }], metodo: 'Efectivo', recibido: 200, clave: 'off6', offline: { fecha: 'basura', prov: 'P-006' } }, TOK);
ok('fecha no válida → fecha del envío', r.ok && r.data.venta.fecha.slice(0, 10) === haceDias(0).slice(0, 10), r.data && r.data.venta.fecha);

sec('Sin duplicar');
const antes = db.T.Ventas.length;
r = await api('venta', { items: [{ descripcion: 'Filtro', cantidad: 1, precio: 185 }], metodo: 'Efectivo', recibido: 185, clave: 'dup1', offline: { fecha: haceDias(1), prov: 'P-007' } }, TOK);
ok('primer envío ok', r.ok && !r.data.repetida, r.error);
Object.keys(db.cache).filter(k => k.indexOf('VK_') === 0).forEach(k => delete db.cache[k]); // pasan días: la caché ya venció
r = await api('venta', { items: [{ descripcion: 'Filtro', cantidad: 1, precio: 185 }], metodo: 'Efectivo', recibido: 185, clave: 'dup1', offline: { fecha: haceDias(1), prov: 'P-007' } }, TOK);
ok('reenvío días después → repetida', r.ok && r.data.repetida === true, r.data);
ok('una sola venta guardada', db.T.Ventas.length === antes + 1, db.T.Ventas.length - antes);

sec('Factura SAR');
let rs = await api('guardarSAR', { registro: { activo: true, cai: 'ABC123-456789-0ABCDE-F01234-567890-12', rtn: '05019999999999', razon: 'Repuestos SA', direccion: 'SPS', est: '000', punto: '001', desde: 1, hasta: 100, limite: haceDias(-60).slice(0, 10) } }, TOK);
ok('(activar SAR)', rs.ok, rs.error);
r = await api('venta', { items: [{ descripcion: 'Bujía', cantidad: 1, precio: 95 }], metodo: 'Efectivo', recibido: 95, clave: 'sar1', offline: { fecha: haceDias(1), prov: 'P-008' } }, TOK);
ok('con SAR: factura emitida al enviar', r.ok && !!r.data.venta.factura, r.error || r.data.venta);
ok('con SAR: fecha del envío (no atrasada)', r.ok && r.data.venta.fecha.slice(0, 10) === haceDias(0).slice(0, 10), r.data && r.data.venta.fecha);

console.log(`\n== ${pasadas} pasadas · ${fallidas} fallidas ==`);
if (fallidas) { fallos.forEach(f => console.log('  ✗ ' + f)); process.exit(1); }
