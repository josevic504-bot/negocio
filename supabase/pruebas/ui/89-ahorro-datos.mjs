// Ahorro de datos (2026-12-20): miniaturas en listas y catálogo (con respaldo a la foto grande) y tienda guardada en el teléfono
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/89-ahorro-datos.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db, OUT } from './base.mjs';
import fs from 'node:fs';
const PUB = 'https://qvhtlezxjklhwlnvexje.supabase.co/storage/v1/object/public/archivos/';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Boutique Miniatura', nombre: 'Ana', giro: 'variedades', whatsapp: '98761777', pin: '1234' });
const tok = r.data.token, nid = db.T.Licencias[0].id;
await api('cargarEjemplos', {}, tok);
await api('guardar', { entidad: 'Config', registro: { tienda: 'si' } }, tok);
const A = (await api('guardar', { entidad: 'Productos', registro: { nombre: 'Blusa con miniatura', categoria: 'Ropa', precio: 350, tipo: 'producto', stock: 5, activo: true, tienda: true } }, tok)).data;
const B = (await api('guardar', { entidad: 'Productos', registro: { nombre: 'Falda foto vieja', categoria: 'Ropa', precio: 420, tipo: 'producto', stock: 5, activo: true, tienda: true } }, tok)).data;
// Fotos en Storage: A tiene su miniatura; B es una foto vieja sin miniatura (debe caer a la grande)
db.T.Productos.find(p => p.id === A.id).foto = PUB + nid + '/aaa.jpg';
db.T.Productos.find(p => p.id === B.id).foto = PUB + nid + '/bbb.jpg';
const pedidas = [];
async function fotos(pg) {
  await pg.route(/storage\/v1\/object\/public\/archivos\//, rt => { const u = rt.request().url(); pedidas.push(u.split('/').pop());
    const f = /aaa_m\.jpg$/.test(u) ? '/tmp/fA_m.jpg' : /aaa\.jpg$/.test(u) ? '/tmp/fA.jpg' : /bbb\.jpg$/.test(u) ? '/tmp/fB.jpg' : null;
    if (!f) return rt.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"not_found"}' });
    rt.fulfill({ status: 200, contentType: 'image/jpeg', body: fs.readFileSync(f) }); });
}
const apiResp = [];
// ---- Tienda pública
const t = await nuevaPagina({});
await fotos(t);
t.on('response', async x => { if (x.url().indexOf('functions/v1/api') >= 0) { try { const b = JSON.parse(x.request().postData() || '{}'); if (b.action === 'tiendaInfo') apiResp.push({ envio: b.data, r: await x.json() }); } catch (e) {} } });
await t.goto('http://localhost:8765/?tienda=' + nid); await t.waitForTimeout(2500);
await t.evaluate(() => { const b = [...document.querySelectorAll('button, a')].find(e => /Ver catálogo/.test(e.innerText || '')); if (b) b.click(); }); await t.waitForTimeout(1500);
await t.evaluate(() => document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; })); await t.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await t.waitForTimeout(1200);
const cardA = await t.evaluate(id => { const i = document.querySelector(`[data-p="${id}"] .ph img, [data-add="${id}"]`)?.closest('.pc, .sp-card')?.querySelector('.ph img') || [...document.querySelectorAll('.ph img')].find(x => /aaa/.test(x.src)); return i ? { src: i.src, w: i.naturalWidth } : null; }, A.id);
ok('Catálogo: la tarjeta usa la miniatura «aaa_m.jpg» y se ve', cardA && /aaa_m\.jpg$/.test(cardA.src) && cardA.w > 0, JSON.stringify(cardA));
const cardB = await t.evaluate(() => { const i = [...document.querySelectorAll('.ph img')].find(x => /bbb/.test(x.src)); return i ? { src: i.src, w: i.naturalWidth } : null; });
ok('Catálogo: foto vieja sin miniatura cae a la grande y se ve', cardB && /bbb\.jpg$/.test(cardB.src) && cardB.w > 0, JSON.stringify(cardB));
ok('Catálogo: la foto grande de A no se bajó para la tarjeta', !pedidas.includes('aaa.jpg'), pedidas.join(','));
await t.evaluate(() => { const i = [...document.querySelectorAll('.ph img')].find(x => /aaa/.test(x.src)); i && i.scrollIntoView({ block: 'center' }); }); await t.waitForTimeout(400);
await t.screenshot({ path: OUT + '/89-catalogo-miniaturas.png' });
// Abrir el producto: foto grande
await t.evaluate(() => { const i = [...document.querySelectorAll('.ph img')].find(x => /aaa/.test(x.src)); i.closest('.pc, .sp-card, [data-p]').click(); }); await t.waitForTimeout(1200);
const big = await t.evaluate(() => { const i = document.querySelector('.prod-big img'); return i ? { src: i.src, w: i.naturalWidth } : null; });
ok('Producto abierto: muestra la foto grande «aaa.jpg»', big && /aaa\.jpg$/.test(big.src) && big.w > 0, JSON.stringify(big));
await t.screenshot({ path: OUT + '/89-producto-abierto.png' });
// Tienda guardada: al volver, el servidor responde «igual»
ok('1.ª visita: tienda completa con huella', apiResp.length >= 1 && apiResp[0].r.data && apiResp[0].r.data.ver && apiResp[0].r.data.productos && !apiResp[0].envio.ver, JSON.stringify(apiResp.map(x => x.envio)));
await t.reload(); await t.waitForTimeout(2500);
const seg = apiResp[apiResp.length - 1];
ok('2.ª visita: manda la huella y recibe «igual»', seg && seg.envio.ver === apiResp[0].r.data.ver && seg.r.data.igual === 1, JSON.stringify(seg && { e: seg.envio, r: seg.r.data }));
ok('2.ª visita: la tienda se ve completa igual', /Boutique Miniatura/.test(await t.locator('body').innerText()) && /Ver catálogo/.test(await t.locator('body').innerText()));
console.log('   tamaño: 1.ª visita', JSON.stringify(apiResp[0].r).length, 'bytes · 2.ª visita', JSON.stringify(seg.r).length, 'bytes');
// Cambia un precio: la siguiente visita trae la tienda nueva
await api('guardar', { entidad: 'Productos', registro: { id: A.id, precio: 399 } }, tok);
await t.reload(); await t.waitForTimeout(2500);
const ter = apiResp[apiResp.length - 1];
ok('Cambió un precio → la tienda se baja completa', ter && !ter.r.data.igual && ter.r.data.productos.find(p => p.id === A.id).precio == 399);
await t.evaluate(() => { const b = [...document.querySelectorAll('button, a')].find(e => /Ver catálogo/.test(e.innerText || '')); if (b) b.click(); }); await t.waitForTimeout(1200);
ok('…y se ve el precio nuevo L 399', /399/.test(await t.locator('body').innerText()));
// Guardado dañado: no se rompe
await t.evaluate(nid => { for (const k of Object.keys(localStorage)) if (/tinfo_/.test(k)) localStorage.setItem(k, '{malo'); }, nid);
await t.reload(); await t.waitForTimeout(2500);
ok('Guardado dañado en el teléfono: la tienda abre igual', /Boutique Miniatura/.test(await t.locator('body').innerText()));
// ---- Programa del negocio: subir foto manda la miniatura
const pg = await nuevaPagina({ token: tok, tactil: true });
await fotos(pg);
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500); await pg.texto('Omitir').catch(() => {});
db.efectos = [];
await pg.evaluate(id => formProducto(S.productos.find(p => p.id === id)), A.id); await pg.waitForTimeout(800);
await pg.locator('#pf-img [data-a="pfQuitarFoto"][data-i="0"]').click().catch(() => {}); await pg.waitForTimeout(300);
await pg.locator('#pf-cam').setInputFiles('/tmp/foto-grande.jpg'); await pg.waitForTimeout(1000);
await pg.locator('button', { hasText: 'Guardar cambios' }).last().click(); await pg.waitForTimeout(1800);
const sub = (db.efectos || []).filter(e => e.subir);
ok('Programa: al subir una foto se guardan la foto y su miniatura «_m.jpg»', sub.length === 2 && sub[1].subir.ruta === sub[0].subir.ruta.replace(/\.jpg$/, '_m.jpg'), JSON.stringify(sub.map(x => x.subir.ruta)));
if (sub.length === 2) {
  const kbG = Math.round(sub[0].subir.b64.length * 3 / 4 / 1024), kbM = Math.round(sub[1].subir.b64.length * 3 / 4 / 1024);
  fs.writeFileSync('/tmp/mini-subida.jpg', Buffer.from(sub[1].subir.b64, 'base64'));
  console.log('   foto grande', kbG, 'KB · miniatura', kbM, 'KB');
  ok('La miniatura pesa mucho menos que la grande', kbM * 3 < kbG, kbG + ' / ' + kbM);
}
// Vender: la cuadrícula usa la miniatura
db.T.Productos.find(p => p.id === A.id).foto = PUB + nid + '/aaa.jpg';
await pg.evaluate(() => location.reload()); await esperar(pg, 8000); await pg.waitForTimeout(800);
await pg.ir('vender'); await pg.waitForTimeout(800);
await pg.evaluate(() => document.querySelectorAll('img').forEach(i => { i.loading = 'eager'; })); await pg.waitForTimeout(800);
const vend = await pg.evaluate(() => [...document.querySelectorAll('.pc .ph img')].map(i => i.src.split('/').pop()));
ok('Vender: la cuadrícula pide la miniatura', vend.includes('aaa_m.jpg'), vend.join(','));
await cerrar();
