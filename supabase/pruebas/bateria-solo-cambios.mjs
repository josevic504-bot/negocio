// Menos datos (2026-12-11): con pp, venta/editar/anular/compra devuelven solo los productos que cambiaron.
import { api, db } from './prueba.mjs';
db.push = q => (q.lista ? [] : true);
let pas = 0, fal = 0; const ok = (n, c, d) => { if (c) { pas++; console.log('✓', n); } else { fal++; console.log('✗', n, d || ''); } };
await db.aplicar({ props: { PANEL_CLAVE: 'clave123', RT_SECRETO: 'secreto' } });
const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Repuestos Prueba', nombre: 'Vic', giro: 'tienda', whatsapp: '33130265', pin: '1234' });
const TOK = reg.data.token;
const g = (entidad, registro) => api('guardar', { entidad, registro }, TOK, { dev: 'tel1' });
const filas = Array.from({ length: 300 }, (_, i) => ({ _fila: i + 2, nombre: 'Repuesto ' + i, existencia: 5, costo: 10, precio: 15, categoria: 'Varios' }));
await api('importarProductos', { filas, catDefecto: 'Varios' }, TOK, { dev: 'tel1' });
const A = (await g('Productos', { nombre: 'Bujía', precio: 80, costo: 50, stock: 10, tipo: 'producto', activo: true, categoria: 'Motor' })).data;
const B = (await g('Productos', { nombre: 'Cadena', precio: 300, costo: 200, stock: 5, tipo: 'producto', activo: true, categoria: 'Motor' })).data;
const P = (await g('Proveedores', { nombre: 'Distribuidora' })).data;
const tam = r => JSON.stringify(r).length;
const boot = await api('bootstrap', {}, TOK, { dev: 'tel1' });
let tel = boot.data.productos; const total = tel.length;
const junta = (lista, d) => { const n = new Map(d.productos.map(p => [String(p.id), p])), f = new Set((d.prodBorr || []).map(String)); const l = lista.filter(p => !f.has(String(p.id))).map(p => n.get(String(p.id)) || p); const ya = new Set(l.map(p => String(p.id))); n.forEach((p, id) => { if (!ya.has(id)) l.push(p); }); return l; };
const igual = async () => { const b = (await api('bootstrap', {}, TOK, { dev: 'tel1' })).data.productos; const k = l => JSON.stringify(l.map(p => JSON.stringify(p)).sort()); return k(b) === k(tel); };

// Sin pp: como antes (app vieja)
let r = await api('venta', { items: [{ productoId: A.id, cantidad: 1, precio: 80 }], metodo: 'Efectivo', recibido: 80, clave: 'v0' }, TOK, { dev: 'tel1' });
ok('sin pp: devuelve todos los productos (app vieja sigue igual)', r.ok && r.data.productos.length === total && !r.data.prodParcial, r.error);
const kbViejo = tam(r.data); tel = r.data.productos;

r = await api('venta', { items: [{ productoId: A.id, cantidad: 2, precio: 80 }], metodo: 'Efectivo', recibido: 160, clave: 'v1' }, TOK, { dev: 'tel1', pp: 1 });
ok('venta con pp: responde', r.ok, r.error);
ok('venta con pp: solo el producto vendido', r.ok && r.data.prodParcial && r.data.productos.length === 1 && r.data.productos[0].id === A.id, JSON.stringify(r.data && r.data.productos.map(p => p.id)));
ok('venta con pp: existencia nueva 10-1-2 = 7', r.ok && Number(r.data.productos[0].stock) === 7);
ok('venta con pp: sin borrados', r.ok && Array.isArray(r.data.prodBorr) && r.data.prodBorr.length === 0);
const venta1 = r.data.venta; console.log('   tamaño: antes', kbViejo, 'bytes · ahora', tam(r.data), 'bytes (' + total + ' productos)');
tel = junta(tel, r.data); ok('teléfono = servidor después de la venta', await igual());

r = await api('venta', { items: [{ productoId: A.id, cantidad: 1, precio: 80 }], metodo: 'Efectivo', recibido: 160, clave: 'v1' }, TOK, { dev: 'tel1', pp: 1 });
ok('venta repetida (misma clave): no rompe', r.ok && r.data.repetida && r.data.prodParcial, r.error);

r = await api('editarVenta', { id: venta1.id, motivo: 'cliente cambió de producto', items: [{ productoId: B.id, cantidad: 1, precio: 300 }], metodo: 'Efectivo', recibido: 300 }, TOK, { dev: 'tel1', pp: 1 });
ok('editar venta: responde', r.ok, r.error);
ok('editar venta: vuelven A (regresa existencia) y B (sale)', r.ok && r.data.productos.map(p => p.id).sort().join() === [A.id, B.id].sort().join(), JSON.stringify(r.data && r.data.productos.map(p => p.id + ':' + p.stock)));
tel = junta(tel, r.data); ok('teléfono = servidor después de editar', await igual());

const vid = r.ok ? r.data.venta.id : '';
r = await api('anularVenta', { id: vid, motivo: 'prueba' }, TOK, { dev: 'tel1', pp: 1 });
ok('anular venta: solo B', r.ok && r.data.prodParcial && r.data.productos.length === 1 && r.data.productos[0].id === B.id, r.error || JSON.stringify(r.data && r.data.productos.map(p => p.id)));
tel = junta(tel, r.data); ok('teléfono = servidor después de anular', await igual());

r = await api('compra', { proveedorId: P.id, items: [{ productoId: B.id, cantidad: 4, costo: 200 }, { cantidad: 2, costo: 500, precio: 700, nuevo: { nombre: 'Llanta nueva', categoria: 'Motor' } }], metodo: 'Efectivo', pagado: 1800, clave: 'c1' }, TOK, { dev: 'tel1', pp: 1 });
ok('compra: responde', r.ok, r.error);
ok('compra: B y los productos nuevos, nada más', r.ok && r.data.prodParcial && r.data.productos.length <= 3 && r.data.productos.some(p => p.id === B.id), JSON.stringify(r.data && r.data.productos.map(p => p.nombre)));
tel = junta(tel, r.data); ok('teléfono = servidor después de comprar', await igual());

r = await api('anularCompra', { id: r.data.compra.id, motivo: 'prueba' }, TOK, { dev: 'tel1', pp: 1 });
ok('anular compra: responde parcial', r.ok && r.data.prodParcial, r.error);
tel = junta(tel, r.data); ok('teléfono = servidor después de anular compra', await igual());

r = await api('ventas', {}, TOK, { dev: 'tel1', pp: 1 });
ok('acción fuera de la lista no cambia (ventas)', r.ok && !r.data.prodParcial, r.error);
console.log(`\n${pas} pasadas, ${fal} fallidas`); process.exit(fal ? 1 : 0);
