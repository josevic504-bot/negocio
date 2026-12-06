import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createHash } from 'node:crypto';
import { crearServidor } from '../functions/api/servidor.js';
import { dbFalsa } from './db-falsa.mjs';
const OUT = process.argv[2], RAIZ = process.argv[3]; fs.mkdirSync(OUT, { recursive: true }); // Uso: node analisis-rango.mjs <carpeta de capturas> <raíz del repo en main>
const SRC = fs.readFileSync(RAIZ + '/Codigo.gs', 'utf8');
const grab = n => { const m = SRC.match(new RegExp('^const ' + n + ' = ([\\s\\S]*?);\\s*$', 'm')); return eval('(' + m[1] + ')'); };
const db = dbFalsa(grab('SCHEMA'), grab('SCHEMA_M'), grab('NUMS'), grab('BOOLS'));
const srv = crearServidor(SRC, db, { sha256: b => createHash('sha256').update(b).digest(), log: () => {}, urlArchivo: r => r, rutaDeUrl: () => null });
const api = async (action, data, token, extra) => srv.atender(Object.assign({ action, token, data: data || {} }, extra || {}));
const web = http.createServer((q, r) => { let f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); }).listen(8784);
let fallas = 0, bien = 0; const v = (n, c, x) => { console.log((c ? '✔ ' : '✘ ') + n); if (c) bien++; else { fallas++; if (x !== undefined) console.log('   ', JSON.stringify(x).slice(0, 600)); } };
await db.aplicar({ props: { PANEL_CLAVE: 'clave123' } });
const reg = await api('registrar', { negocio: 'Flores del Valle', nombre: 'Ana Mejía', giro: 'floristeria', whatsapp: '33130280', pin: '1234', ciudad: 'El Progreso' });
const nid = (await api('bootstrap', {}, reg.data.token)).data.negocioId.toLowerCase();
const hoyK = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Tegucigalpa' }).format(new Date());
const mas = (k, n) => { const t = new Date(k + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
let k = 0; const ev = async (p, o) => api('visita', { p, o: o || 'google', d: 'cel', v: 'persona' + String(1000 + (k++)) });
// 100 visitas repartidas: día -i recibe (i % 5) + 1 visitas durante 40 días
const plan = []; for (let i = 0; i < 40; i++) for (let j = 0; j <= i % 5; j++) plan.push(i);
for (const i of plan) { await ev(i % 3 ? 'tc-inicio' : 'tc-t-' + nid, i % 2 ? 'google' : 'bing'); }
for (let i = 0; i < 6; i++) await ev('tc-ir-' + nid);
const tabla = Object.keys(db.T).find(t => (db.T[t] || []).some(f => f && f.pagina === 'tc-inicio')); console.log('tabla de visitas:', tabla, Object.keys(db.T[tabla][0]).join(','));
const V = db.T[tabla].filter(f => /^tc-(inicio|t-)/.test(f.pagina)); V.forEach((f, i) => { f.fecha = mas(hoyK, -plan[i]) + f.fecha.slice(10); });
db.T[tabla].filter(f => /^tc-ir-/.test(f.pagina)).forEach((f, i) => { f.fecha = mas(hoyK, -(10 + i)) + f.fecha.slice(10); }); // clics en los días -10 a -15
for (let i = 0; i < 40; i++) { const f = mas(hoyK, -i); db.T.Buscadores = db.T.Buscadores || [];
  db.T.Buscadores.push({ id: 'g' + i, fecha: f, motor: 'google', consulta: '', impresiones: 10, clics: i % 4 ? 0 : 1, posicion: 12 }, { id: 'gq' + i, fecha: f, motor: 'google', consulta: 'tiendas en honduras', impresiones: 6, clics: i % 4 ? 0 : 1, posicion: 9 }, { id: 'b' + i, fecha: f, motor: 'bing', consulta: '', impresiones: 4, clics: 0, posicion: 0 }, { id: 'bq' + i, fecha: f, motor: 'bing', consulta: 'cierre de caja', impresiones: 3, clics: 0, posicion: 40 }); }
db.props.BUSCADORES_ESTADO = JSON.stringify({ cuando: new Date().toISOString(), google: { ok: true }, bing: { ok: true } });
const pt = (await api('panelLogin', { clave: 'clave123' })).data; const PT = pt && (pt.token || pt);
const pide = async d => (await api('panelCatrachas', d, PT, { panel: PT })).data;
const cuenta = (a, b) => plan.filter(i => i >= a && i <= b).length; // visitas entre hace a y hace b días
let x = await pide({ dias: 7 }); v('7 días sigue igual', x.visitas === cuenta(0, 6) && x.barras.length === 7 && !x.rango && x.hasta === hoyK, [x.visitas, cuenta(0, 6)]);
x = await pide({ dias: 30 }); v('30 días sigue igual', x.visitas === cuenta(0, 29) && x.barras.length === 30 && x.anterior === cuenta(30, 59), [x.visitas, x.anterior]);
x = await pide({ dias: 90 }); v('90 días: por semana y suma todo', x.visitas === 120 && x.barras[0].semana && x.barras.reduce((a, b) => a + b.n, 0) === 120, [x.visitas, x.barras.length]);
x = await pide({ desde: mas(hoyK, -15), hasta: mas(hoyK, -10) });
v('rango: solo cuenta las visitas de esas fechas', x.rango && x.dias === 6 && x.visitas === cuenta(10, 15) && x.desde === mas(hoyK, -15) && x.hasta === mas(hoyK, -10), [x.visitas, cuenta(10, 15), x.dias]);
v('rango: una barra por día y cuadran', x.barras.length === 6 && x.barras[0].k === mas(hoyK, -15) && x.barras[5].k === mas(hoyK, -10) && x.barras.reduce((a, b) => a + b.n, 0) === x.visitas, x.barras);
v('rango: compara con los 6 días de antes', x.anterior === cuenta(16, 21), [x.anterior, cuenta(16, 21)]);
v('rango: clics a tiendas del período', x.clics === 6, x.clics);
v('rango: buscadores solo de esas fechas', x.busc.motores.google.imp === 60 && x.busc.motores.bing.imp === 24 && x.busc.consultas.find(q => q.q === 'cierre de caja').imp === 18, x.busc.motores);
x = await pide({ desde: mas(hoyK, -3), hasta: mas(hoyK, -3) }); v('rango de un solo día', x.dias === 1 && x.visitas === cuenta(3, 3) && x.barras.length === 1 && x.clics === 0, [x.visitas, x.dias]);
x = await pide({ desde: mas(hoyK, -2), hasta: mas(hoyK, 5) }); v('«hasta» en el futuro se recorta a hoy', x.hasta === hoyK && x.dias === 3 && x.visitas === cuenta(0, 2), [x.hasta, x.dias]);
x = await pide({ desde: mas(hoyK, -2), hasta: mas(hoyK, -8) }); v('fechas al revés no rompen', x.dias === 1 && x.desde === x.hasta, [x.desde, x.hasta]);
x = await pide({ desde: mas(hoyK, -39), hasta: hoyK }); v('rango largo: por semana y cuadra', x.dias === 40 && x.visitas === 120 && x.barras[0].semana && x.barras.reduce((a, b) => a + b.n, 0) === 120 && x.barras[0].k === mas(hoyK, -39), [x.visitas, x.barras.length, x.barras[0]]);
x = await pide({ desde: '2020-01-01', hasta: hoyK }); v('máximo un año', x.dias === 366 && x.desde === mas(hoyK, -365), [x.dias, x.desde]);
x = await pide({ desde: 'x', hasta: '2026-13-99' }); v('fechas inválidas: cae a 30 días', !x.rango && x.dias === 30, [x.rango, x.dias]);
// Pantalla
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }); const ctx = await br.newContext({ viewport: { width: 430, height: 900 }, deviceScaleFactor: 2, timezoneId: 'America/Tegucigalpa' }); const pg = await ctx.newPage();
const errores = []; pg.on('pageerror', e => errores.push(e.message));
await pg.route(/^https?:\/\/(?!localhost).*/, async rt => { if (rt.request().url().indexOf('/functions/v1/api') < 0) return rt.abort(); const b = JSON.parse(rt.request().postData() || '{}'); const y = await api(b.action, b.data, b.token, { panel: b.panel }); rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(y) }); });
await pg.goto('http://localhost:8784/?panel'); await pg.waitForTimeout(1500);
const inp = pg.locator('input[type=password]').first(); await inp.fill('clave123'); await inp.press('Enter'); await pg.waitForTimeout(2500);
await pg.locator('#pn-tabs [data-k="mkt"]').click(); await pg.waitForTimeout(1000);
await pg.locator('[data-a="panelCatrachas"]').click(); await pg.waitForTimeout(1500);
v('las fechas empiezan escondidas', !(await pg.locator('#tc-f').isVisible()));
await pg.locator('#tc-d [data-d="0"]').click(); await pg.waitForTimeout(400);
v('«Elegir fechas» muestra Desde y Hasta con el período actual', await pg.locator('#tc-f').isVisible() && await pg.locator('#tc-f1').inputValue() === mas(hoyK, -29) && await pg.locator('#tc-f2').inputValue() === hoyK);
await pg.locator('#tc-f1').fill(mas(hoyK, -15)); await pg.locator('#tc-f2').fill(mas(hoyK, -10)); await pg.locator('#tc-fv').click(); await pg.waitForTimeout(1200);
let t = await pg.locator('#tc-c').textContent();
v('«Ver» carga el rango', new RegExp('Visitas\\s*' + cuenta(10, 15)).test(t) && /· 6 días/.test(t) && / al /.test(t), t.slice(0, 300));
await pg.screenshot({ path: OUT + '/rango-1.png' });
await pg.evaluate(() => { const h = [...document.querySelectorAll('#tc-c .pn-h')].find(e => /Cómo nos encuentran/.test(e.textContent)); h.scrollIntoView({ block: 'start' }); }); await pg.waitForTimeout(300);
v('buscadores del rango en pantalla', /Veces que saliste\s*84/.test(await pg.locator('#tc-b').textContent()), (await pg.locator('#tc-b').textContent()).slice(0, 200));
await pg.screenshot({ path: OUT + '/rango-2.png' });
await pg.locator('#tc-f1').fill(mas(hoyK, -2)); await pg.locator('#tc-f2').fill(mas(hoyK, -6)); await pg.locator('#tc-fv').click(); await pg.waitForTimeout(1000);
v('fechas al revés: las voltea', await pg.locator('#tc-f1').inputValue() === mas(hoyK, -6) && new RegExp('Visitas\\s*' + cuenta(2, 6)).test(await pg.locator('#tc-c').textContent()));
await pg.locator('#tc-d [data-d="7"]').click(); await pg.waitForTimeout(1000);
v('volver a 7 días esconde las fechas y recalcula', !(await pg.locator('#tc-f').isVisible()) && new RegExp('Visitas\\s*' + cuenta(0, 6)).test(await pg.locator('#tc-c').textContent()) && /a hoy/.test(await pg.locator('#tc-c').textContent()));
v('sin errores de JavaScript', !errores.length, errores);
console.log('bien', bien, 'fallas', fallas); await br.close(); web.close(); process.exit(0);
