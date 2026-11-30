// Casa ordenada (29 nov 2026): portada legible, sin «Otro tipo de negocio» en la tienda y ayuda correcta de Proyectos
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/64-casa-ordenada.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db, OUT } from './base.mjs';
import fs from 'node:fs';
const f64 = (fam, w, p) => `@font-face{font-family:'${fam}';font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync('node_modules/@fontsource/'+p).toString('base64')})}`;
const css = [400,500,600,700].map(w=>f64('Jost',w,`jost/files/jost-latin-${w}-normal.woff2`)).join('')+[500,600].map(w=>f64('Cormorant Garamond',w,`cormorant-garamond/files/cormorant-garamond-latin-${w}-normal.woff2`)).join('');
const tx = async p => (await p.locator('body').innerText()).replace(/\s+/g, ' ');

// 1. Tienda de giro «otro» con portada colorida
let r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Detalles Lucía', nombre: 'Lucía', giro: 'otro', whatsapp: '98760001', pin: '1234' }); const tok1 = r.data.token;
await api('cargarEjemplos', {}, tok1);
await api('guardar', { entidad: 'Config', registro: { tienda: 'si', eslogan: 'Regalos que enamoran', tiendaPortada: 'data:image/jpeg;base64,' + fs.readFileSync(new URL('./portada-prueba.b64', import.meta.url), 'utf8') } }, tok1);
const N1 = db.T.Licencias.find(l => l.negocio === 'Detalles Lucía').id;
const t = await nuevaPagina({}); await t.setViewportSize({ width: 390, height: 780 });
await t.goto('http://localhost:8765/?tienda=' + N1); await t.waitForTimeout(2500); await t.addStyleTag({ content: css }); await t.waitForTimeout(400);
ok('Tienda: con portada', await t.locator('.shop-hero.v2.con-portada').count() === 1);
ok('Tienda giro «otro»: no sale «Otro tipo de negocio»', await t.locator('.hero-giro').count() === 0 && !/otro tipo de negocio/i.test(await tx(t)));
const fondo = await t.evaluate(() => getComputedStyle(document.querySelector('.shop-hero.v2.con-portada')).backgroundImage);
ok('Tienda: velo oscuro parejo detrás del nombre', /rgba\(0, 0, 0, 0\.34\) 40%/.test(fondo), fondo.slice(0, 120));
await t.screenshot({ path: `${OUT}/1-portada-otro.png` });

// 2. Tienda de otro giro sí muestra su tipo
r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Boutique Ana', nombre: 'Ana', giro: 'boutique', whatsapp: '98760002', pin: '1234' }); const tok2 = r.data.token;
await api('cargarEjemplos', {}, tok2); await api('guardar', { entidad: 'Config', registro: { tienda: 'si' } }, tok2);
const N2 = db.T.Licencias.find(l => l.negocio === 'Boutique Ana').id;
await t.goto('http://localhost:8765/?tienda=' + N2); await t.waitForTimeout(2500);
ok('Tienda boutique: sigue mostrando su tipo de negocio', await t.locator('.hero-giro').count() === 1, await t.locator('.hero-giro').count() + '');

// 3. Ayuda de Proyectos: Servicios (con Cotizaciones) vs panadería (producción)
async function ayudaProyectos(giro, nombre, wa) {
  const rr = await api('registrar', { ciudad: 'San Pedro Sula', negocio: nombre, nombre: 'Dueño', giro, whatsapp: wa, pin: '1234' });
  await api('cargarEjemplos', {}, rr.data.token);
  const pg = await nuevaPagina({ token: rr.data.token }); await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(800);
  const res = await pg.evaluate(() => { S.vista = 'proyectos'; abrirAyuda(); return true; }).catch(e => String(e));
  await pg.waitForTimeout(700);
  const txt = await pg.evaluate(() => (document.querySelector('#ay-aqui') || {}).innerText || '');
  await pg.screenshot({ path: `${OUT}/ayuda-${giro}.png` });
  return { res, txt: txt.replace(/\s+/g, ' ') };
}
let a = await ayudaProyectos('servicios', 'Servicios Pérez', '98760003');
ok('Ayuda de Proyectos en Servicios: explica Cotizaciones', /Cotizaciones de servicios y proyectos/.test(a.txt) && !/Calcula cuánto te cuesta producir/.test(a.txt), a.res + ' | ' + a.txt.slice(0, 160));
a = await ayudaProyectos('panaderia', 'Panadería Sol', '98760004');
ok('Ayuda de Proyectos en Panadería: explica producción', /Calcula cuánto te cuesta producir/.test(a.txt), a.res + ' | ' + a.txt.slice(0, 160));
await cerrar(); process.exit(0);
