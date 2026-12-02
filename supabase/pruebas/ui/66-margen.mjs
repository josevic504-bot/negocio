// 1.9.112: producto y Cambiar precio muestran % sobre el costo y % de margen (sobre la venta, sin ISV)
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/66-margen.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db, OUT } from './base.mjs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Variedades Sofía', nombre: 'Sofía', giro: 'variedades', whatsapp: '98761234', pin: '1234' });
const tok = r.data.token;
await api('guardar', { entidad: 'Productos', registro: { nombre: 'Mochila escolar', categoria: 'Útiles', precio: 130, costo: 100, stock: 50, tipo: 'producto', activo: true, tasaIsv: '0', margen: 30 } }, tok);
await api('guardar', { entidad: 'Productos', registro: { nombre: 'Lonchera', categoria: 'Útiles', precio: 230, costo: 150, stock: 20, tipo: 'producto', activo: true, tasaIsv: '15' } }, tok);
await api('guardar', { entidad: 'Productos', registro: { nombre: 'Borrador', categoria: 'Útiles', precio: 10, costo: '', stock: 5, tipo: 'producto', activo: true, tasaIsv: '0' } }, tok);
const pg = await nuevaPagina({ token: tok }); await pg.setViewportSize({ width: 390, height: 800 });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500);
await pg.texto('Omitir').catch(() => {}); await pg.waitForTimeout(400);
const txt = async s => (await pg.locator(s).innerText()).replace(/\s+/g, ' ');
// Editar producto (sin ISV)
await pg.evaluate(() => formProducto(S.productos.find(p => p.nombre === 'Mochila escolar'))); await pg.waitForTimeout(800);
let m = await txt('#pf-mg');
ok('Producto: ganancia por unidad L 30.00', /Ganancia por unidad: L 30\.00/.test(m), m);
ok('Producto: 30.0% sobre el costo y 23.1% de margen', /30\.0% sobre el costo · 23\.1% de margen \(sobre la venta\)/.test(m), m);
let sg = await txt('#pf-sug');
ok('Producto: precio sugerido L 130 te deja 23.1% de margen', /te deja 23\.1% de margen/.test(sg) && /L 130\.00/.test(sg), sg);
await pg.fill('#pf-precio', '200'); await pg.waitForTimeout(200); m = await txt('#pf-mg');
ok('Producto: al cambiar a L 200 → 100% sobre el costo y 50% de margen', /100\.0% sobre el costo · 50\.0% de margen/.test(m), m);
await pg.fill('#pf-precio', '90'); await pg.waitForTimeout(200); m = await txt('#pf-mg');
ok('Producto: con pérdida marca negativo', /L -10\.00/.test(m) && (await pg.locator('#pf-mg .neg').count()) === 1, m);
await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
// Cambiar precio (con ISV 15 %)
await pg.evaluate(() => editarPrecio(S.productos.find(p => p.nombre === 'Lonchera'))); await pg.waitForTimeout(400);
m = await txt('#ep-m');
ok('Cambiar precio con ISV: L 50.00, 33.3% sobre el costo y 25.0% de margen (sin ISV)', /L 50\.00/.test(m) && /33\.3% sobre el costo · 25\.0% de margen/.test(m), m);
await pg.fill('#ep-pct', '40'); await pg.waitForTimeout(250); sg = await txt('#ep-s');
ok('Cambiar precio: 40% sobre el costo sugiere L 242 y te deja 28.7% de margen', /L 242\.00/.test(sg) && /te deja 28\.7% de margen/.test(sg), sg);
await pg.screenshot({ path: OUT + '/66-margen-precio.png' });
await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
// Sin costo: no inventa margen
await pg.evaluate(() => editarPrecio(S.productos.find(p => p.nombre === 'Borrador'))); await pg.waitForTimeout(400);
ok('Sin costo: no muestra margen', !/margen/.test(await txt('#ep-m')));
await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
// Guardar sigue igual: solo se agregó texto
await pg.evaluate(() => editarPrecio(S.productos.find(p => p.nombre === 'Mochila escolar'))); await pg.waitForTimeout(300);
await pg.fill('#ep-p', '143'); await pg.locator('button', { hasText: 'Guardar precio' }).last().click(); await pg.waitForTimeout(1000);
const g = await pg.evaluate(() => { const p = S.productos.find(x => x.nombre === 'Mochila escolar'); return [num(p.precio), num(p.costo)]; });
ok('Guardar precio sigue funcionando (L 143 / costo L 100)', g[0] === 143 && g[1] === 100, g);
ok('Novedad 1.9.112 en la lista', await pg.evaluate(() => NOVEDADES[0].v === '1.9.112' && APP_VER === '1.9.112'));
await cerrar();
