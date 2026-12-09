// 1.9.114: la foto del producto ofrece «Tomar foto» (cámara) y «Galería» en celular; «Subir foto» en computadora
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/67-foto-camara.mjs
import { nuevaPagina, ok, cerrar, esperar, api, OUT } from './base.mjs';
import fs from 'node:fs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Variedades Sofía', nombre: 'Sofía', giro: 'variedades', whatsapp: '98761234', pin: '1234' });
const tok = r.data.token;
await api('guardar', { entidad: 'Productos', registro: { nombre: 'Mochila escolar', categoria: 'Útiles', precio: 130, costo: 100, stock: 50, tipo: 'producto', activo: true } }, tok);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8Dwn4GBgYGJgYGBAQAQBwEB3n7ZJQAAAABJRU5ErkJggg==', 'base64');
fs.writeFileSync('/tmp/foto-prueba.png', png);
// Celular
const pg = await nuevaPagina({ token: tok, tactil: true });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500); await pg.texto('Omitir').catch(() => {});
await pg.evaluate(() => formProducto()); await pg.waitForTimeout(800);
const cam = pg.locator('#pf-cam');
ok('Celular: botón «Tomar foto» con la cámara', (await cam.count()) === 1 && (await cam.getAttribute('capture')) === 'environment' && /Tomar foto/.test(await pg.locator('label', { has: cam }).innerText()));
ok('Celular: botón «Galería» sin cámara forzada', (await pg.locator('#pf-file').count()) === 1 && (await pg.locator('#pf-file').getAttribute('capture')) === null && /Galería/.test(await pg.locator('label', { has: pg.locator('#pf-file') }).innerText()));
await pg.evaluate(() => document.querySelector('#pf-cam').closest('.row').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(300);
await pg.screenshot({ path: OUT + '/67-foto-celular.png' });
await cam.setInputFiles('/tmp/foto-prueba.png'); await pg.waitForTimeout(800);
ok('Celular: la foto de la cámara aparece en el producto', (await pg.locator('#pf-img img').count()) === 1 && (await pg.locator('#pf-img [data-a="pfQuitarFoto"]').count()) === 1);
await pg.locator('[data-a="pfQuitarFoto"]').click(); await pg.waitForTimeout(200);
await pg.locator('#pf-file').setInputFiles('/tmp/foto-prueba.png'); await pg.waitForTimeout(800);
ok('Celular: la foto de la galería también se pone', (await pg.locator('#pf-img img').count()) === 1);
// Editar un producto existente y guardarlo con foto
await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
await pg.evaluate(() => formProducto(S.productos.find(p => p.nombre === 'Mochila escolar'))); await pg.waitForTimeout(800);
await pg.locator('#pf-cam').setInputFiles('/tmp/foto-prueba.png'); await pg.waitForTimeout(800);
await pg.locator('button', { hasText: 'Guardar cambios' }).last().click(); await pg.waitForTimeout(1500);
ok('Celular: el producto se guarda con la foto tomada', await pg.evaluate(() => !!S.productos.find(p => p.nombre === 'Mochila escolar').foto));
// Computadora
const pc = await nuevaPagina({ token: tok, pc: true });
await pc.goto('http://localhost:8765/'); await esperar(pc, 8000); await pc.waitForTimeout(500); await pc.texto('Omitir').catch(() => {});
await pc.evaluate(() => formProducto()); await pc.waitForTimeout(800);
ok('Computadora: un solo botón «Subir foto», sin cámara', (await pc.locator('#pf-cam').count()) === 0 && /Subir foto/.test(await pc.locator('label', { has: pc.locator('#pf-file') }).innerText()));
await cerrar();
