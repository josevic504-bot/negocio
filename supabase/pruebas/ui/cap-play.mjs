// Capturas para la ficha de Google Play: negocio de ejemplo con datos realistas. Uso: OUT=/tmp/play node ui/cap-play.mjs [tel|tab]
import { nuevaPagina, cerrar, api, esperar } from './base.mjs';
import fs from 'node:fs';
const dataUri = f => f ? 'data:image/webp;base64,' + fs.readFileSync('/tmp/play/fotos/' + f.replace('muestra/', '')).toString('base64') : '';
const modo = process.argv[2] || 'tel';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería La Bendición', nombre: 'Doña Marta', giro: 'tienda', whatsapp: '99887711', pin: '1234' });
const tok = r.data.token;
await api('guardar', { entidad: 'Config', registro: { eslogan: 'De todo un poco, cerca de tu casa', direccion: 'Col. Trejo, San Pedro Sula', telefono: '9988-7711' } }, tok);
const P = [['Arroz 1 lb', 'Abarrotes', 18, 13, 80, 'muestra/arroz-1-lb.webp'], ['Frijoles rojos 1 lb', 'Abarrotes', 25, 19, 60, 'muestra/frijoles-rojos-1-lb.webp'], ['Aceite 750 ml', 'Abarrotes', 68, 55, 30, 'muestra/aceite-750-ml.webp'], ['Refresco 2 L', 'Bebidas', 55, 42, 48, 'muestra/refresco-2-l.webp'],
  ['Agua purificada 1 L', 'Bebidas', 15, 9, 60, ''], ['Leche entera 1 L', 'Lácteos', 34, 27, 36, ''], ['Churros de maíz', 'Snacks', 12, 8, 90, ''], ['Jabón de lavar', 'Limpieza', 22, 16, 40, '']];
const prods = [];
for (const [nombre, categoria, precio, costo, stock, foto] of P) prods.push((await api('guardar', { entidad: 'Productos', registro: { nombre, categoria, precio, costo, stock, foto: dataUri(foto), tipo: 'producto', activo: true } }, tok)).data || console.log('prod', nombre));
const C = [['Ana Martínez', '98765432'], ['Carlos Reyes', '33451122'], ['Gabriela Pineda', '31784545'], ['Jorge Castillo', '88902233'], ['Lucía Hernández', '97001234']];
const clis = []; for (const [nombre, telefono] of C) clis.push((await api('guardar', { entidad: 'Clientes', registro: { nombre, telefono } }, tok)).data.id);
const it = (i, c) => ({ productoId: prods[i].id, descripcion: prods[i].nombre, cantidad: c, precio: prods[i].precio });
const V = [[[it(0, 5), it(1, 3), it(2, 1)], 'Efectivo'], [[it(3, 2), it(6, 4)], 'Efectivo'], [[it(4, 6)], 'Transferencia'], [[it(0, 10), it(1, 6), it(5, 2)], 'Crédito', 0], [[it(2, 2), it(7, 3)], 'Efectivo'],
  [[it(3, 3), it(4, 4), it(6, 6)], 'Tarjeta'], [[it(5, 3), it(0, 4)], 'Crédito', 1], [[it(1, 4), it(7, 2)], 'Efectivo'], [[it(6, 8), it(3, 1)], 'Efectivo'], [[it(2, 1), it(0, 3), it(5, 1)], 'Efectivo']];
for (const [items, metodo, c] of V) { const d = { items, metodo, descuento: 0 }; if (c !== undefined) d.clienteId = clis[c]; else if (Math.random() < .4) d.clienteId = clis[2 + Math.floor(Math.random() * 3)]; const t = items.reduce((a, i) => a + i.cantidad * i.precio, 0); if (metodo === 'Efectivo') d.recibido = Math.ceil(t / 100) * 100; if (metodo === 'Crédito') d.recibido = 0; const x = await api('venta', d, tok); if (!x.ok) console.log('venta', x.error); }
await api('guardar', { entidad: 'Gastos', registro: { concepto: 'Bolsas y empaques', categoria: 'Insumos', monto: 120, metodo: 'Efectivo', fecha: new Date().toISOString().slice(0, 10) } }, tok).then(x => x.ok || console.log('gasto', x.error));
const pg = await nuevaPagina({ token: tok, tablet: modo === 'tab' });
if (modo === 'tel') await pg.setViewportSize({ width: 360, height: 640 });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(2500);
const css = '.banner,#pp-card,#mu-bar,#apk-bar,.toast,#toasts,.pasos-card,#pasos{display:none!important}';
await pg.addStyleTag({ content: css }); await pg.evaluate(() => { S.f.avFotoOff = true; });
const cap = async n => { await pg.waitForTimeout(900); await pg.screenshot({ path: `${process.env.OUT}/${modo}-${n}.png` }); };
for (const v of ['inicio', 'vender', 'productos', 'clientes', 'caja', 'reportes']) { try { await pg.ir(v); await pg.evaluate(() => scrollTo(0, 0)); await cap(v); } catch (e) { console.log(v, e.message); } }
// Cobro: carrito con productos
try { await pg.ir('vender'); for (const i of [0, 1, 2]) { await pg.evaluate(id => { const e = document.querySelector(`.pc[data-a=vadd][data-id="${id}"]`); if (e) e.click(); }, prods[i].id); await pg.waitForTimeout(300); } await pg.accion('abrirCobro', 900); await cap('cobro'); await pg.evaluate(() => cerrarHojas()); } catch (e) { console.log('cobro', e.message); }
// Tienda en línea
try { const link = await pg.evaluate(() => linkTienda()); const u = new URL(link); const slug = u.searchParams.get('tienda') || u.pathname.split('/').filter(Boolean).pop(); console.log('tienda', link, slug); const t = await nuevaPagina({ tablet: modo === 'tab' }); if (modo === 'tel') await t.setViewportSize({ width: 360, height: 640 }); await t.goto('http://localhost:8765/?tienda=' + slug); await t.waitForTimeout(5000); await t.addStyleTag({ content: css }); await t.waitForTimeout(500); await t.screenshot({ path: `${process.env.OUT}/${modo}-tienda.png` }); } catch (e) { console.log('tienda', e.message); }
await cerrar(); process.exit(0);
