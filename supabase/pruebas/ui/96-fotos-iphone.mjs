// Fotos en iPhone: el programa las guarda y no las vuelve a bajar al redibujar (sw.js). El servidor de fotos simulado responde «no-store» para imitar a Safari.
import { api, db, nuevaPagina, ok, cerrar } from './base-sw.mjs'; import https from 'node:https'; import fs from 'node:fs';
const N = 12, img = fs.readFileSync(new URL('../../../muestra/arroz-1-lb.webp', import.meta.url)); let ped = {}, buenas = 0, total = 0, grandes = 0;
https.createServer({ key: fs.readFileSync('/tmp/k.pem'), cert: fs.readFileSync('/tmp/c.pem') }, (q, r) => {
  if (!/\/storage\//.test(q.url)) { r.writeHead(404); return r.end(); }
  total++; ped[q.url] = (ped[q.url] || 0) + 1; if (/p3_m\.jpg/.test(q.url) || (/\/p5/.test(q.url) && !global.sana)) { r.writeHead(404, { 'Access-Control-Allow-Origin': '*' }); return r.end(); } if (!/_m\.jpg/.test(q.url)) grandes++;
  buenas++; setTimeout(() => { r.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); r.end(img); }, 60);
}).listen(8443);
const tok = (await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Boutique Valentina', nombre: 'Valentina Mejía', giro: 'boutique', whatsapp: '99990000', pin: '1234' })).data.token, neg = (await api('bootstrap', {}, tok)).data.negocioId;
await db.aplicar({ ops: [{ t: 'Licencias', op: 'upd', k: { id: neg }, row: { plus: 'si', estado: 'Activa' } }] });
for (let i = 0; i < N; i++) { const x = await api('guardar', { entidad: 'Productos', registro: { tipo: 'producto', activo: true, nombre: 'Blusa ' + (10 + i), categoria: 'Blusas', precio: 100 + i, costo: 50, stock: 5 } }, tok); db.T.Productos.find(p => p.id === x.data.id).foto = `https://qvhtlezxjklhwlnvexje.supabase.co/storage/v1/object/public/archivos/${neg}/p${i}.jpg`; }
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', AND = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36';
async function corre(nom, ua) {
  const pg = await nuevaPagina({ token: tok, ua }), w = ms => pg.waitForTimeout(ms);
  await pg.route(/\/storage\/v1\/object\/public\//, rt => rt.continue());
  await pg.addInitScript(() => localStorage.setItem('gnvm@/|swPrueba', '1'));
  await pg.goto('http://localhost:8765/'); await w(3000); await pg.reload(); await w(2000); await pg.evaluate(() => cerrarHojas());
  const cdp = await pg.context().newCDPSession(pg); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); // como Safari: cada redibujo vuelve a pedir
  const ctl = await pg.evaluate(() => !!navigator.serviceWorker.controller); ped = {}; total = 0; grandes = 0; buenas = 0;
  await pg.ir('vender'); await w(800); const primera = buenas;
  for (let i = 0; i < 10; i++) { await pg.evaluate(() => pintarGridVenta()); await w(250); }
  await pg.ir('productos'); await w(600); const trasRedibujar = buenas;
  const vis = await pg.evaluate(() => [...document.querySelectorAll('#p-list img')].filter(i => i.complete && i.naturalWidth > 0).length);
  await pg.reload(); await w(2000); await pg.evaluate(() => cerrarHojas()); await pg.ir('vender'); await w(800);
  const r = { ctl, primera, trasRedibujar, trasReabrir: buenas, vis, caches: await pg.evaluate(async () => [await caches.keys(), (await caches.has('gnvm-fotos-1')) ? (await (await caches.open('gnvm-fotos-1')).keys()).length : 0]) };
  console.log(nom, JSON.stringify(r)); return { pg, r };
}
const esAnd = process.env.UA === AND, { pg, r } = await corre(esAnd ? 'Android' : 'iPhone', process.env.UA || IOS);
if (esAnd) ok('Android: sin cambios (no guarda aparte)', r.caches[1] === 0 && r.vis === N - 1, JSON.stringify(r));
else if (!process.env.ANTES) {
  ok('iPhone: el programa controla la página', r.ctl); ok('iPhone: redibujar no vuelve a bajar las fotos buenas', r.trasRedibujar === r.primera, r.primera + ' → ' + r.trasRedibujar); ok('iPhone: al reabrir tampoco', r.trasReabrir === r.primera, r.trasReabrir); ok('iPhone: todas las fotos se ven (también la que no tiene miniatura)', r.vis === N - 1, r.vis); // p5 está caída a propósito
  global.sana = 1; await pg.reload(); await pg.waitForTimeout(2500); await pg.evaluate(() => cerrarHojas()); await pg.ir('productos'); await pg.waitForTimeout(700); ok('iPhone: una foto que falló por un corte vuelve a salir', await pg.evaluate(() => [...document.querySelectorAll('#p-list img')].filter(i => i.complete && i.naturalWidth > 0).length) === N);
  await pg.evaluate(() => { const d = document.createElement('button'); document.body.append(d); setTimeout(() => ACC.actualizarApp(d), 50); }); await pg.waitForTimeout(3500);
  ok('iPhone: el botón «Actualizar» no borra las fotos', await pg.evaluate(() => caches.has('gnvm-fotos-1')));
}
await cerrar(); process.exit(0);
