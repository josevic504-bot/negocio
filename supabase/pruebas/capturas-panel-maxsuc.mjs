// Capturas: modo soporte, mensaje en Inicio, pago de licencia con comprobante y el Panel
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createHash } from 'node:crypto';
import { crearServidor } from '../functions/api/servidor.js';
import { dbFalsa } from './db-falsa.mjs';
const RAIZ = process.argv[3], OUT = process.argv[2], RECIBO = process.argv[4];
const SRC = fs.readFileSync(RAIZ + '/Codigo.gs', 'utf8');
const grab = n => { const m = SRC.match(new RegExp('^const ' + n + ' = ([\\s\\S]*?);\\s*$', 'm')); return eval('(' + m[1] + ')'); };
const db = dbFalsa(grab('SCHEMA'), grab('SCHEMA_M'), grab('NUMS'), grab('BOOLS'));
const fotos = {}; db.efecto = async e => { if (e.subir) fotos[e.subir.ruta] = Buffer.from(e.subir.b64, 'base64'); };
const srv = crearServidor(SRC, db, { sha256: b => createHash('sha256').update(b).digest(), log: () => {}, urlArchivo: r => 'http://localhost:8781/__f/' + r, rutaDeUrl: u => (u.split('/__f/')[1] || null) });
const api = (action, data, token, extra) => srv.atender(Object.assign({ action, token, data: data || {} }, extra || {}));
const web = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u.startsWith('/__f/')) { r.writeHead(200, { 'Content-Type': 'image/jpeg' }); r.end(fotos[u.slice(5)] || ''); return; }
  let f = path.join(RAIZ, u); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.webp') ? 'image/webp' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream' }); r.end(d); }); }).listen(8781);
await db.aplicar({ props: { PANEL_CLAVE: 'clave123' } });
const tok = (await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Moto Repuestos y Taller Javi', nombre: 'Javier', giro: 'repuestos', whatsapp: '33112299', pin: '1234' })).data.token;
await api('cargarEjemplos', {}, tok);
const neg = (await api('bootstrap', {}, tok)).data.negocioId;
await db.aplicar({ ops: [{ t: 'Licencias', op: 'upd', k: { id: neg }, row: { plus: 'si', estado: 'Activa' } }] });
const pt = (await api('panelLogin', { clave: 'clave123' })).data.token;
const P = (a, d) => srv.atender({ action: a, panel: pt, data: d || {} });
await P('panelBeta', { clave: 'sucursales', id: neg, on: true });
await api('guardarSucursales', { lista: [{ nombre: 'Sucursal Centro', activa: true }] }, tok);
const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
let errs = 0;
async function pagina(init, arg) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); const pg = await ctx.newPage();
  pg.on('pageerror', e => { errs++; console.log('ERROR JS:', e.message); });
  await pg.route(/^https?:\/\/(?!localhost).*/, async rt => { if (rt.request().url().indexOf('/functions/v1/api') < 0) return rt.abort(); const b = JSON.parse(rt.request().postData() || '{}'); const r = await api(b.action, b.data, b.token, { panel: b.panel }); await rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r) }); });
  if (init) await pg.addInitScript(init, arg); return pg;
}
// Panel: ficha del negocio, subir a 2 sucursales
let pg = await pagina(); await pg.goto('http://localhost:8781/?panel'); await pg.waitForTimeout(1500);
const inp = pg.locator('input[type=password]').first(); await inp.fill('clave123'); await inp.press('Enter'); await pg.waitForTimeout(2500);
await pg.evaluate(id => panelFicha(id), neg); await pg.waitForTimeout(1800);
await pg.evaluate(() => { const b = document.querySelector('[data-gf="3"]'); if (b) b.click(); }); await pg.waitForTimeout(600);
await pg.evaluate(() => { const e = document.querySelector('[data-a="pMaxSuc"]'); if (e) e.closest('.li').scrollIntoView({ block: 'center' }); }); await pg.waitForTimeout(500);
await pg.evaluate(() => document.querySelector('[data-a="pMaxSuc"][data-d="1"]').click()); await pg.waitForTimeout(1200);
await pg.addStyleTag({ content: '#toasts{display:none!important}' });
await pg.screenshot({ path: OUT + '/m1-panel-ficha.png' });
const lic = db.T.Licencias.find(l => l.id === neg);
console.log(Number(lic.maxSuc) === 2 ? '✓ el Panel subió a 2' : '✗ maxSuc ' + lic.maxSuc);
// App del dueño: Ajustes › Sucursales con su límite
pg = await pagina(t => { localStorage.setItem('gnvm@/|token', t); localStorage.setItem('gnvm@/|verVisto', '9.9.9'); }, tok);
await pg.goto('http://localhost:8781/'); await pg.waitForTimeout(3500); await pg.addStyleTag({ content: '#toasts{display:none!important}' });
await pg.evaluate(() => { cerrarHojas(); ir('ajustes'); }); await pg.waitForTimeout(1500); await pg.evaluate(() => cerrarHojas());
await pg.evaluate(() => { const s = document.getElementById('aj-sucursales'); if (s) window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 70); }); await pg.waitForTimeout(400);
const t1 = await pg.evaluate(() => (document.getElementById('aj-sucursales') || {}).textContent || '');
console.log(/puede tener 2 sucursales/.test(t1) && /usas 1/.test(t1) ? '✓ Ajustes dice 2 · usas 1' : '✗ ' + t1.slice(0, 200));
await pg.screenshot({ path: OUT + '/m2-ajustes-con-espacio.png' });
await api('guardarSucursales', { lista: [{ nombre: 'Sucursal Norte', activa: true }] }, tok);
await pg.evaluate(() => { location.reload(); }); await pg.waitForTimeout(3500); await pg.addStyleTag({ content: '#toasts{display:none!important}' });
await pg.evaluate(() => { cerrarHojas(); ir('ajustes'); }); await pg.waitForTimeout(1500); await pg.evaluate(() => cerrarHojas());
await pg.evaluate(() => { const s = document.getElementById('aj-sucursales'); if (s) window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 70); }); await pg.waitForTimeout(400);
const t2 = await pg.evaluate(() => (document.getElementById('aj-sucursales') || {}).textContent || '');
console.log(/escríbenos/.test(t2) ? '✓ al llegar al límite pide escribir a Molina' : '✗ ' + t2.slice(0, 200));
await pg.screenshot({ path: OUT + '/m3-ajustes-en-el-limite.png' });
console.log(errs ? '✗ errores JS ' + errs : '✓ sin errores JS');
await br.close(); web.close(); process.exit(0);
