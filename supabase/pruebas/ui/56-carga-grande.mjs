// Carga grande desde Excel (515 filas, 2 repetidas): se manda por partes de 40, sin repetir, con un solo aviso en el historial
import { nuevaPagina, cerrar, esperar, api, db } from './base.mjs';
import { paso } from './lib.mjs';
import fs from 'node:fs'; import path from 'node:path';
const AQUI = path.dirname(new URL(import.meta.url).pathname), OUT = process.env.OUT;
const XLSX_JS = fs.readFileSync(path.join(AQUI, '../node_modules/xlsx/dist/xlsx.full.min.js'));
const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Moto repuestos prueba', nombre: 'Javy', giro: 'repuestos', whatsapp: '98760056', pin: '1234' });
const pg = await nuevaPagina({ token: reg.data.token });
await pg.route(/xlsx\.full\.min\.js/, rt => rt.fulfill({ status: 200, contentType: 'text/javascript', body: XLSX_JS }));
const llamadas = []; let maxMs = 0;
let cortadas = 0; // la 3.ª parte responde como cuando Supabase corta por tiempo (546): se debe reintentar más pequeña
await pg.route(/supabase\.co\/functions\/v1\/api/, async rt => { const b = JSON.parse(rt.request().postData() || '{}');
  if (b.action === 'importarProductos' && !b.data.revisar) { llamadas.push(b.data.filas.length); if (llamadas.length === 3 && !cortadas++) return rt.fulfill({ status: 546, contentType: 'application/json', body: JSON.stringify({ code: 'WORKER_LIMIT', message: 'CPU Time exceeded' }) }); }
  rt.fallback(); });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(1200);
await pg.evaluate(() => { try { cerrarHojas(); } catch (e) {} });
await pg.ir('productos'); await pg.accion('importarExcel', 900);
await pg.locator('.imp-f').first().setInputFiles(path.join(AQUI, 'carga-grande.xlsx')); await pg.waitForTimeout(2000);
await pg.evaluate(() => { const b = [...document.querySelectorAll('.sheet-f button')].pop(); b.click(); }); await pg.waitForTimeout(3000);
let t = (await pg.locator('.sheet').last().innerText()).replace(/\s+/g, ' ');
await paso(pg, 'revisar: 2 repetidos con error', async () => /Con error 2/.test(t) && /repetido/.test(t));
const antes = db.T.Productos.length, segAntes = db.T.Seguimiento.length;
await pg.evaluate(() => { const b = [...document.querySelectorAll('.sheet-f button')].pop(); b.click(); }); await pg.waitForTimeout(900);
await pg.evaluate(() => { const b = [...document.querySelectorAll('.confirm button, .modal button, .sheet-f button')].filter(x => /Cargar las demás/.test(x.textContent)).pop(); b && b.click(); });
const t0 = Date.now(); await pg.waitForFunction(() => /Carga lista/.test(document.body.innerText), null, { timeout: 120000 }); const seg = ((Date.now() - t0) / 1000).toFixed(1);
t = (await pg.locator('.sheet').last().innerText()).replace(/\s+/g, ' ');
await paso(pg, 'se mandó por partes (25 y, tras el corte, partes de 13)', async () => llamadas[0] === 25 && llamadas[2] === 25 && llamadas[3] === 13 && llamadas.every(n => n <= 25));
await paso(pg, 'sin contar la parte cortada se mandaron las 513 filas', async () => llamadas.reduce((a, b) => a + b, 0) - 25 === 513);
await paso(pg, 'carga lista: 513 productos', async () => /513 productos cargados/.test(t));
await paso(pg, 'servidor: 513 nuevos, sin duplicados', async () => db.T.Productos.length - antes === 513 && new Set(db.T.Productos.map(p => p.nombre)).size === db.T.Productos.length);
await paso(pg, 'historial: una sola anotación con el total', async () => { const n = db.T.Seguimiento.slice(segAntes).filter(x => /cargó/.test(x.nota)); return n.length === 1 && /513 productos/.test(n[0].nota); });
await paso(pg, 'deshacer guarda los 513', async () => (await pg.evaluate(() => (LS.json('impDeshacer_neg_' + S.negocioId, {}).lista || []).length)) === 513);
await paso(pg, 'la app tiene los 513 en Productos', async () => (await pg.evaluate(() => S.productos.length)) >= 513);
console.log('   tiempo de la carga en el motor local:', seg, 's');
await pg.screenshot({ path: OUT + '/carga-grande-lista.png' });
await cerrar(); process.exit(0);
