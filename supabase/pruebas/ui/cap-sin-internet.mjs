// Capturas del modo sin internet para Vic (no son pruebas: solo pantallas limpias)
import { nuevaPagina, cerrar, esperar, api, db } from './base.mjs';
const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Repuestos El Motor', nombre: 'Carlos', giro: 'repuestos', whatsapp: '98760054', pin: '1234' });
const tok = reg.data.token;
const G = r => api('guardar', { entidad: 'Productos', registro: r }, tok).then(x => x.data);
const fil = await G({ nombre: 'Filtro de aceite FO-12', categoria: 'Filtros', precio: 185, costo: 110, stock: 6, tipo: 'producto', marcaRep: 'Bosch', parte: 'FO-12', compat: { t: 'carro', v: [['Toyota', 'Hilux', 2005, 2015]] } });
const pas = await G({ nombre: 'Pastillas de freno delanteras', categoria: 'Frenos', precio: 950, costo: 600, stock: 1, tipo: 'producto', marcaRep: 'Brembo', compat: { t: 'carro', v: [['Toyota', 'Hilux', 2005, 2015]] } });
await G({ nombre: 'Filtro de aire FA-220', categoria: 'Filtros', precio: 320, costo: 190, stock: 4, tipo: 'producto', compat: { t: 'carro', v: [['Toyota', 'Hilux', 2012, 2015]] } });
await G({ nombre: 'Bujía NGK BKR6E', categoria: 'Encendido', precio: 95, costo: 50, stock: 12, tipo: 'producto', compat: { t: 'carro', v: [['Nissan', 'Frontier', 2010, 2018]] } });
await api('guardar', { entidad: 'Config', registro: { pasosOcultos: 'si' } }, tok);
const OUT = process.env.OUT;
const pg = await nuevaPagina({ token: tok }); const ctx = pg.context();
let sinRed = false;
await ctx.addInitScript(() => { localStorage.setItem('gnvm@/|swPrueba', '1'); localStorage.setItem('gnvm@/|pasosEmerg', '9'); });
await ctx.route(/supabase\.co\/functions\/v1\/api/, async rt => { if (sinRed) return rt.abort('internetdisconnected'); const b = JSON.parse(rt.request().postData() || '{}'); const r = await api(b.action, b.data, b.token, { panel: b.panel }); rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r) }); });
await pg.route(/supabase\.co\/functions\/v1\/api/, rt => sinRed ? rt.abort('internetdisconnected') : rt.fallback());
const shot = async n => { await pg.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); await pg.screenshot({ path: OUT + '/' + n + '.png' }); };
const limpiar = async () => { await pg.evaluate(() => { try { cerrarHojas(); } catch (e) {} }); await pg.waitForTimeout(300); };
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(1500);
await pg.reload(); await esperar(pg, 8000); await pg.waitForTimeout(1500); await limpiar();
sinRed = true; await ctx.setOffline(true);
await pg.reload(); await pg.waitForTimeout(2500); await limpiar();
// Vender por vehículo
await pg.evaluate(() => { S.f.veh = { t: 'carro', marca: 'Toyota', modelo: 'Hilux', anio: '2015' }; ir('vender'); }); await pg.waitForTimeout(900); await limpiar();
await shot('2-vender-por-vehiculo-sin-senal');
for (const id of [fil.id, fil.id, pas.id]) { await pg.evaluate(id => document.querySelector(`[data-a="vadd"][data-id="${id}"]`).click(), id); await pg.waitForTimeout(350); }
await pg.evaluate(() => ACC.abrirCobro()); await pg.waitForTimeout(900);
await pg.evaluate(() => { const b = [...document.querySelectorAll('.sheet-f button')].pop(); b.click(); }); await pg.waitForTimeout(1500);
await shot('3-venta-guardada-sin-senal');
await limpiar();
await pg.evaluate(() => { S.inicio = null; ir('inicio'); }); await pg.waitForTimeout(1800); await limpiar();
await shot('1-inicio-sin-senal');
await pg.evaluate(() => ACC.verCola()); await pg.waitForTimeout(700);
await shot('4-ventas-por-enviar');
await limpiar();
await pg.evaluate(() => { S.f = {}; ir('productos'); }); await pg.waitForTimeout(900);
await shot('5-inventario-sin-senal');
// Otra venta de la misma última unidad en el servidor (como si otro teléfono la hubiera enviado antes)
await api('venta', { items: [{ productoId: pas.id, cantidad: 1, precio: 950 }], metodo: 'Efectivo', recibido: 950, clave: 'otro-tel', offline: { fecha: '', prov: 'P-001' } }, tok);
sinRed = false; await ctx.setOffline(false); await pg.evaluate(() => window.dispatchEvent(new Event('online'))); await pg.waitForTimeout(3500);
await shot('6-vuelve-la-senal-se-vendio-de-mas');
await limpiar(); await pg.evaluate(() => { S.inicio = null; ir('inicio'); }); await pg.waitForTimeout(1800); await limpiar();
await shot('7-inicio-conectado-aviso');
sinRed = true; await ctx.setOffline(true);
await pg.evaluate(() => LS.set('ultOk', String(Date.now() - 8 * 864e5))); await pg.reload(); await pg.waitForTimeout(2500);
await shot('8-mas-de-7-dias');
await cerrar(); process.exit(0);
