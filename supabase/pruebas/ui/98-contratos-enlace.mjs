// 28-dic-2026: Panel › Contratos y la página pública /contrato/. OUT=/ruta [CONTRATO=archivo.json] node ui/98-contratos-enlace.mjs
import fs from 'node:fs'; import { nuevaPagina, ok, cerrar, api, db, OUT, fallas } from './base.mjs';
db.push = q => (q.lista ? [] : true); await db.aplicar({ props: { PANEL_CLAVE: 'clave123' } });
await api('registrar', { ciudad: 'SPS', negocio: 'Boutique Ejemplo', nombre: 'Karla', giro: 'variedades', whatsapp: '98761299', pin: '1234' });
const J = process.env.CONTRATO ? JSON.parse(fs.readFileSync(process.env.CONTRATO)) : { texto: 'Contrato con {miidentidad} y {cliente}, {identidad}, {domicilio}.\n\nPRIMERA · Objeto. Una página.\n\n{opciones}', opciones: [{ t: 'Pago único: L 2', d: 'Todo' }, { t: 'Pago mensual: L 1', d: 'Mes' }] };
const css = { content: '#toasts{display:none!important}' }, L = () => db.T.ContratosEnlace;
const p = await nuevaPagina({ tactil: true }); await p.goto('http://localhost:8765/?panel'); await p.waitForTimeout(1200);
const inp = p.locator('input[type=password]').first(); await inp.fill('clave123'); await inp.press('Enter'); await p.waitForTimeout(2000); await p.addStyleTag(css);
const bt = t => p.locator('button', { hasText: t }).last(), caben = pg => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
await p.locator('#pn-tabs [data-k="contr"]').click(); await p.waitForTimeout(700);
for (const w of [390, 360]) { await p.setViewportSize({ width: w, height: 844 }); ok('pestañas caben a ' + w, await p.evaluate(() => [...document.querySelectorAll('#pn-tabs button span')].every(s => s.scrollWidth <= s.clientWidth + 1)), await p.evaluate(() => [...document.querySelectorAll('#pn-tabs button span')].filter(s => s.scrollWidth > s.clientWidth + 1).map(s => s.textContent).join())); }
await p.setViewportSize({ width: 390, height: 844 });
ok('módulo vacío con su botón', /Todavía no hay contratos/.test(await p.txt()) && await bt('Agregar contrato').isVisible()); await p.screenshot({ path: OUT + '/98-0-vacio.png' });
await bt('Agregar contrato').click(); await p.waitForTimeout(500);
ok('trae el texto base', /Desarrollos nuevos/.test(await p.inputValue('#ce-x')));
await p.fill('#ce-c', 'Ana Ejemplo'); await p.fill('#ce-s', 'Programa y página web para mercadito en línea'); await p.fill('#ce-x', J.texto);
for (const o of J.opciones) { await p.locator('[data-x="mas"]').click(); await p.locator('[data-k="t"]').last().fill(o.t); await p.locator('[data-k="d"]').last().fill(o.d); }
await p.screenshot({ path: OUT + '/98-1-form.png' });
await bt('Crear enlace').click(); await p.waitForTimeout(500); ok('pide WhatsApp antes de enviar', !(L() || []).length);
await p.fill('#ce-w', '9999-8888'); await bt('Crear enlace').click(); await p.waitForTimeout(500); ok('pide su identidad', !(L() || []).length); await p.fill('#ce-i', '0000-0000-00000');
await bt('Vista previa').click(); await p.waitForTimeout(700); ok('vista previa', /Así lo leerá tu cliente/.test(await p.hojaTxt().catch(() => '') || await p.locator('.sheet').last().innerText())); await p.screenshot({ path: OUT + '/98-2-previa.png' });
await p.locator('.sheet [data-cerrar]').last().click(); await p.waitForTimeout(400); ok('sigue lo escrito', (await p.inputValue('#ce-c')) === 'Ana Ejemplo');
await bt('Guardar borrador').click(); await p.waitForTimeout(900); ok('borrador en la lista', L()[0].estado === 'borrador' && /Borrador/.test(await p.txt()));
await bt('Continuar').click(); await p.waitForTimeout(700); ok('vuelve con todo', (await p.locator('.ce-op').count()) === J.opciones.length && (await p.inputValue('#ce-i')) === '0000-0000-00000');
await bt('Crear enlace').click(); await p.waitForTimeout(1200); ok('enlace listo', L()[0].estado === 'pendiente' && /Enlace listo/.test(await p.locator('.sheet').last().innerText())); await p.screenshot({ path: OUT + '/98-3-listo.png' });
await p.evaluate(() => cerrarHojas()); await p.waitForTimeout(700); const wa = decodeURIComponent(await p.locator('#ce-l a.wa').first().getAttribute('href')); ok('WhatsApp con el enlace', /wa\.me\/50499998888/.test(wa) && wa.includes('/contrato/#' + L()[0].token), wa); await p.screenshot({ path: OUT + '/98-4-lista.png' });
// Cliente
const U = 'http://localhost:8765/contrato/#', c = await nuevaPagina({ tactil: true }); await c.goto(U + L()[0].token); await c.waitForTimeout(900);
ok('el cliente lo abre', /Hola, Ana/.test(await c.locator('main').innerText()) && !!L()[0].visto && await caben(c)); await c.screenshot({ path: OUT + '/98-5-cliente.png' });
if (process.env.CONTRATO) ok('todas las cláusulas', (await c.locator('.cdoc h2').count()) === 12 && (await c.locator('.cx-t tbody tr').count()) === 3 && !/[{}*|]/.test(await c.locator('.cdoc').innerText()));
await c.evaluate(() => document.querySelector('#f').scrollIntoView()); await c.locator('#fi').click(); ok('sin escoger no firma', /forma de pago/.test(await c.locator('#e').innerText()));
await c.locator('.op').nth(1).click(); await c.fill('#n', 'Ana María Ejemplo'); await c.fill('#i', '0801-0000-00000'); await c.fill('#d', 'Colonia Ejemplo, San Pedro Sula');
const cv = c.locator('#pad canvas'); await cv.scrollIntoViewIfNeeded(); let r = await cv.boundingBox(); const tr = async () => { r = await cv.boundingBox(); await c.mouse.move(r.x + 50, r.y + 110); await c.mouse.down(); for (let i = 0; i < 40; i++) await c.mouse.move(r.x + 50 + i * 5, r.y + 95 + Math.sin(i / 2.4) * 34); await c.mouse.up(); }; await tr();
await c.locator('#bor').click(); await c.locator('#fi').click(); ok('borrar limpia', /Dibuje su firma/.test(await c.locator('#e').innerText())); await tr();
await c.locator('#c1').check(); await c.locator('#c2').check(); await c.evaluate(() => document.querySelector('#f').scrollIntoView()); await c.screenshot({ path: OUT + '/98-6-firma.png' }); await c.locator('#pad').scrollIntoViewIfNeeded(); await c.evaluate(() => scrollTo(0, 1e6)); await c.waitForTimeout(200); await c.screenshot({ path: OUT + '/98-7-firma2.png' });
await c.locator('#fi').click(); await c.waitForTimeout(1200); ok('firmado', L()[0].estado === 'firmado' && L()[0].opcion === '1' && /Contrato firmado/.test(await c.locator('main').innerText()) && !(await c.locator('#f').count())); ok('firma liviana', L()[0].firma.length < 48000 && await c.evaluate(() => document.querySelector('.cdoc-img img').naturalWidth > 100), L()[0].firma.length);
await c.evaluate(() => document.querySelector('.cdoc-firmas').scrollIntoView({ block: 'center' })); await c.screenshot({ path: OUT + '/98-8-firmado.png' }); await c.evaluate(() => document.querySelector('.cx-tw').scrollIntoView({ block: 'center' })); await c.screenshot({ path: OUT + '/98-13-tabla.png' }); await c.pdf({ path: OUT + '/98-contrato.pdf', preferCSSPageSize: true, format: 'Letter' }).catch(e => console.log('pdf', e.message));
await c.reload(); await c.waitForTimeout(700); ok('al volver, ve su copia', /Contrato firmado/.test(await c.locator('main').innerText()));
for (const [n, h] of [['incompleto', 'abc'], ['no existe', 'a'.repeat(64)]]) { await c.goto('about:blank'); await c.goto(U + h); await c.waitForTimeout(500); ok('enlace ' + n, /no está completo|No encontramos/.test(await c.locator('main').innerText())); }
// Vic lo ve
await p.evaluate(async () => { P.tab = 'dash'; await panelResumen(); }); await p.waitForTimeout(600); ok('Dashboard avisa', /Contrato firmado/.test(await p.txt()) && (await p.locator('#pn-tabs [data-k="contr"] i').count()) === 1); await p.screenshot({ path: OUT + '/98-9-dash.png' });
await p.locator('.pn-it[data-k="contr"]').click(); await p.waitForTimeout(900); ok('lista: firmado y su opción', /Firmado el/.test(await p.txt()) && (await p.locator('#pn-tabs [data-k="contr"] i').count()) === 0); await p.screenshot({ path: OUT + '/98-10-lista.png' });
await bt('Ver').click(); await p.waitForTimeout(800); await p.screenshot({ path: OUT + '/98-11-ver.png' });
await p.locator('[data-x="dup"]').click(); await p.waitForTimeout(700); ok('usar como base sin datos ajenos', !/0801-0000|Ana María|Colonia Ejemplo/.test(await p.inputValue('#ce-x')) && (await p.inputValue('#ce-c')) === '' && (await p.locator('.ce-op').count()) === J.opciones.length); await p.evaluate(() => cerrarHojas()); await p.waitForTimeout(500);
await bt('Ver').click(); await p.waitForTimeout(700); await p.locator('[data-x="anu"]').click(); await p.waitForTimeout(400); await p.locator('.sheet-f button', { hasText: 'Anular' }).last().click(); await p.waitForTimeout(900); ok('anulado', L()[0].estado === 'anulado');
await c.goto('about:blank'); await c.goto(U + L()[0].token); await c.waitForTimeout(500); ok('el enlace anulado ya no lo muestra', /ya no está vigente/.test(await c.locator('main').innerText()));
const g = await nuevaPagina({ pc: true }); await g.goto('http://localhost:8765/?panel'); await g.waitForTimeout(1000); await g.locator('input[type=password]').first().fill('clave123'); await g.keyboard.press('Enter'); await g.waitForTimeout(1500); for (const k of ['dash', 'cli', 'mkt', 'contr', 'resp']) { await g.locator(`#pn-tabs [data-k="${k}"]`).click(); await g.waitForTimeout(600); } await g.locator('#pn-tabs [data-k="contr"]').click(); await g.waitForTimeout(600); await g.screenshot({ path: OUT + '/98-12-pc.png' });
ok('Sin errores en pantalla', !fallas.filter(f => f.v !== 'about:blank' && /pageerror|servidor|dialog/.test(f.t)).length, JSON.stringify(fallas.slice(0, 3)));
await cerrar(); process.exit(0);
