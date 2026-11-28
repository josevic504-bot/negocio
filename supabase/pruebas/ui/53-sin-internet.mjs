// Modo sin internet: abrir sin señal (aunque se haya cerrado), vender, inventario y búsqueda por vehículo,
// envío al volver la señal, «Se vendió de más» entre dos teléfonos, salir con ventas en espera y tope de 7 días.
import { nuevaPagina, ok, cerrar, esperar, api, db, br } from './base.mjs';
import { paso } from './lib.mjs';

const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Repuestos El Motor', nombre: 'Carlos', giro: 'repuestos', whatsapp: '98760053', pin: '1234' });
const tok = reg.data.token;
const G = r => api('guardar', { entidad: 'Productos', registro: r }, tok).then(x => x.data);
const fil = await G({ nombre: 'Filtro de aceite FO-12', categoria: 'Filtros', precio: 185, costo: 110, stock: 6, tipo: 'producto', marcaRep: 'Bosch', compat: { t: 'carro', v: [['Toyota', 'Hilux', 2005, 2015]] } });
const pas = await G({ nombre: 'Pastillas de freno delanteras', categoria: 'Frenos', precio: 950, costo: 600, stock: 1, tipo: 'producto', compat: { t: 'carro', v: [['Toyota', 'Hilux', 2005, 2015]] } });
await G({ nombre: 'Bujía NGK BKR6E', categoria: 'Encendido', precio: 95, costo: 50, stock: 12, tipo: 'producto', compat: { t: 'carro', v: [['Nissan', 'Frontier', 2010, 2018]] } });
const ventas0 = () => db.T.Ventas.length;

// Teléfono 1
const pg = await nuevaPagina({ token: tok }); const ctx = pg.context();
await ctx.addInitScript(() => localStorage.setItem('gnvm@/|swPrueba', '1')); // la página guardada (service worker) también en localhost
let sinRed = false;
await pg.route(/supabase\.co\/functions\/v1\/api/, rt => sinRed ? rt.abort('internetdisconnected') : rt.fallback());
const offline = async v => { sinRed = v; await ctx.setOffline(v); };
// Con la página guardada (service worker) las peticiones al API pasan por el contexto: se atienden aquí con el mismo motor
await ctx.route(/supabase\.co\/functions\/v1\/api/, async rt => {
  if (sinRed) return rt.abort('internetdisconnected');
  const body = JSON.parse(rt.request().postData() || '{}');
  const r = await api(body.action, body.data, body.token, { panel: body.panel });
  rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(r) });
});
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(1500);
await pg.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.ready); await pg.waitForTimeout(800);
await pg.reload(); await esperar(pg, 8000); await pg.waitForTimeout(1500); // segunda carga: la página ya quedó guardada en el teléfono
await paso(pg, 'con señal: sin barra de sin conexión', async () => !(await pg.locator('.red-b').count()));

await offline(true);
await pg.reload(); await pg.waitForTimeout(2500);
await paso(pg, 'sin señal: la app abre otra vez (página guardada)', async () => /Repuestos El Motor/.test(await pg.txt()));
await paso(pg, 'sin señal: barra amarilla «Sin conexión»', async () => /Sin conexión\. Trabajando con la copia del teléfono/.test(await pg.locator('#app').innerText()));
await pg.cap('sin-red-inicio');

// Vender sin señal
await pg.ir('vender');
await pg.evaluate(id => document.querySelector(`[data-a="vadd"][data-id="${id}"]`).click(), fil.id); await pg.waitForTimeout(400);
await pg.evaluate(id => document.querySelector(`[data-a="vadd"][data-id="${id}"]`).click(), fil.id); await pg.waitForTimeout(400);
await pg.evaluate(id => document.querySelector(`[data-a="vadd"][data-id="${id}"]`).click(), pas.id); await pg.waitForTimeout(400);
await pg.accion('abrirCobro', 900);
await pg.cap('sin-red-cobro');
await pg.evaluate(() => { const b = [...document.querySelectorAll('.sheet-f button')].pop(); b.click(); }); await pg.waitForTimeout(1500);
let t = await pg.hojaTxt();
await paso(pg, 'venta sin señal: «¡Venta guardada!» con P-001', async () => /Venta guardada/.test(t) && /P-001/.test(t));
await paso(pg, 'venta sin señal: avisa que se enviará al volver la señal', async () => /Se enviará sola al volver la señal/.test(t));
await pg.cap('sin-red-venta-guardada');
await pg.evaluate(() => cerrarHojas()); await pg.waitForTimeout(400);
await paso(pg, 'existencia de la copia baja (6 → 4 y 1 → 0)', async () => (await pg.evaluate(([a, b]) => [byId(S.productos, a).stock, byId(S.productos, b).stock].join(','), [fil.id, pas.id])) === '4,0');
await paso(pg, 'servidor todavía sin la venta', async () => ventas0() === 0);

// Búsqueda por vehículo sin señal (Vender de repuestos)
await paso(pg, 'búsqueda por vehículo disponible sin señal', async () => await pg.evaluate(() => vehOn()));
await pg.evaluate(() => { S.vVeh = { t: 'carro', marca: 'Toyota', modelo: 'Hilux', anio: '2015' }; });
const vehTxt = await pg.evaluate(() => { const ps = S.productos.filter(p => p.activo !== false && leQueda(p, { t: 'carro', marca: 'Toyota', modelo: 'Hilux', anio: 2015 })); return ps.map(p => p.nombre).join('|'); });
await paso(pg, 'Toyota Hilux 2015: salen filtro y pastillas, no la bujía', async () => /Filtro/.test(vehTxt) && /Pastillas/.test(vehTxt) && !/Bujía/.test(vehTxt));
await pg.ir('productos'); await pg.cap('sin-red-inventario');
await paso(pg, 'inventario sin señal muestra existencias de la copia', async () => /Filtro de aceite FO-12/.test(await pg.txt()));

// Cerrar y volver a abrir sin señal
await pg.close();
const pg2 = await ctx.newPage(); pg2.setDefaultTimeout(5000);
await pg2.route(/supabase\.co\/functions\/v1\/api/, rt => sinRed ? rt.abort('internetdisconnected') : rt.fallback());
await pg2.goto('http://localhost:8765/'); await pg2.waitForTimeout(2500);
const ban = await pg2.locator('#app').innerText().catch(() => '');
await paso(pg2, 'reabierta sin señal: sigue la venta por enviar', async () => /1 venta por enviar/.test(ban));
await paso(pg2, 'Inicio suma la venta en espera («1 por enviar»)', async () => /por enviar/.test(await pg2.locator('#main').innerText()));
await pg2.screenshot({ path: process.env.OUT + '/90-reabierta-sin-red.png' });

// Salir con ventas en espera → no deja
await pg2.evaluate(() => ACC.logout()); await pg2.waitForTimeout(600);
t = (await pg2.locator('.sheet').last().innerText()).replace(/\s+/g, ' ');
await paso(pg2, 'Salir con ventas sin enviar: no deja y explica', async () => /sin enviar/.test(t) && !!(await pg2.evaluate(() => S.token)));
await pg2.evaluate(() => cerrarHojas());

// Teléfono 2 vende la misma última unidad sin señal
const pgB = await nuevaPagina({ token: tok }); const ctxB = pgB.context();
let sinRedB = false;
await pgB.route(/supabase\.co\/functions\/v1\/api/, rt => sinRedB ? rt.abort('internetdisconnected') : rt.fallback());
await pgB.goto('http://localhost:8765/'); await esperar(pgB, 8000); await pgB.waitForTimeout(1200);
sinRedB = true; await ctxB.setOffline(true);
await pgB.evaluate(() => { marcarRed(false); });
await pgB.evaluate(id => { ir('vender'); }, null); await pgB.waitForTimeout(600);
await pgB.evaluate(id => document.querySelector(`[data-a="vadd"][data-id="${id}"]`).click(), pas.id); await pgB.waitForTimeout(400);
await pgB.evaluate(() => ACC.abrirCobro()); await pgB.waitForTimeout(800);
await pgB.evaluate(() => { const b = [...document.querySelectorAll('.sheet-f button')].pop(); b.click(); }); await pgB.waitForTimeout(1500);
await paso(pgB, 'teléfono 2: también guarda su venta (P-001 en ese teléfono)', async () => /Venta guardada/.test(await pgB.locator('.sheet').last().innerText()));
await pgB.evaluate(() => cerrarHojas());

// Vuelve la señal en el teléfono 2 primero, luego en el 1
sinRedB = false; await ctxB.setOffline(false); await pgB.evaluate(() => window.dispatchEvent(new Event('online')));
await pgB.waitForTimeout(3500);
await paso(pgB, 'teléfono 2: venta enviada', async () => ventas0() === 1);
await offline(false); await pg2.evaluate(() => window.dispatchEvent(new Event('online')));
await pg2.waitForTimeout(4000);
await paso(pg2, 'teléfono 1: venta enviada al volver la señal', async () => ventas0() === 2);
const vOff = db.T.Ventas.find(v => /P-001/.test(JSON.stringify(v)) || v.total === 1320) || db.T.Ventas[db.T.Ventas.length - 1];
await paso(pg2, 'no quedan ventas en la cola', async () => (await pg2.evaluate(() => colaV().length)) === 0);
const st = db.T.Productos.find(p => p.id === pas.id).stock;
await paso(pg2, 'opción A: pastillas quedan en −1 en el servidor', async () => Number(st) === -1);
t = (await pg2.locator('.sheet').last().innerText().catch(() => '')).replace(/\s+/g, ' ');
await paso(pg2, 'aviso «Se vendió de más» al enviar', async () => /Se vendió de más/.test(t) && /Pastillas/.test(t));
await pg2.screenshot({ path: process.env.OUT + '/91-se-vendio-de-mas.png' });
await pg2.evaluate(() => cerrarHojas()); await pg2.evaluate(() => { S.inicio = null; ir('inicio'); }); await pg2.waitForTimeout(2000);
await paso(pg2, 'Inicio del dueño: aviso de existencia en negativo', async () => /Se vendió de más/.test(await pg2.locator('#main').innerText()));
await paso(pg2, 'barra de sin conexión desaparece', async () => !(await pg2.locator('.red-b').count()));
await pg2.screenshot({ path: process.env.OUT + '/92-inicio-conectado.png' });
await paso(pg2, 'venta sin señal conservó su clave (sin duplicar)', async () => db.T.Ventas.every(v => v.clave) && new Set(db.T.Ventas.map(v => v.clave)).size === db.T.Ventas.length);

// Reintento del mismo envío (la respuesta se perdió) no duplica
await paso(pg2, 'reenvío de la misma venta → repetida', async () => { const v = db.T.Ventas[0]; Object.keys(db.cache).filter(k => k.indexOf('VK_') === 0).forEach(k => delete db.cache[k]);
  const r = await api('venta', { items: [{ productoId: pas.id, cantidad: 1, precio: 950 }], metodo: 'Efectivo', recibido: 950, clave: v.clave, offline: { fecha: v.fecha, prov: 'P-001' } }, tok); return r.ok && r.data.repetida && ventas0() === 2; });

// Tope de 7 días
await offline(true);
await pg2.evaluate(() => { LS.set('ultOk', String(Date.now() - 8 * 864e5)); });
await pg2.reload(); await pg2.waitForTimeout(2500);
await paso(pg2, 'más de 7 días sin conexión: pide conectarse', async () => /Conéctate a internet/.test(await pg2.locator('#tope-red').innerText().catch(() => '')));
await pg2.screenshot({ path: process.env.OUT + '/93-tope-7-dias.png' });
await offline(false);
await pg2.evaluate(() => ACC.topeProbar()); await pg2.waitForTimeout(2000);
await paso(pg2, 'al conectarse se quita la pantalla del tope', async () => !(await pg2.locator('#tope-red').count()));

await cerrar(); process.exit(0);
