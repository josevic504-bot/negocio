// Capturas y prueba en navegador de Sucursales (función en prueba «sucursales»)
// node capturas-sucursales.mjs <carpeta salida> <carpeta con index.html y Codigo.gs>
import { createRequire } from 'node:module';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createHash } from 'node:crypto';
import { crearServidor } from '../functions/api/servidor.js';
import { dbFalsa } from './db-falsa.mjs';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch (e) { pw = req(process.env.PLAYWRIGHT_PATH || 'playwright-core'); }
const OUT = process.argv[2] || '/tmp/cap-suc', RAIZ = process.argv[3] || new URL('../..', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const SRC = fs.readFileSync(RAIZ + '/Codigo.gs', 'utf8');
const grab = n => { const m = SRC.match(new RegExp('^const ' + n + ' = ([\\s\\S]*?);\\s*$', 'm')); return eval('(' + m[1] + ')'); };
const db = dbFalsa(grab('SCHEMA'), grab('SCHEMA_M'), grab('NUMS'), grab('BOOLS'));
const srv = crearServidor(SRC, db, { sha256: b => createHash('sha256').update(b).digest(), log: () => {}, urlArchivo: r => 'https://x/' + r, rutaDeUrl: () => null });
const api = (action, data, token, extra) => srv.atender(Object.assign({ action, token, data: data || {} }, extra || {}));
const PORT = 8774;
http.createServer((q, r) => { let f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.webp') ? 'image/webp' : f.endsWith('.png') ? 'image/png' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(d); }); }).listen(PORT);
let pas = 0, fal = 0; const ok = (n, c, d) => { if (c) { pas++; console.log('✓ ' + n); } else { fal++; console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 200) : '')); } };

const r0 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Moto Repuestos y Taller Javi', nombre: 'Javier', giro: 'repuestos', whatsapp: '33112244', pin: '1234', taller: 'si' });
const tok = r0.data.token;
await api('cargarEjemplos', {}, tok);
const neg = (await api('bootstrap', {}, tok)).data.negocioId;
await db.aplicar({ ops: [{ t: 'Licencias', op: 'upd', k: { id: neg }, row: { plus: 'si', estado: 'Activa', beta: 'sucursales' } }] });
await api('guardarSucursales', { lista: [{ nombre: 'Sucursal Centro', activa: true }] }, tok);
await api('guardarUsuario', { registro: { nombre: 'Kevin', usuario: '99001122', rol: 'cajero', tienda: 'S1' }, clave: '5555' }, tok);
const tk = (await api('login', { whatsapp: '99001122', pin: '5555' })).data.token;
const b0 = (await api('bootstrap', {}, tok)).data, prods = b0.productos.filter(p => p.tipo === 'producto' && p.activo && p.stock >= 5);
for (const p of prods.slice(0, 2)) await api('venta', { items: [{ productoId: p.id, cantidad: 1, precio: p.precio }], metodo: 'Efectivo', recibido: p.precio }, tok);

const br = await pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { executablePath: '/usr/bin/google-chrome' });
const errores = [];
async function pagina(token) {
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); const pg = await ctx.newPage();
  pg.on('pageerror', e => errores.push(String(e)));
  await pg.route(/^https?:\/\/(?!localhost).*/, async rt => { if (rt.request().url().indexOf('/functions/v1/api') < 0) return rt.abort(); const b = JSON.parse(rt.request().postData() || '{}'); const r = await api(b.action, b.data, b.token, { panel: b.panel }); rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(r) }); });
  await pg.addInitScript(t => { localStorage.setItem('gnvm@/|token', t); localStorage.setItem('gnvm@/|verVisto', '9.9.9'); }, token);
  await pg.goto('http://localhost:' + PORT + '/'); await pg.waitForTimeout(3500);
  await pg.addStyleTag({ content: '#toasts{display:none!important}' });
  return pg;
}
const shot = (pg, n) => pg.screenshot({ path: OUT + '/' + n + '.png' });
const vista = async (pg, v) => { await pg.evaluate(v => { cerrarHojas(); ir(v); }, v); await pg.waitForTimeout(1400); await pg.evaluate(() => cerrarHojas()); await pg.waitForTimeout(200); };

// ---------- Tarea 8: elegir local ----------
const app = await pagina(tok);
ok('al entrar, el dueño está en la principal sin que se le pregunte (1.9.128)', await app.evaluate(() => S.tienda === 'P' && !PILA.some(h => /¿Qué local quieres ver\?/.test(h.el.textContent))));
await shot(app, '00-dueno-entra-principal');
await app.evaluate(() => { cerrarHojas(); document.querySelector('.t-pill').click(); }); await app.waitForTimeout(1600);
const hoja0 = await app.evaluate(() => S.vista + '|' + document.getElementById('main').textContent);
ok('la píldora lleva al módulo Sucursales con «Ver los datos de un local»', /^sucursales\|/.test(hoja0) && /Ver los datos de un local/.test(hoja0) && /Sucursal Centro/.test(hoja0) && /Todos los locales juntos/.test(hoja0), hoja0.slice(0, 160));
await shot(app, '02-elegir-local');
await app.evaluate(() => { cerrarHojas(); aplicarTienda(''); ir('inicio'); }); await app.waitForTimeout(1400);
ok('píldora «Todos los locales»', await app.evaluate(() => /Todos los locales/.test((document.querySelector('.t-pill') || {}).textContent || '')));
await shot(app, '01-dueno-inicio');
await vista(app, 'ajustes');
const loc = await app.evaluate(() => { const s = document.getElementById('aj-sucursales'); return s ? [...s.querySelectorAll('.suc-n')].map(i => i.value).join('|') : ''; });
ok('Ajustes trae la sección Sucursales con sus locales', /Principal/.test(loc) && /Sucursal Centro/.test(loc), loc.slice(0, 120));
await app.evaluate(() => { const s = document.getElementById('aj-sucursales'); if (s) window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 70); }); await app.waitForTimeout(400);
await shot(app, '03-locales-ajustes');
await app.evaluate(() => { cerrarHojas(); formUsuario(null); }); await app.waitForTimeout(600);
const uf = await app.evaluate(() => { const t = PILA[PILA.length - 1].el.querySelector('#uf-t'); return t ? [...t.querySelectorAll('[data-t]')].map(b => b.dataset.t + ':' + b.textContent.trim()) : []; });
ok('el formulario de usuario deja escoger Principal o la sucursal', uf.some(x => x.startsWith('P:') && /Principal/.test(x)) && uf.some(x => x.startsWith('S1:') && /Sucursal Centro/.test(x)), uf);
await app.evaluate(() => cerrarHojas());
await app.evaluate(() => aplicarTienda('S1')); await app.waitForTimeout(1500);
const st = await app.evaluate(() => { const p = S.productos.find(x => x.tipo === 'producto' && x.activo); return { s: p.stock, tienda: S.tienda }; });
ok('al pasar a la sucursal, la existencia es la de la sucursal (0)', st.tienda === 'S1' && st.s === 0, st);
// ---------- Kevin ----------
const kev = await pagina(tk);
await kev.evaluate(() => cerrarHojas()); await kev.waitForTimeout(400);
ok('Kevin no puede cambiar de local', await kev.evaluate(() => !document.querySelector('[data-a="cambiarTienda"]')));
ok('Kevin ve su local en la píldora', await kev.evaluate(() => /Sucursal Centro/.test((document.querySelector('.t-pill') || {}).textContent || '')));
await shot(kev, '04-kevin-inicio');
globalThis.CAP = { app, kev, api, tok, tk, neg, db, ok, shot, vista, errores };
if (process.env.PASO9) { const m = await import(process.env.PASO9); await m.default(globalThis.CAP); }
globalThis.CAP.pagina = pagina;
if (process.env.PASO10) { const m = await import(process.env.PASO10); await m.default(globalThis.CAP); }
ok('sin errores de JavaScript', !errores.length, errores.slice(0, 3));
console.log(`\n${pas} pasadas, ${fal} fallidas`);
await br.close(); process.exit(fal ? 1 : 0);
