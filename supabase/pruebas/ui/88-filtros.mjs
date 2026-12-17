// Filtros: todas las opciones a la vista; con muchas categorías, 2 filas y «Ver todas» · cd supabase/pruebas && OUT=/ruta node ui/88-filtros.mjs
import { nuevaPagina, ok, cerrar, api } from './base.mjs';
const t = (await api('registrar', { ciudad: 'Choloma', negocio: 'Variedades Filtros', nombre: 'Rosa', giro: 'variedades', whatsapp: '33110001', pin: '1234' })).data.token;
const CAT = ['Abarrotes', 'Bebidas y refrescos', 'Limpieza del hogar', 'Cuidado personal', 'Golosinas y churros', 'Papelería', 'Juguetería', 'Accesorios de celular', 'Zapatos'];
for (const c of CAT) await api('guardar', { entidad: 'Productos', registro: { nombre: 'Artículo ' + c, categoria: c, precio: 50, costo: 30, stock: 9, tipo: 'producto', activo: true, tienda: true } }, t);
const p = await nuevaPagina({ token: t }); await p.setViewportSize({ width: 360, height: 780 }); await p.goto('http://localhost:8765/'); await p.waitForTimeout(2600);
const cortan = () => p.evaluate(() => [...document.querySelectorAll('.chips,.seg')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 2).length);
const seVe = txt => p.evaluate(txt => { const c = document.getElementById('v-cats'), b = [...c.children].find(x => x.innerText.trim() === txt), r = b.getBoundingClientRect(), k = c.getBoundingClientRect(); return r.bottom <= k.bottom + 1 && r.right <= innerWidth; }, txt);
for (const v of ['ventas', 'reportes', 'productos', 'gastos', 'pedidos', 'vender']) { await p.ir(v); await p.waitForTimeout(300); ok(v + ': nada se corta de lado', await cortan() === 0); }
ok('con muchas categorías salen 2 filas y «Ver todas»', await p.locator('#v-cats.cerr').count() === 1 && /Ver todas \(\d+\)/.test(await p.locator('.chips-mas').innerText())); ok('la última no se ve todavía', !(await seVe('Zapatos')));
await p.locator('.chips-mas').click(); ok('«Ver todas» las muestra todas', await seVe('Zapatos') && /Ver menos/.test(await p.locator('.chips-mas').innerText())); await p.cap('abierta');
await p.locator('#v-cats .chip', { hasText: 'Zapatos' }).click(); await p.waitForTimeout(400); ok('filtra', /Artículo Zapatos/.test(await p.txt()) && !/Artículo Papelería/.test(await p.txt())); ok('sigue abierta al elegir', await p.locator('#v-cats.cerr').count() === 0);
await p.locator('.chips-mas').click(); ok('al cerrarla, la elegida queda a la vista', await p.locator('#v-cats.cerr').count() === 1 && await seVe('Zapatos'));
await p.ir('inicio'); await p.ir('vender'); await p.waitForTimeout(400); ok('hay un solo botón al volver', await p.locator('.chips-mas').count() === 1);
await p.setViewportSize({ width: 1500, height: 800 }); await p.waitForTimeout(500); ok('en pantalla ancha caben todas y no sale el botón', await p.locator('.chips-mas').count() === 0 && await seVe('Zapatos'));
await cerrar();
