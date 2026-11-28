// Productos › «Cargar productos desde Excel» para el dueño, con el Excel que descarga la app Treinta (tal cual)
import { nuevaPagina, ok, cerrar, esperar, api, db } from './base.mjs';
import { paso } from './lib.mjs';
import fs from 'node:fs'; import path from 'node:path';
const AQUI = path.dirname(new URL(import.meta.url).pathname), OUT = process.env.OUT;
const XLSX_JS = fs.readFileSync(path.join(AQUI, '../node_modules/xlsx/dist/xlsx.full.min.js'));

const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Andres VM', nombre: 'Andrés', giro: 'tienda', whatsapp: '98760054', pin: '1234' });
const tok = reg.data.token;
await api('guardar', { entidad: 'Productos', registro: { nombre: 'Arroz 1 lb', categoria: 'Granos', precio: 18, costo: 14, stock: 50, tipo: 'producto' } }, tok);
const pg = await nuevaPagina({ token: tok });
await pg.route(/xlsx\.full\.min\.js/, rt => rt.fulfill({ status: 200, contentType: 'text/javascript', body: XLSX_JS }));
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(1200);
await pg.evaluate(() => { try { cerrarHojas(); } catch (e) {} });
await pg.ir('productos');
await paso(pg, 'Productos: botón «Cargar productos desde Excel» para el dueño', async () => (await pg.locator('[data-a="importarExcel"]').count()) === 1 && /Excel de Treinta/.test(await pg.txt()));
await pg.screenshot({ path: OUT + '/1-productos-boton.png' });
await pg.accion('importarExcel', 900);
let t = await pg.hojaTxt();
await paso(pg, 'la hoja explica «¿Vienes de Treinta?» y la plantilla', async () => /Vienes de Treinta/.test(t) && /Descargar plantilla/.test(t) && /Sube tu archivo/.test(t));
await pg.screenshot({ path: OUT + '/2-elegir-archivo.png' });
await pg.locator('.imp-f').first().setInputFiles(path.join(AQUI, 'treinta-ejemplo.xlsx')); await pg.waitForTimeout(1800);
t = await pg.hojaTxt();
await paso(pg, 'reconoce el formato de Treinta', async () => /Formato de Treinta reconocido/.test(t));
const mapa = await pg.evaluate(() => [...document.querySelectorAll('#imp-map select')].map(s => s.closest('.imp-col').querySelector('b').textContent + '=' + s.value).join('|'));
await paso(pg, 'columnas: Código, Nombre, Categoría, Notas→descripción, Cant.→existencia, Costo y Precio unitario; totales fuera', async () =>
  /Código del producto=codigo/.test(mapa) && /Nombre=nombre/.test(mapa) && /Categoría=categoria/.test(mapa) && /Notas=descripcion/.test(mapa) && /Cant\.=existencia/.test(mapa) && /Costo unitario=costo/.test(mapa) && /Precio unitario=precio/.test(mapa) && /Costo inventario=(\||$)/.test(mapa + '|') && /Precio inventario=(\||$)/.test(mapa + '|'));
await pg.evaluate(() => { const m = document.querySelector('#imp-map'); if (m) m.scrollIntoView(); });
await pg.screenshot({ path: OUT + '/3-formato-treinta.png' });
await pg.evaluate(() => { const b = [...document.querySelectorAll('.sheet-f button')].pop(); b.click(); }); await pg.waitForTimeout(1500);
t = (await pg.locator('.sheet').last().innerText()).replace(/\s+/g, ' ');
await paso(pg, 'revisar: 1 nuevo «Refesco medio litro» en «Varios» a L 17 con 2', async () => /Refesco medio litro/.test(t) && /Varios/.test(t) && /17\.00/.test(t) && /Nuevos 1/.test(t));
await paso(pg, 'revisar: avisa que se puede deshacer 24 horas', async () => /deshacer esta carga/.test(t));
await pg.screenshot({ path: OUT + '/4-revisar.png' });
await pg.evaluate(() => { const b = [...document.querySelectorAll('.sheet-f button')].pop(); b.click(); }); await pg.waitForTimeout(1800);
t = (await pg.locator('.sheet').last().innerText()).replace(/\s+/g, ' ');
await paso(pg, 'carga lista: 1 producto cargado y opción de deshacer', async () => /1 producto cargado/.test(t) && /Deshacer esta carga/.test(t));
await pg.screenshot({ path: OUT + '/5-carga-lista.png' });
const p = db.T.Productos.find(x => x.nombre === 'Refesco medio litro');
await paso(pg, 'servidor: producto con precio 17, costo 15, existencia 2, categoría Varios', async () => p && p.precio === 17 && p.costo === 15 && Number(p.stock) === 2 && p.categoria === 'Varios');
await pg.evaluate(() => cerrarHojas()); await pg.waitForTimeout(400);
await paso(pg, 'la lista de Productos ya lo muestra', async () => /Refesco medio litro/.test(await pg.txt()));
// Deshacer desde la hoja (aviso arriba)
await pg.accion('importarExcel', 900);
await paso(pg, 'al volver a abrir: aviso para deshacer la carga', async () => /Deshacer esa carga/.test(await pg.hojaTxt()));
await pg.evaluate(() => document.querySelector('[data-x="deshacer"]').click()); await pg.waitForTimeout(700);
await pg.evaluate(() => { const b = [...document.querySelectorAll('.sheet-f button, .confirm button, .modal button')].filter(x => /Deshacer la carga/.test(x.textContent)).pop(); b && b.click(); }); await pg.waitForTimeout(1500);
await paso(pg, 'deshacer: el producto nuevo se quita', async () => !db.T.Productos.some(x => x.nombre === 'Refesco medio litro'));
await pg.evaluate(() => cerrarHojas());
// El cajero no ve el botón
const cj = await api('guardarUsuario', { registro: { nombre: 'Cajero', usuario: '9911-5400', rol: 'cajero' }, clave: '5555' }, tok);
const lg = await api('login', { whatsapp: '99115400', pin: '5555' });
const pc = await nuevaPagina({ token: lg.data.token });
await pc.goto('http://localhost:8765/'); await esperar(pc, 8000); await pc.waitForTimeout(1000); await pc.evaluate(() => { try { cerrarHojas(); } catch (e) {} });
await pc.ir('productos');
await paso(pc, 'el cajero no ve «Cargar productos desde Excel»', async () => (await pc.locator('[data-a="importarExcel"]').count()) === 0);
await cerrar(); process.exit(0);
