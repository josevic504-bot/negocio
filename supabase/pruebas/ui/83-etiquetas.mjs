// 1.9.147 · Imprimir etiquetas: nombre, precio y código de barras, en rollo (ventana, Bluetooth, imagen) y hoja carta
// cd supabase/pruebas && npm install playwright chart.js @zxing/library && OUT=/ruta/capturas TZ=America/Tegucigalpa node ui/83-etiquetas.mjs
import fs from 'node:fs'; import path from 'node:path';
import { api, db, nuevaPagina, ok, cerrar, OUT, fallas } from './base.mjs';
const ZX = fs.readFileSync(new URL('../node_modules/@zxing/library/umd/index.min.js', import.meta.url), 'utf8');
const tok = (await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Variedades Sofía', nombre: 'Sofía Mejía', giro: 'variedades', whatsapp: '99990000', pin: '1234' })).data.token;
await api('guardar', { entidad: 'Config', registro: { isv: '0' } }, tok);
const P = {}, cr = async (k, r) => { P[k] = (await api('guardar', { entidad: 'Productos', registro: Object.assign({ tipo: 'producto', activo: true, stockMin: 1 }, r) }, tok)).data.id; };
await cr('aud', { nombre: 'Audífonos inalámbricos', categoria: 'Tecnología', codigo: '7501111', precio: 650, costo: 300, stock: 2 });
await cr('boc', { nombre: 'Bocina portátil', categoria: 'Tecnología', codigo: '7421234567892', precio: 890, costo: 500, stock: 8 });
await cr('cam', { nombre: 'Camiseta básica', categoria: 'Ropa', precio: 250, costo: 120, stock: 22 });
await cr('cua', { nombre: 'Cuaderno profesional cuadriculado de 200 hojas con espiral doble y pasta dura', categoria: 'Escolar', codigo: 'CUA-200', precio: 1085.5, costo: 40, stock: 4 });
await cr('blu', { nombre: 'Blusa manga larga', categoria: 'Ropa', codigo: 'BLU-01', precio: 390, costo: 190, stock: 0, opciones: 'Talla: S, M, L', variantes: JSON.stringify({ 'Talla: S': { s: 3 }, 'Talla: M': { s: 1, p: 410 }, 'Talla: L': { s: 0 } }) });
await cr('env', { nombre: 'Envoltura de regalo', categoria: 'Regalos', tipo: 'servicio', codigo: 'ENV-1', precio: 40 });
await cr('gor', { nombre: 'Gorra deportiva', categoria: 'Ropa', codigo: 'GOR-1', precio: 220, costo: 90, stock: 0 });
await cr('hul', { nombre: 'Hule para cabello', categoria: 'Ropa', precio: 15, costo: 5, stock: 3 });
for (const k of ['gor', 'hul']) db.T.Productos.find(x => x.id === P[k]).codigo = ''; // dos viejos sin código
await api('guardarUsuario', { registro: { usuario: '99112233', nombre: 'Carla Caja', rol: 'cajero', activo: true }, clave: '1111' }, tok); const tc = (await api('login', { whatsapp: '99112233', pin: '1111' })).data.token;
await api('guardarUsuario', { registro: { usuario: '99112244', nombre: 'Beto Bodega', rol: 'bodega', activo: true }, clave: '1111' }, tok); const tb = (await api('login', { whatsapp: '99112244', pin: '1111' })).data.token;

const pg = await nuevaPagina({ token: tok }), w = ms => pg.waitForTimeout(ms);
await pg.goto('http://localhost:8765/'); await w(2500); await pg.evaluate(() => cerrarHojas());
await pg.addScriptTag({ content: ZX });
await pg.evaluate(() => { window.print = () => { window.__imp = (window.__imp || 0) + 1; };
  window.lee = async cv => { const f = new ZXing.MultiFormatReader(), m = new Map([[ZXing.DecodeHintType.TRY_HARDER, true], [ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.CODE_128]]]);
    const g = document.createElement('canvas'); g.width = cv.width * 2 + 40; g.height = cv.height * 2 + 40; const x = g.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, g.width, g.height); x.imageSmoothingEnabled = false; x.drawImage(cv, 20, 20, cv.width * 2, cv.height * 2);
    try { return f.decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(g))), m).getText(); } catch (e) { return 'NO: ' + e.message; } }; });
const eh = s => pg.evaluate(s => document.querySelector('.sheet-bg:last-child ' + s)?.innerText.replace(/\s+/g, ' ') || '', s), tx = (t, s = 'button,.chip,a') => pg.evaluate(([t, s]) => { const b = [...document.querySelectorAll('.sheet-bg:last-child')].pop().querySelectorAll(s); const x = [...b].find(e => e.innerText.trim().startsWith(t)); if (!x) throw new Error('no está «' + t + '»'); x.click(); }, [t, s]), pie = () => eh('.sheet-f .btn');

// 1. botón al lado de la búsqueda
await pg.ir('productos'); const pos = await pg.evaluate(() => { const a = document.querySelector('#p-q').closest('.srch').getBoundingClientRect(), b = document.querySelector('[data-a=etiquetas]').getBoundingClientRect(); return [a.right <= b.left, Math.abs(a.top - b.top) < 2, Math.abs(a.height - b.height) < 2, b.right <= innerWidth]; });
ok('botón «Etiquetas» a la par de la búsqueda', pos.every(Boolean), pos.join()); await pg.evaluate(() => scrollTo(0, 0)); await pg.cap('productos');
// 2. todos
await pg.accion('etiquetas', 700); ok('empieza en todos, 1 de cada uno', /Todos \(7\)/.test(await pg.hojaTxt()) && /Imprimir 9 etiquetas/.test(await pie()), await pie()); await pg.cap('todos');
ok('avisa que a los 2 sin código se les pone uno', /A 2 productos sin código se les pone uno al imprimir/.test(await eh('#et-av')), await eh('#et-av'));
await tx('Según existencia'); ok('según existencia: 2+8+22+4+3+1+3', /Imprimir 43 etiquetas/.test(await pie()), await pie());
await tx('Otra cantidad'); await pg.fill('#et-nn', '5'); ok('otra cantidad: 5 de cada uno', /Imprimir 45 etiquetas/.test(await pie()), await pie());
await tx('1 de cada uno'); ok('mirar no guarda nada', db.T.Productos.find(x => x.id === P.gor).codigo === '');
db.T.Productos.find(x => x.id === P.env).codigo = 'VAR-0002'; // otro equipo ya usó el que seguía
await tx('Elegir productos'); await pg.fill('#et-q', 'gorra'); await w(100); await tx('Marcar todos'); ok('la vista previa ya trae barras y código', /VAR-0002/.test(await pg.evaluate(() => document.querySelector('#et-v').textContent)) && await pg.evaluate(() => !!document.querySelector('#et-v path')), await eh('#et-v')); await pg.evaluate(() => { document.querySelector('.sheet-b').scrollTop = 0; }); await w(200); await pg.cap('sin-codigo');
await pg.evaluate(() => document.querySelector('.sheet-f .btn').click()); await w(900); if (/¿Dónde lo imprimo/.test(await pg.hojaTxt())) await tx('Ventana del celular', '.imp-op'); await w(300);
const cg = db.T.Productos.find(x => x.id === P.gor).codigo, imp = await pg.evaluate(() => [document.querySelector('#print-area').textContent, document.querySelectorAll('#print-area path').length].join('|'));
ok('al imprimir se guarda el código y sale con barras', cg === 'VAR-0003' && imp.includes('VAR-0003') && /\|1$/.test(imp), cg + ' ' + imp);
ok('el código impreso se lee y es el del producto', await pg.evaluate(async () => { const u = etqUnidades().find(x => x.p.nombre === 'Gorra deportiva'); return await lee(etqCanvas(etqDibujo(u, etqMedida(etqCfg()), etqCfg(), 1))); }) === 'VAR-0003'); ok('el que no se imprimió sigue igual', db.T.Productos.find(x => x.id === P.hul).codigo === '');
await pg.evaluate(() => { impLimpia(); window.__imp = 0; }); db.T.Productos.find(x => x.id === P.env).codigo = 'ENV-1';
await tx('Quitar los de la lista'); await pg.fill('#et-q', ''); await w(100); await tx('Todos (');
// 3. elegir
await tx('Elegir productos'); ok('nada marcado: el botón no deja', await pg.evaluate(() => document.querySelector('.sheet-f .btn').disabled) && /Todavía|Todas/.test(await pg.hojaTxt()));
const toca = n => pg.evaluate(n => { [...document.querySelectorAll('#et-l .li')].find(x => x.innerText.includes(n)).querySelector('.ck').click(); }, n), pon = (n, v) => pg.evaluate(([n, v]) => { const i = [...document.querySelectorAll('#et-l .li')].find(x => x.innerText.includes(n)).querySelector('input'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, [n, v]);
await toca('Audífonos'); await toca('Bocina'); await pon('Bocina', '8'); await pg.evaluate(() => document.querySelector('#et-l [data-x=q][data-d="1"]').click()); ok('marca y pone cantidades (2 + 8)', /Imprimir 10 etiquetas/.test(await pie()), await pie());
ok('las tallas salen aparte', /Blusa manga larga · S/.test(await eh('#et-l')) && /L 410\.00/.test(await eh('#et-l')));
await pg.fill('#et-q', 'blusa'); await w(100); await tx('Marcar todos'); ok('marcar todos los de la lista (3 tallas)', /Imprimir 13 etiquetas/.test(await pie()), await pie()); await tx('Quitar los de la lista'); ok('y quitarlos', /Imprimir 10 etiquetas/.test(await pie()), await pie());
await pg.fill('#et-q', '7501111'); await pg.press('#et-q', 'Enter'); ok('escanear suma 1', /Imprimir 11 etiquetas/.test(await pie()) && await pg.inputValue('#et-q') === '', await pie());
await pg.fill('#et-q', 'BLU-01'); await pg.press('#et-q', 'Enter'); await w(200); ok('escanear uno con tallas: pide la talla', (await pg.evaluate(() => document.querySelectorAll('#et-l .li').length)) === 3); await pg.fill('#et-q', ''); await w(100);
await toca('Cuaderno'); await pon('Cuaderno', '0'); ok('cantidad 0 lo desmarca', /Imprimir 11 etiquetas/.test(await pie()), await pie()); await pg.evaluate(() => { document.querySelectorAll('.toast').forEach(x => x.remove()); document.querySelector('#et-b').scrollIntoView(); }); await w(200); ok('la lista no se sale de la pantalla', await pg.evaluate(() => [...document.querySelectorAll('#et-l .li')].every(x => { const r = x.getBoundingClientRect(); return r.left > 0 && r.right < innerWidth && r.width > 300; }))); await pg.cap('elegir');
await pg.evaluate(() => document.querySelector('#et-c [data-v="*"]').click()); ok('filtro «Marcados»', (await pg.evaluate(() => document.querySelectorAll('#et-l .li').length)) === 2);
// 4. la etiqueta: todo cabe y el código se lee en todos los tamaños
const med = await pg.evaluate(async () => { const r = [], us = etqConCod(etqUnidades().map(u => ({ u, n: 1 }))).map(x => x.u), b = etqCfg();
  const Ms = Object.keys(ETQ_ROLLO).map(t => ({ ...b, papel: 'rollo', tam: t })).concat([[30, 20], [100, 50], [80, 15]].map(([w, h]) => ({ ...b, papel: 'rollo', tam: 'otro', w, h })), [10, 30, 80].map(n => ({ ...b, papel: 'carta', hoja: n })));
  for (const c of Ms) for (const u of us) { const M = etqMedida(c), d = etqDibujo(u, M, c, 1), bad = [];
    d.t.forEach(t => { const a = etqAncho(t.t, t.s, t.b); if (t.x - a / 2 < .3 || t.x + a / 2 > M.w - .3) bad.push('ancho ' + t.t); if (t.y - t.s * .75 < 0 || t.y > M.h) bad.push('alto ' + t.t); });
    if (!d.t.some(t => t.t === money(u.pre))) bad.push('sin precio'); if (!d.bar) bad.push('sin barras'); else if (d.bar.y + d.bar.h > M.h || d.bar.h < 3) bad.push('barras ' + d.bar.h);
    const ls = d.t.slice().sort((a, b) => a.y - b.y); ls.forEach((t, i) => { if (i && t.y - t.s * .72 < ls[i - 1].y - .05) bad.push('encimado ' + t.t); if (d.bar && t.y > d.bar.y + .05 && t.y - t.s * .72 < d.bar.y + d.bar.h - .05) bad.push('sobre barras ' + t.t); });
    const l = d.bar && !d.corto ? await lee(etqCanvas(d)) : u.cod; if (l !== u.cod) bad.push('lee ' + l + ' ≠ ' + u.cod); if (bad.length) r.push(M.w + 'x' + M.h + ' ' + u.p.nombre.slice(0, 12) + u.op + ': ' + bad.join(', ')); }
  return { r, n: Ms.length * us.length }; });
ok('nada se sale ni se encima y el código se lee (' + med.n + ' etiquetas)', !med.r.length, med.r.slice(0, 12).join(' | '));
const az = await pg.evaluate(async () => { const r = [], L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcxyz0123456789012345678901234567890123456789-./ '; let s = 7; const rnd = n => (s = s * 16807 % 2147483647) % n;
  for (let i = 0; i < 250; i++) { let t = ''; for (let k = 1 + rnd(16); k--;) t += L[rnd(L.length)]; t = t.trim() || '1'; const l = await lee(etqCanvas(etqDibujo({ p: { nombre: 'x' }, op: '', cod: t, pre: 1 }, { w: 108, h: 30 }, { bar: 1 }, 1))); if (l !== t) r.push(t + '→' + l); } return r; });
ok('250 códigos al azar se leen igual', !az.length, az.slice(0, 5).join(' | '));
ok('código con «ñ»: sin barras y avisa', await pg.evaluate(() => code128('PIÑA-1') === null));
ok('precios sin ISV incluido: la etiqueta lleva el total', await pg.evaluate(() => { const a = S.config.isv, b = S.config.preciosConISV; S.config.isv = '0.15'; S.config.preciosConISV = 'no'; const p = etqUnidades().find(u => u.cod === '7501111').pre; S.config.isv = a; S.config.preciosConISV = b; return p; }) === 747.5);
// 5. ventana de imprimir: una página por etiqueta con su medida
const enCola = await pg.evaluate(() => { document.querySelector('.sheet-f .btn').click(); return 1; }); await w(300);
const don = await pg.hojaTxt(); if (/¿Dónde lo imprimo/.test(don)) { ok('pregunta dónde, sin «Recordar»', !/Recordar/.test(don)); await tx('Ventana del celular', '.imp-op'); } await w(300);
ok('11 páginas en la impresión', await pg.evaluate(() => document.querySelectorAll('#print-area .etq-p').length) === 11 && await pg.evaluate(() => window.__imp) === 1);
fs.writeFileSync(path.join(OUT, 'rollo.pdf'), await pg.pdf({ preferCSSPageSize: true, printBackground: true })); await pg.evaluate(() => impLimpia());
// 6. hoja carta
await tx('Hoja carta'); await w(200); ok('carta: 11 etiquetas, 1 hoja', /Imprimir 11 etiquetas · 1 hoja$/.test(await pie()), await pie()); await pg.evaluate(() => { document.querySelector('.sheet-b').scrollTop = 0; }); await w(200); await pg.cap('carta');
await tx('10 grandes'); ok('10 por hoja: 2 hojas', /· 2 hojas$/.test(await pie()), await pie());
for (const n of [10, 30, 80]) { await tx(n + ' '); await w(100); await pg.evaluate(() => document.querySelector('.sheet-f .btn').click()); await w(250); ok('carta de ' + n + ': ' + Math.ceil(11 / n) + ' hoja(s) con 11 etiquetas', await pg.evaluate(() => [document.querySelectorAll('#print-area .etq-h').length, document.querySelectorAll('#print-area .etq-s').length].join()) === Math.ceil(11 / n) + ',11'); fs.writeFileSync(path.join(OUT, 'carta-' + n + '.pdf'), await pg.pdf({ preferCSSPageSize: true, printBackground: true })); await pg.evaluate(() => impLimpia()); }
ok('al terminar se limpia', await pg.evaluate(() => !document.querySelector('#print-area').innerHTML && !document.body.classList.contains('imp-hoja')));
await tx('30 '); await tx('Rollo'); await tx('Otro tamaño'); await w(150); await pg.evaluate(() => { const i = document.querySelector('[data-m=w]'); i.value = '500'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); ok('otro tamaño: no pasa de 110 mm', await pg.inputValue('[data-m=w]') === '110'); await pg.cap('otro-tamano'); await tx('50 × 25');
await tx('Mi negocio'); ok('se puede quitar el negocio', !/VARIEDADES SOFÍA/.test(await pg.evaluate(() => document.querySelector('#et-v').textContent))); await tx('Nombre'); await tx('Precio'); await tx('Código de barras'); ok('no deja quitar todo', await pg.evaluate(() => etqCfg().bar) === 1); await tx('Nombre'); await tx('Precio'); await tx('Mi negocio');
// 7. Bluetooth simulado: TSPL y ESC/POS
await pg.evaluate(() => { try { Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => BT.dev } }); } catch (e) {} window.__bt = []; const ch = { properties: { write: true }, writeValueWithResponse: async d => { window.__bt.push(...new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength))); } };
  const dev = { id: 'k30', name: 'K30F-8438', gatt: { connected: true, getPrimaryServices: async () => [{ getCharacteristics: async () => [ch] }], connect: async function () { return this; }, disconnect() {} }, addEventListener() {} }; BT.dev = dev; BT.ch = ch; BT.trozo = 4000; btGuardar({ id: 'k30', nombre: 'K30F-8438', tipo: 'tspl' }); window.__l = () => etqUnidades().filter(u => ['7501111', 'CUA-200'].includes(u.cod)).map((u, i) => ({ u, n: i + 3 })); });
const ts = await pg.evaluate(async () => { await etqBT(__l(), { ...etqCfg(), papel: 'rollo', tam: '50x25' }); const b = __bt, s = String.fromCharCode(...b.slice(0, 120)), all = b.map(x => String.fromCharCode(x)).join(''), r = [], re = /BITMAP 0,0,(\d+),(\d+),0,/g; let m;
  while ((m = re.exec(all))) { const wb = +m[1], H = +m[2], o = m.index + m[0].length, cv = document.createElement('canvas'); cv.width = wb * 8; cv.height = H; const x = cv.getContext('2d'); for (let y = 0; y < H; y++) for (let k = 0; k < wb * 8; k++) { x.fillStyle = b[o + y * wb + (k >> 3)] & (0x80 >> (k & 7)) ? '#fff' : '#000'; x.fillRect(k, y, 1, 1); } r.push([wb, H, await lee(cv), (all.slice(o + wb * H).match(/^\r\nPRINT 1,(\d+)/) || [])[1]].join()); if (r.length === 1) window.__cv = cv.toDataURL(); re.lastIndex = o + wb * H; }
  return { s: s.split('BITMAP')[0], r }; });
ok('TSPL: medida, separación, copias y código legible', /^SIZE 50 mm,25 mm\r\nGAP 2 mm,0 mm/.test(ts.s) && ts.r.join(' ') === '50,200,7501111,3 50,200,CUA-200,4', JSON.stringify(ts)); fs.writeFileSync(path.join(OUT, 'termica.png'), Buffer.from((await pg.evaluate(() => __cv)).split(',')[1], 'base64'));
const es = await pg.evaluate(async () => { __bt.length = 0; btGuardar({ tipo: 'escpos' }); await etqBT(__l(), { ...etqCfg(), papel: 'rollo', tam: '50x25' }); let n = 0; for (let i = 0; i < __bt.length - 3; i++) if (__bt[i] === 0x1d && __bt[i + 1] === 0x76 && __bt[i + 2] === 0x30 && __bt[i + 4] === 72) n++; return [n, __bt.slice(0, 2).join(), __bt.slice(-4).join()]; });
ok('ESC/POS: 7 etiquetas (2 bloques cada una) y un solo corte', es.join('|') === '14|27,64|29,86,66,0', es.join('|'));
const fa = await pg.evaluate(async () => { btGuardar({ tipo: 'tspl' }); BT.ch.writeValueWithResponse = async () => { throw new DOMException('x', 'NetworkError'); }; await etqBT(__l(), etqCfg()); await new Promise(r => setTimeout(r, 300)); return document.querySelector('.sheet-bg:last-child').innerText; }); ok('si falla, ofrece reintentar o imagen', /No se pudo imprimir/.test(fa) && /Reintentar/.test(fa) && /Enviar como imagen/.test(fa));
// el ticket por Bluetooth sigue igual: lo arma con lo que devuelve ticketCanvas
ok('ticket por Bluetooth sigue imprimiendo', await pg.evaluate(async () => { cerrarHojas(); __bt.length = 0; BT.ch = { properties: { write: true }, writeValueWithResponse: async d => { __bt.push(...new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength))); } }; const g = window.ticketCanvas; const cv = document.createElement('canvas'); cv.width = 576; cv.height = 80; ticketCanvas = async () => cv; await ACC.btPrueba(); ticketCanvas = g; return String.fromCharCode(...__bt.slice(0, 40)); }).then(s => /^SIZE 72 mm,13 mm\r\nGAP 0 mm/.test(s)));
// imagen
const im = await pg.evaluate(async () => { const r = []; const d = window.descargar; descargar = (f, n) => r.push(n); await etqImagen(__l(), etqCfg()); descargar = d; return r; }); ok('como imagen: una por producto', im.join() === 'etiqueta-audifonos-inalambricos.png,etiqueta-cuaderno-profesional-cuadriculado-de-200.png', im.join());
// 8. desde una compra
await api('compra', { items: [{ productoId: P.aud, cantidad: 6, costo: 300 }, { productoId: P.blu, variante: 'Talla: M', cantidad: 4, costo: 190 }], metodo: 'Efectivo', fecha: new Date().toISOString().slice(0, 10) }, tok).then(r => r.ok || console.log(r));
await pg.reload(); await w(2500); await pg.evaluate(() => cerrarHojas()); await pg.ir('compras'); await w(800); await pg.tocar('[data-a=verCompra]', 700); await pg.cap('compra'); await tx('Etiquetas'); await w(700);
ok('compra: 6 audífonos y 4 blusas M', /Imprimir 10 etiquetas/.test(await pie()) && /Blusa manga larga · M/.test(await eh('#et-l')) && !/Bocina/.test(await eh('#et-l')), (await pie()) + ' ' + await eh('#et-l')); await pg.cap('compra-etiquetas');
// 9. permisos
const pc = await nuevaPagina({ token: tc }); await pc.goto('http://localhost:8765/'); await pc.waitForTimeout(2500); await pc.evaluate(() => cerrarHojas()); await pc.ir('productos'); ok('cajero: sin botón', !(await pc.evaluate(() => !!document.querySelector('[data-a=etiquetas]'))));
const pb = await nuevaPagina({ token: tb }); await pb.goto('http://localhost:8765/'); await pb.waitForTimeout(2500); await pb.evaluate(() => cerrarHojas()); await pb.ir('productos'); ok('bodega: con botón', await pb.evaluate(() => !!document.querySelector('[data-a=etiquetas]')));
// 10. oscuro y computadora
await pg.evaluate(() => { cerrarHojas(); }); await pg.emulateMedia({ colorScheme: 'dark' }); await pg.evaluate(() => { LS.set('modoT', 'auto'); try { aplicarTema(S.tema); } catch (e) {} }); await pg.ir('productos'); await pg.accion('etiquetas', 700); await pg.cap('oscuro');
const pp = await nuevaPagina({ token: tok, pc: 1 }); await pp.goto('http://localhost:8765/'); await pp.waitForTimeout(2500); await pp.evaluate(() => cerrarHojas()); await pp.ir('productos'); await pp.cap('pc-productos'); await pp.accion('etiquetas', 700); await pp.cap('pc');
await cerrar(); process.exit(0);
