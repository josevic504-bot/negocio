// 1.9.118: tamaño del papel para imprimir (80 mm, 58 mm o carta) en Ajustes › Mi negocio, y «Recibo V-…» en lo impreso
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas TZ=America/Tegucigalpa node ui/71-papel.mjs
import fs from 'node:fs';
import { nuevaPagina, ok, cerrar, esperar, api } from './base.mjs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Papelería Lupita', nombre: 'Lupita', giro: 'variedades', whatsapp: '99223344', pin: '1234' });
const tok = r.data.token;
await api('guardar', { entidad: 'Config', registro: { isv: '0.15' } }, tok);
const p = (await api('guardar', { entidad: 'Productos', registro: { nombre: 'Mochila escolar', categoria: 'Escolar', precio: 1540, costo: 900, stock: 20, tipo: 'producto', activo: true } }, tok)).data;
const ana = (await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Ana Martínez', telefono: '98765432' } }, tok)).data.id;
const vR = (await api('venta', { items: [{ productoId: '', descripcion: 'Abono', cantidad: 1, precio: 1000 }], clienteId: ana, metodo: 'Efectivo', recibo: 'disp' }, tok)).data;
const vF = (await api('venta', { items: [{ productoId: p.id, descripcion: p.nombre, cantidad: 1, precio: 1540 }], clienteId: ana, metodo: 'Efectivo', usarRecibos: [{ id: vR.venta.id, monto: 1000 }] }, tok)).data;

const pg = await nuevaPagina({ token: tok });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(600);
await pg.evaluate(() => { window.print = () => { window.__impresiones = (window.__impresiones || 0) + 1; }; });
// Ticket impreso de una factura pagada con recibo
await pg.evaluate(([v, d]) => imprimirTicket(v, d), [vF.venta, vF.detalle]); await pg.waitForTimeout(300);
const tk = await pg.locator('#print-area').innerText();
ok('Ticket impreso: dice «Recibo ' + vR.venta.numero + '» y no «Anticipo ya pagado»', tk.includes('Recibo ' + vR.venta.numero) && !/Anticipo ya pagado/.test(tk), tk.slice(0, 400));
// Ajustes › Mi negocio
await pg.ir('ajustes'); await pg.waitForTimeout(500);
await pg.evaluate(() => { const s = document.querySelector('#aj-negocio'); if (s && s.tagName === 'DETAILS') s.open = true; const h = document.querySelector('[data-sec="negocio"], #aj-negocio summary'); if (h && !document.querySelector('#aj-negocio select[data-k=papel]')?.offsetParent) h.click(); });
await pg.waitForTimeout(400);
const ops = await pg.locator('#aj-negocio select[data-k=papel] option').allInnerTexts();
ok('Ajustes: «Tamaño del papel» con 80 mm, 58 mm y Carta (80 mm por defecto)', ops.length === 3 && /80 mm/.test(ops[0]) && /58 mm/.test(ops[1]) && /Carta/.test(ops[2]) && (await pg.inputValue('#aj-negocio select[data-k=papel]')) === '80', ops);
ok('Ajustes: botón «Probar»', (await pg.locator('#aj-negocio [data-a=imprimirPrueba]').count()) === 1);
await pg.cap('ajustes-papel');
const contenido = async () => { await pg.emulateMedia({ media: 'print' }); const w = await pg.evaluate(() => document.getElementById('print-area').getBoundingClientRect().width * 25.4 / 96); await pg.emulateMedia({ media: 'screen' }); return Math.round(w); };
const ancho = async n => { await pg.emulateMedia({ media: 'print' }); const f = `/tmp/papel-${n}.pdf`; await pg.pdf({ path: f, preferCSSPageSize: true }); await pg.emulateMedia({ media: 'screen' });
  const m = fs.readFileSync(f, 'latin1').match(/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/); return m ? Math.round(Number(m[1]) / 72 * 25.4) : 0; };
// Probar con 58 mm (sin guardar) → imprime una prueba a 58 mm
await pg.selectOption('#aj-negocio select[data-k=papel]', '58');
await pg.accion('imprimirPrueba'); await pg.waitForTimeout(300);
ok('Probar: imprime un ticket de prueba', (await pg.evaluate(() => window.__impresiones || 0)) >= 2 && /PRUEBA/.test(await pg.locator('#print-area').innerText()));
ok('Probar con 58 mm: el ticket mide 48 mm de ancho (cabe en papel de 58 mm)', (await contenido()) === 48, await contenido());
// Guardar 58 mm y cada ticket sale a 58 mm
await pg.locator('#aj-negocio [data-a=guardarAj]').click(); await pg.waitForTimeout(1200);
ok('Guardar: queda «58» en la configuración', (await pg.evaluate(() => S.config.papel)) === '58' && (await api('bootstrap', {}, tok)).data.config.papel === '58');
await pg.evaluate(([v, d]) => imprimirTicket(v, d), [vF.venta, vF.detalle]); await pg.waitForTimeout(300);
ok('Ticket con 58 mm guardado: 48 mm de ancho', (await contenido()) === 48, await contenido());
await pg.cap('ticket-58');
// Carta
await pg.ir('ajustes'); await pg.waitForTimeout(400);
await pg.selectOption('#aj-negocio select[data-k=papel]', 'carta'); await pg.locator('#aj-negocio [data-a=guardarAj]').click(); await pg.waitForTimeout(1200);
await pg.evaluate(([v, d]) => imprimirTicket(v, d), [vF.venta, vF.detalle]); await pg.waitForTimeout(300);
{ const w = await contenido(), vw = Math.round(await pg.evaluate(() => document.body.getBoundingClientRect().width * 25.4 / 96)), h = await ancho('carta'); ok('Ticket con Carta: hoja carta (216 mm) usada completa, no angosta como ticket', h === 216 && w === vw && w > 74, [h, w, vw]); }
await pg.emulateMedia({ media: 'print' }); await pg.pdf({ path: (process.env.OUT || '/tmp') + '/carta.pdf', preferCSSPageSize: true }); await pg.emulateMedia({ media: 'screen' });
// Vuelve a 80 mm
await pg.ir('ajustes'); await pg.waitForTimeout(400);
await pg.selectOption('#aj-negocio select[data-k=papel]', '80'); await pg.locator('#aj-negocio [data-a=guardarAj]').click(); await pg.waitForTimeout(1200);
await pg.evaluate(([v, d]) => imprimirTicket(v, d), [vF.venta, vF.detalle]); await pg.waitForTimeout(300);
ok('Ticket con 80 mm: 74 mm de ancho (como siempre)', (await contenido()) === 74, await contenido());
// Los documentos de hoja completa (contabilidad, recetas) no se tocan
await pg.evaluate(() => { document.body.classList.add('imp-hoja'); const st = document.createElement('style'); st.id = 'st-hoja-prueba'; st.textContent = '@page{size:auto;margin:12mm}'; document.head.appendChild(st); });
{ const w = await contenido(), vw = Math.round(await pg.evaluate(() => document.body.getBoundingClientRect().width * 25.4 / 96)); ok('Documento de hoja completa (contabilidad, recetas): usa todo el ancho, no el del ticket', w === vw && w !== 74, [w, vw]); }
await cerrar();
