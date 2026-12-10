// Menos llamadas (2026-12-10): con el aviso al instante conectado, la app revisa pedidos cada 5 min (no cada 30 s), baja solo lo
// que cambió en otro equipo (acción «parcial»), no baja nada por tablas que no guarda y en segundo plano espera a volver.
// Ejecutar: cd supabase/pruebas && node ui/76-menos-llamadas.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db } from './base.mjs';

const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Repuestos Llamadas', nombre: 'Vic', giro: 'tienda', whatsapp: '33130265', pin: '1234' });
const TOK = reg.data.token;
const g = (entidad, registro) => api('guardar', { entidad, registro }, TOK);
const A = (await g('Productos', { nombre: 'Bujía NGK', precio: 80, costo: 50, stock: 10, tipo: 'producto', activo: true, categoria: 'Motor' })).data;
const B = (await g('Productos', { nombre: 'Cadena 428', precio: 300, costo: 200, stock: 5, tipo: 'producto', activo: true, categoria: 'Motor' })).data;

const pg = await nuevaPagina({ token: TOK });
const llamadas = [];
pg.on('request', q => { if (q.url().includes('/functions/v1/api')) { try { const b = JSON.parse(q.postData() || '{}'); llamadas.push({ a: b.action, d: b.data || {} }); } catch (e) {} } });
// Avanza el reloj de la app y deja que lleguen las respuestas del servidor (que van en tiempo real)
const paso = async ms => { await pg.clock.runFor(ms); for (let i = 0; i < 3; i++) { await new Promise(r => setTimeout(r, 400)); await pg.clock.runFor(50); } };
const desde = () => { const n = llamadas.length; return () => llamadas.slice(n); };
await pg.clock.install();
await pg.goto('http://localhost:8765/'); await pg.clock.runFor(3000); await esperar(pg);
ok('la app abre con la sesión', await pg.evaluate(() => !!(S.user && S.productos && S.productos.length >= 2)));

// Aviso al instante «conectado» (en la prueba no hay Supabase Realtime: se simula el socket abierto)
const conectar = () => pg.evaluate(() => { RT.ws = { readyState: 1, send() {}, close() {} }; });
const desconectar = () => pg.evaluate(() => { RT.ws = null; });
const aviso = p => pg.evaluate(p => rtCambio(p), p);

// 1) Revisar pedidos: cada 5 min con el aviso conectado, cada 30 s sin él
await conectar();
let ver = desde(); await pg.clock.runFor(3 * 60000);
const p1 = ver().filter(x => x.a === 'pendientes').length;
ok('con el aviso conectado: 3 minutos sin revisar pedidos (antes 6 veces)', p1 === 0, p1 + ' revisiones');
ver = desde(); await pg.clock.runFor(3 * 60000);
const p2 = ver().filter(x => x.a === 'pendientes').length;
ok('… y a los 5 minutos revisa una vez de respaldo', p2 === 1, p2 + ' revisiones');
await desconectar();
ver = desde(); await pg.clock.runFor(3 * 60000);
const p3 = ver().filter(x => x.a === 'pendientes').length;
ok('sin el aviso: vuelve a revisar cada 30 s (5 o 6 en 3 min)', p3 >= 5 && p3 <= 7, p3 + ' revisiones');
await conectar();
ver = desde(); await aviso({ t: ['Pedidos'], dev: 'otro' }); await paso(2000);
ok('aviso de pedido nuevo: revisa al instante aunque no hayan pasado 5 min', ver().filter(x => x.a === 'pendientes').length === 1);
ver = desde(); await aviso({ t: ['Soporte'], dev: 'otro' }); await paso(2000);
ok('respuesta de soporte: revisa al instante y no baja nada más', ver().filter(x => x.a === 'pendientes').length === 1 && !ver().some(x => x.a === 'bootstrap' || x.a === 'parcial'), JSON.stringify(ver().map(x => x.a)));

// 2) Otro equipo vende: baja solo ese producto y los clientes, no todo
await api('venta', { items: [{ productoId: A.id, cantidad: 3, precio: 80 }], metodo: 'Efectivo', recibido: 240, clave: 'v1' }, TOK);
ver = desde(); await aviso({ t: ['Ventas', 'VentaDetalle', 'Inventario', 'Productos', { p: [A.id] }], dev: 'otro' }); await paso(2500);
let v = ver();
const par = v.find(x => x.a === 'parcial');
ok('venta en otro equipo: una sola llamada «parcial»', v.filter(x => x.a === 'parcial').length === 1 && !v.some(x => x.a === 'bootstrap'), JSON.stringify(v.map(x => x.a)));
ok('… pide solo la bujía y los clientes', par && JSON.stringify(par.d.p) === JSON.stringify([A.id]) && par.d.c === 1 && !par.d.v && !par.d.g, JSON.stringify(par && par.d));
ok('… y la existencia de la bujía queda en 7', await pg.evaluate(id => Number(S.productos.find(p => p.id === id).stock), A.id) === 7);
ok('… sin perder la cadena ni el orden de los productos', await pg.evaluate(id => S.productos.some(p => p.id === id && Number(p.stock) === 5), B.id));

// 3) Tablas que el teléfono no guarda: ninguna llamada
ver = desde(); await aviso({ t: ['Cierres'], dev: 'otro' }); await aviso({ t: ['Traslados', 'Inventario'], dev: 'otro' }); await paso(2500);
ok('cierre de caja o traslado en otro equipo: ninguna llamada', ver().filter(x => x.a === 'bootstrap' || x.a === 'parcial').length === 0, JSON.stringify(ver().map(x => x.a)));
ver = desde(); await aviso({ t: ['Gastos'], dev: 'otro' }); await paso(2500);
v = ver().filter(x => x.a === 'parcial');
ok('gasto en otro equipo: solo las categorías de gastos', v.length === 1 && v[0].d.g === 1 && !v[0].d.p && !v[0].d.c, JSON.stringify(v));

// 4) Ajustes o avisos sin la lista de productos: baja todo como antes
ver = desde(); await aviso({ t: ['Config'], dev: 'otro' }); await paso(2500);
ok('cambio de ajustes: baja todo (bootstrap)', ver().filter(x => x.a === 'bootstrap').length === 1);
ver = desde(); await aviso({ t: ['Productos'], dev: 'otro' }); await paso(2500);
ok('productos sin lista (carga grande o servidor viejo): baja todo', ver().filter(x => x.a === 'bootstrap').length === 1 && !ver().some(x => x.a === 'parcial'));
ver = desde(); await aviso({ t: ['Ventas', 'Productos', { p: [A.id] }], dev: 'otro' }); await aviso({ t: ['Ventas', 'Productos', { p: [B.id] }], dev: 'otro' }); await paso(2500);
v = ver().filter(x => x.a === 'parcial');
ok('dos ventas seguidas: se juntan en una sola llamada con los 2 productos', v.length === 1 && v[0].d.p.length === 2, JSON.stringify(v.map(x => x.d)));
ver = desde(); await aviso({ t: ['Ventas', 'Productos', { p: [A.id] }], dev: await pg.evaluate(() => DEV_ID) }); await paso(2500);
ok('el aviso de su propio cambio no hace llamar', ver().length === 0);

// 5) En segundo plano no baja nada; al volver se pone al día una sola vez
await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
ver = desde();
await aviso({ t: ['Ventas', 'Productos', { p: [A.id] }], dev: 'otro' }); await aviso({ t: ['Clientes'], dev: 'otro' }); await pg.clock.runFor(60000);
ok('en segundo plano: dos cambios de otro equipo y ninguna llamada', ver().filter(x => x.a === 'bootstrap' || x.a === 'parcial').length === 0, JSON.stringify(ver().map(x => x.a)));
await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
await paso(2500);
v = ver().filter(x => x.a === 'bootstrap' || x.a === 'parcial');
ok('al volver: una sola llamada «parcial» con lo pendiente', v.length === 1 && v[0].a === 'parcial' && JSON.stringify(v[0].d.p) === JSON.stringify([A.id]) && v[0].d.c === 1, JSON.stringify(v));
ver = desde();
await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
await paso(2500);
ok('volver sin cambios pendientes: ninguna llamada (antes bajaba todo)', ver().filter(x => x.a === 'bootstrap' || x.a === 'parcial').length === 0, JSON.stringify(ver().map(x => x.a)));
ver = desde();
await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await pg.clock.runFor(31 * 60000);
await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
await paso(2500);
ok('volver tras más de 30 min: baja todo una vez (por seguridad)', ver().filter(x => x.a === 'bootstrap').length === 1, JSON.stringify(ver().map(x => x.a)));
await desconectar();
ver = desde();
await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await pg.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
await paso(2500);
ok('volver sin el aviso conectado: baja todo como antes', ver().filter(x => x.a === 'bootstrap').length === 1);

// 6) Servidor viejo que no conoce «parcial»: baja todo
await conectar();
await pg.route(/supabase\.co\/functions\/v1\/api/, async (rt, req) => { const b = JSON.parse(req.postData() || '{}'); if (b.action === 'parcial') return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Acción no válida: parcial' }) }); return rt.fallback(); });
ver = desde(); await aviso({ t: ['Ventas', 'Productos', { p: [A.id] }], dev: 'otro' }); await paso(2500);
ok('si el servidor no entiende «parcial», baja todo', ver().some(x => x.a === 'parcial') && ver().filter(x => x.a === 'bootstrap').length === 1, JSON.stringify(ver().map(x => x.a)));

await pg.evaluate(() => ir('productos')); await paso(1500);
await pg.cap('productos-tras-avisos');
ok('la pantalla de Productos se ve con la existencia nueva', /Bujía NGK/.test(await pg.txt()));
await cerrar();
