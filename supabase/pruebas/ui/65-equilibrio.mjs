// Reportes › Equilibrio (1.9.107 manual; 1.9.109 automático): punto de equilibrio solo informativo
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/65-equilibrio.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db, OUT } from './base.mjs';
import fs from 'node:fs';
const f64 = (fam, w, p) => `@font-face{font-family:'${fam}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync('node_modules/@fontsource/'+p).toString('base64')})}`;
const css = [400,500,600,700].map(w=>f64('Jost',w,`jost/files/jost-latin-${w}-normal.woff2`)).join('')+[500,600].map(w=>f64('Cormorant Garamond',w,`cormorant-garamond/files/cormorant-garamond-latin-${w}-normal.woff2`)).join('');
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Variedades Sofía', nombre: 'Sofía', giro: 'variedades', whatsapp: '98761234', pin: '1234' });
const tok = r.data.token; await api('cargarEjemplos', {}, tok);
const pg = await nuevaPagina({ token: tok }); await pg.setViewportSize({ width: 400, height: 900 });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500);
await pg.evaluate(() => { ir('reportes', { tab: 'equilibrio' }); }); await pg.waitForTimeout(1500); await pg.addStyleTag({ content: css });
const t = async () => (await pg.locator('#rp').innerText()).replace(/\s+/g, ' ');
ok('Pestaña Equilibrio en Reportes', await pg.locator('.seg.tabs button.on', { hasText: 'Equilibrio' }).count() === 1);
ok('Sin datos manuales abre en Automático', await pg.locator('[data-eqmodo="auto"].on').count() === 1);
ok('Automático sin ventas: lo dice y sugiere Manual', /Todavía no hay ventas en este período/.test(await t()));
await pg.locator('[data-eqmodo="manual"]').click(); await pg.waitForTimeout(600);
ok('Empieza con 4 gastos fijos vacíos y pide escribirlos', await pg.locator('.eq-l').count() === 4 && /Escribe tus gastos fijos/.test(await t()));
const antes = JSON.stringify(db.T);
const montos = ['6,000', '8500', '1800', '900'];
for (let i = 0; i < 4; i++) await pg.locator('.eq-m').nth(i).fill(montos[i]);
await pg.locator('#eq-add').click(); await pg.locator('.eq-n').nth(4).fill('Otros fijos'); await pg.locator('.eq-m').nth(4).fill('800');
ok('Suma los gastos fijos (L 18,000.00)', /Total gastos fijos L 18,000\.00/.test(await t()), await pg.locator('#eq-tot').innerText());
ok('Sin margen: pide el margen', /Escribe tu margen esperado/.test(await t()));
await pg.locator('#eq-mg').fill('30'); await pg.locator('#eq-d').fill('26');
let tx = await t();
ok('Punto de equilibrio: L 60,000.00 al mes', /necesitas vender L 60,000\.00 al mes/.test(tx), tx.slice(0, 400));
ok('Por día (26 días) L 2,307.69 y por semana L 13,846.15', /Por día \(26 días\) L 2,307\.69/.test(tx) && /Por semana L 13,846\.15/.test(tx));
ok('Explica el margen: te quedan L 30', /te quedan L 30 después/.test(tx));
ok('Ejemplo de ganancia bien calculado', /si vendes L 78,000\.00 con 30 % de margen, ganas L 5,400\.00/.test(tx), (tx.match(/Ejemplo:[^)]*\)/) || [''])[0]);
await pg.evaluate(() => window.scrollTo(0, 0)); await pg.screenshot({ path: OUT + '/65-equilibrio.png', fullPage: true });
ok('Solo informativo: no se guardó nada en el servidor', JSON.stringify(db.T) === antes);
// Se queda en el teléfono
await pg.reload(); await esperar(pg, 8000); await pg.evaluate(() => { ir('reportes', { tab: 'equilibrio' }); }); await pg.waitForTimeout(1500);
ok('Recuerda el modo Manual', await pg.locator('[data-eqmodo="manual"].on').count() === 1);
ok('Al volver a entrar sigue lo escrito', await pg.locator('.eq-l').count() === 5 && /L 60,000\.00/.test(await t()) && await pg.locator('#eq-mg').inputValue() === '30');
await pg.locator('[data-eqx]').nth(4).click();
ok('Quitar un gasto recalcula (L 17,200 → L 57,333.33)', /L 17,200\.00/.test(await t()) && /L 57,333\.33/.test(await t()));
await pg.locator('#eq-mg').fill('0');
ok('Margen 0: pide un número entre 1 y 100', /entre 1 y 100/.test(await t()));
await pg.locator('#eq-mg').fill('30');
// Otras pestañas siguen bien
await pg.locator('[data-a="rtab"][data-k="resumen"]').click(); await pg.waitForTimeout(1500);
ok('Resumen sigue funcionando', /Ventas/.test(await pg.locator('#rp').innerText()) && await pg.locator('.eq-l').count() === 0);
// Automático con ventas y gastos reales
const G = async (ent, rr) => (await api('guardar', { entidad: ent, registro: rr }, tok)).data;
await G('Config', { isv: '0.15' }); // los negocios nacen con «No cobro ISV»: aquí se prueba la línea «con ISV»
const pr = await G('Productos', { nombre: 'Mochila escolar', categoria: 'Útiles', precio: 100, costo: 70, stock: 900, tipo: 'producto', activo: true });
let kk = 0; for (const c of [150, 120, 130]) await api('venta', { items: [{ productoId: pr.id, cantidad: c, precio: 100 }], metodo: 'Efectivo', recibido: c * 100, clave: 'Q' + (++kk) }, tok);
for (const [cat, det, m] of [['Alquiler', 'Local', 6000], ['Sueldos', 'Empleada', 8500], ['Luz', 'Recibo', 1800]]) await api('guardarGasto', { registro: { categoria: cat, detalle: det, monto: m } }, tok);
const antes2 = JSON.stringify(db.T);
await pg.evaluate(() => ir('reportes', { tab: 'equilibrio' })); await pg.waitForTimeout(1200);
await pg.locator('[data-eqmodo="auto"]').click(); await pg.waitForTimeout(2000);
const K = await pg.evaluate(async () => { const h = hoy(); return (await api('reporte', { desde: h.slice(0, 7) + '-01', hasta: h, giro: '' }, true)).kpi; });
const base = K.ventas - K.isv, mg = K.bruta / base, eqE = K.gastos / mg, fm = n => 'L ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
tx = await t();
ok('Automático: gastos anotados del mes', tx.includes('Gastos anotados ' + fm(K.gastos)), fm(K.gastos));
ok('Automático: margen real = ganancia bruta ÷ ventas sin ISV', tx.includes('Margen real de tus ventas ' + (mg * 100).toFixed(1) + ' %'), (mg * 100).toFixed(1));
ok('Automático: necesitas vender = gastos ÷ margen', tx.includes(fm(Math.round(eqE * 100) / 100)), fm(eqE));
ok('Automático: lleva lo vendido y cuánto falta por día', /Llevas L [\d,.]+\. Te faltan L [\d,.]+: unos L [\d,.]+ por día/.test(tx), tx.slice(0, 500));
ok('Automático: también con ISV', /con ISV/.test(tx));
await pg.evaluate(() => window.scrollTo(0, 0)); await pg.screenshot({ path: OUT + '/65-equilibrio-auto.png', fullPage: true });
await pg.locator('[data-eqper="ant"]').click(); await pg.waitForTimeout(1500);
ok('Mes pasado sin ventas: lo dice', /Todavía no hay ventas en este período/.test(await t()));
await pg.locator('[data-eqper="m3"]').click(); await pg.waitForTimeout(1500);
ok('Últimos 3 meses: muestra promedio por mes', /promedio por mes/.test(await t()));
await pg.locator('[data-eqper="mes"]').click(); await pg.waitForTimeout(1500);
ok('Automático no escribe nada en el servidor', JSON.stringify(db.T) === antes2);
// Novedades
const novedad = await pg.evaluate(() => NOVEDADES.some(n => n.v === '1.9.109' && /equilibrio automático/i.test(n.items[0].t)));
ok('Novedades 1.9.109', novedad);
await cerrar(); process.exit(0);
