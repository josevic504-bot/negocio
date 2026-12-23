// 1.9.134: el producto acepta 2 fotos (principal + «Foto 2»), se cambia el orden, se quitan, y la tienda en línea las desliza
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/75-dos-fotos.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db, OUT } from './base.mjs';
import fs from 'node:fs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Carwash Brillo Total', nombre: 'Kevin', giro: 'variedades', whatsapp: '98761299', pin: '1234' });
const tok = r.data.token, nid = db.T.Licencias[0].id;
await db.aplicar({ ops: [{ t: 'Licencias', op: 'upd', k: { id: nid }, row: { maxFotos: 2 } }] }); // los negocios nuevos empiezan con 1 (22-dic-2026)
await api('guardar', { entidad: 'Productos', registro: { nombre: 'Lavado completo', categoria: 'Lavados', precio: 350, costo: 100, tipo: 'servicio', activo: true, tienda: true } }, tok);
const M = new URL('../../../muestra/', import.meta.url);
fs.copyFileSync(new URL('lavado-y-aspirado.webp', M), '/tmp/f1.webp'); fs.copyFileSync(new URL('lavado-completo-motor-incluido.webp', M), '/tmp/f2.webp');
const prod = () => db.T.Productos.find(p => p.nombre === 'Lavado completo');
// ---- Formulario (celular)
const pg = await nuevaPagina({ token: tok, tactil: true });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500); await pg.texto('Omitir').catch(() => {});
await pg.evaluate(() => formProducto(S.productos.find(p => p.nombre === 'Lavado completo'))); await pg.waitForTimeout(800);
ok('Sin fotos: no aparece aún el espacio «Foto 2»', (await pg.locator('#pf-f2').count()) === 0 && (await pg.locator('#pf-cam').count()) === 1);
await pg.locator('#pf-cam').setInputFiles('/tmp/f1.webp'); await pg.waitForTimeout(800);
ok('Con 1 foto: sale el espacio «Foto 2» y los botones siguen', (await pg.locator('#pf-img img').count()) === 1 && (await pg.locator('#pf-f2').count()) === 1 && await pg.locator('label', { has: pg.locator('#pf-cam') }).isVisible());
await pg.evaluate(() => document.querySelector('#pf-img').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(200);
await pg.screenshot({ path: OUT + '/75-una-foto.png' });
await pg.locator('#pf-f2').setInputFiles('/tmp/f2.webp'); await pg.waitForTimeout(800);
ok('Con 2 fotos: se ven las dos, se esconden los botones y sale «Hacer principal»', (await pg.locator('#pf-img img').count()) === 2 && !(await pg.locator('label', { has: pg.locator('#pf-cam') }).isVisible()) && await pg.locator('#pf-prin').isVisible() && (await pg.locator('#pf-f2').count()) === 0);
await pg.screenshot({ path: OUT + '/75-dos-fotos.png' });
await pg.locator('button', { hasText: 'Guardar cambios' }).last().click(); await pg.waitForTimeout(1500);
const p1 = prod();
ok('Se guarda con foto y foto2', !!p1.foto && !!p1.foto2 && p1.foto !== p1.foto2, JSON.stringify({ f: p1.foto, f2: p1.foto2 }));
// Cambiar el orden: no se borra ninguna foto
const [a, b] = [p1.foto, p1.foto2];
await pg.evaluate(() => formProducto(S.productos.find(p => p.nombre === 'Lavado completo'))); await pg.waitForTimeout(800);
ok('Al editar, vuelven las 2 fotos', (await pg.locator('#pf-img img').count()) === 2);
await pg.locator('#pf-prin').click(); await pg.waitForTimeout(300);
await pg.locator('button', { hasText: 'Guardar cambios' }).last().click(); await pg.waitForTimeout(1500);
ok('«Hacer principal» cambia el orden en el servidor', prod().foto === b && prod().foto2 === a);
// Quitar la principal: la foto 2 pasa a ser la principal
await pg.evaluate(() => formProducto(S.productos.find(p => p.nombre === 'Lavado completo'))); await pg.waitForTimeout(800);
await pg.locator('#pf-img [data-a="pfQuitarFoto"][data-i="0"]').click(); await pg.waitForTimeout(300);
ok('Quitar la principal deja 1 foto y vuelve el espacio «Foto 2»', (await pg.locator('#pf-img img').count()) === 1 && (await pg.locator('#pf-f2').count()) === 1);
await pg.locator('button', { hasText: 'Guardar cambios' }).last().click(); await pg.waitForTimeout(1500);
ok('La que quedó es ahora la principal y foto2 queda vacía', prod().foto === a && !prod().foto2);
// Servidor: si llega solo foto2 sin principal, se vuelve la principal
const sv = await api('guardar', { entidad: 'Productos', registro: { id: prod().id, foto: '', foto2: a } }, tok);
ok('Servidor: sin principal, la foto 2 sube a principal', sv.ok && prod().foto === a && !prod().foto2, JSON.stringify(sv).slice(0, 200));
// ---- Tienda en línea con 2 fotos (fotos de muestra)
const d64 = f => 'data:image/webp;base64,' + fs.readFileSync(f).toString('base64');
Object.assign(prod(), { foto: d64('/tmp/f1.webp'), foto2: d64('/tmp/f2.webp') });
const t = await nuevaPagina({});
await t.goto('http://localhost:8765/?tienda=' + nid); await t.waitForTimeout(2500);
ok('Catálogo: la tarjeta lleva la marca «📷 2»', (await t.locator('.pc .f2n').count()) === 1);
await t.screenshot({ path: OUT + '/75-tienda-catalogo.png' });
await t.evaluate(id => document.querySelector(`[data-p="${id}"]`).click(), prod().id); await t.waitForTimeout(900);
ok('Producto abierto: 2 fotos, contador 1 / 2 y 2 miniaturas', (await t.locator('.pg-tr img').count()) === 2 && (await t.locator('.pg-n').innerText()) === '1 / 2' && (await t.locator('.pg-mi button').count()) === 2);
await t.screenshot({ path: OUT + '/75-tienda-producto.png' });
await t.locator('.pg-mi button[data-pg="1"]').click(); await t.waitForTimeout(900);
ok('Tocar la 2.ª miniatura pasa a la foto 2', (await t.locator('.pg-n').innerText()) === '2 / 2' && await t.locator('.pg-mi button[data-pg="1"]').evaluate(e => e.classList.contains('on')));
await t.screenshot({ path: OUT + '/75-tienda-foto2.png' });
// Con una sola foto, el producto se ve como antes (sin galería)
Object.assign(prod(), { foto2: '' });
const t2 = await nuevaPagina({});
await t2.goto('http://localhost:8765/?tienda=' + nid); await t2.waitForTimeout(2500);
await t2.evaluate(id => document.querySelector(`[data-p="${id}"]`).click(), prod().id); await t2.waitForTimeout(900);
ok('Con 1 foto: sin galería ni marca, igual que antes', (await t2.locator('.pg').count()) === 0 && (await t2.locator('.prod-big .ph img').count()) === 1);
await cerrar();
