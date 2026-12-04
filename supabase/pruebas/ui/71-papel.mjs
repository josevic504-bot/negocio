// 1.9.118: tamaño del papel para imprimir (80 mm, 58 mm o carta) en Ajustes › Mi negocio, y «Recibo V-…» en lo impreso
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas TZ=America/Tegucigalpa node ui/71-papel.mjs
import fs from 'node:fs';
import { nuevaPagina, ok, cerrar, esperar, api } from './base.mjs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Papelería Lupita', nombre: 'Lupita', giro: 'variedades', whatsapp: '99223344', pin: '1234' });
const tok = r.data.token;
await api('guardar', { entidad: 'Config', registro: { isv: '0.15' } }, tok);
const p = (await api('guardar', { entidad: 'Productos', registro: { codigo: 'MOC-001', nombre: 'Mochila escolar', categoria: 'Escolar', precio: 1540, costo: 900, stock: 20, tipo: 'producto', activo: true } }, tok)).data;
const ana = (await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Ana Martínez', telefono: '98765432', rtn: '05011990123456', direccion: 'Col. Trejo, 5 calle, casa 12, San Pedro Sula' } }, tok)).data.id;
const vR = (await api('venta', { items: [{ productoId: '', descripcion: 'Abono', cantidad: 1, precio: 1000 }], clienteId: ana, metodo: 'Efectivo', recibo: 'disp' }, tok)).data;
const q = (await api('guardar', { entidad: 'Productos', registro: { codigo: 'CUA-100', nombre: 'Cuaderno 100 hojas', categoria: 'Escolar', precio: 45, costo: 25, stock: 50, tipo: 'producto', activo: true } }, tok)).data;
await api('guardar', { entidad: 'Config', registro: { rtn: '05019005123456', direccion: 'Barrio Guamilito, 3 avenida, San Pedro Sula', telefono: '9922-3344', correo: 'ventas@lupita.hn', logo: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Ccircle cx='60' cy='60' r='56' fill='%231b4fd8'/%3E%3Cpath d='M38 34h12v40h22v12H38z' fill='%23fff'/%3E%3Ccircle cx='82' cy='40' r='8' fill='%23f5b301'/%3E%3C/svg%3E" } }, tok);
const vF = (await api('venta', { items: [{ productoId: p.id, descripcion: p.nombre, cantidad: 1, precio: 1540 }, { productoId: q.id, descripcion: q.nombre, cantidad: 4, precio: 45 }], clienteId: ana, metodo: 'Efectivo', descuento: 86, recibido: 700, usarRecibos: [{ id: vR.venta.id, monto: 1000 }] }, tok)).data;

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
{ await pg.emulateMedia({ media: 'print' }); const h = await pg.evaluate(() => { const a = document.querySelector('#print-area'), t = s => (a.querySelector(s) || {}).innerText || ''; return { emp: t('.hd-emp'), doc: t('.hd-doc'), cli: t('.hd-cli'), th: [...a.querySelectorAll('.hd-it th')].map(x => x.innerText.trim()), fila: [...a.querySelectorAll('.hd-it tbody tr:first-child td')].map(x => x.innerText.trim()), tot: t('.hd-tot'), izq: a.querySelector('.hd-emp') && a.querySelector('.hd-doc') && a.querySelector('.hd-emp').getBoundingClientRect().left < a.querySelector('.hd-doc').getBoundingClientRect().left }; }); await pg.emulateMedia({ media: 'screen' });
  ok('Carta: empresa a la izquierda (nombre, RTN, dirección) y documento con número a la derecha', h.izq && /Papelería Lupita/.test(h.emp) && /RTN 0501-9005-123456/.test(h.emp) && /Guamilito/.test(h.emp) && /COMPROBANTE/.test(h.doc) && h.doc.includes(vF.venta.numero), h);
  ok('Carta: datos del cliente (nombre, RTN, dirección)', /Ana Martínez/.test(h.cli) && /0501-1990-123456/.test(h.cli) && /Col\. Trejo/.test(h.cli), h.cli);
  ok('Carta: columnas Código, Descripción, Cantidad, Precio neto, Descuento, Total', h.th.join('|').toLowerCase() === 'código|descripción|cantidad|precio neto|descuento|total', h.th);
  ok('Carta: primera línea con código, descuento repartido y total', h.fila[0] === 'MOC-001' && /Mochila/.test(h.fila[1]) && h.fila[4] !== '—' && h.fila.length === 6, h.fila);
  ok('Carta: abajo los totales con el recibo aplicado', /TOTAL/.test(h.tot) && h.tot.includes('Recibo ' + vR.venta.numero), h.tot); }
{ const w = await contenido(), vw = Math.round(await pg.evaluate(() => document.body.getBoundingClientRect().width * 25.4 / 96)), h = await ancho('carta'); ok('Ticket con Carta: hoja carta (216 mm) usada completa, no angosta como ticket', h === 216 && w === vw && w > 74, [h, w, vw]); }
await pg.emulateMedia({ media: 'print' }); await pg.pdf({ path: (process.env.OUT || '/tmp') + '/carta.pdf', preferCSSPageSize: true }); await pg.emulateMedia({ media: 'screen' });
// Carta con muchos productos: el bloque final (forma de pago, totales y pie) nunca se parte entre dos hojas
{ const { execFileSync } = await import('node:child_process');
  const paginas = async n => { await pg.evaluate(([v, d, n]) => imprimirTicket(v, Array.from({ length: n }, (_, k) => Object.assign({}, d[0], { descripcion: 'Producto de prueba ' + (k + 1) }))), [vF.venta, vF.detalle, n]); await pg.waitForTimeout(300);
    await pg.emulateMedia({ media: 'print' }); const f = `/tmp/papel-largo-${n}.pdf`; await pg.pdf({ path: f, preferCSSPageSize: true }); await pg.emulateMedia({ media: 'screen' });
    return execFileSync('pdftotext', ['-layout', f, '-']).toString().split('\f').filter(x => x.trim()); };
  const junto = pp => { const i = pp.findIndex(x => /Subtotal/.test(x)); return i >= 0 && /TOTAL/.test(pp[i].replace(/Subtotal/g, '')) && /FORMA DE PAGO/i.test(pp[i]) && /Gracias/.test(pp[i]) && i === pp.length - 1; };
  for (const n of [37, 45]) { const pp = await paginas(n); ok(`Carta con ${n} productos: el bloque final sale completo en una sola hoja (${pp.length} hojas)`, junto(pp), pp.map(x => x.slice(-300))); }
  const pp = await paginas(2); ok('Carta con 2 productos: todo en una hoja', pp.length === 1 && junto(pp), pp.length);
  ok('Carta de 1 hoja: dice «Página 1 de 1»', /P[áa]gina 1 de 1/.test(pp[0]), pp[0].slice(-200));
  const p3 = await paginas(45); ok('Carta de 3 hojas: «Página 1 de 3», «Página 2 de 3» y «Página 3 de 3»', p3.length === 3 && p3.every((x, k) => new RegExp('P[áa]gina ' + (k + 1) + ' de 3').test(x)), p3.map(x => x.slice(-120))); }
// Vuelve a 80 mm
await pg.ir('ajustes'); await pg.waitForTimeout(400);
await pg.selectOption('#aj-negocio select[data-k=papel]', '80'); await pg.locator('#aj-negocio [data-a=guardarAj]').click(); await pg.waitForTimeout(1200);
await pg.evaluate(([v, d]) => imprimirTicket(v, d), [vF.venta, vF.detalle]); await pg.waitForTimeout(300);
ok('Ticket con 80 mm: 74 mm de ancho (como siempre)', (await contenido()) === 74, await contenido());
// Los documentos de hoja completa (contabilidad, recetas) no se tocan
await pg.evaluate(() => { document.body.classList.add('imp-hoja'); const st = document.createElement('style'); st.id = 'st-hoja-prueba'; st.textContent = '@page{size:auto;margin:12mm}'; document.head.appendChild(st); });
{ const w = await contenido(), vw = Math.round(await pg.evaluate(() => document.body.getBoundingClientRect().width * 25.4 / 96)); ok('Documento de hoja completa (contabilidad, recetas): usa todo el ancho, no el del ticket', w === vw && w !== 74, [w, vw]); }
await cerrar();
