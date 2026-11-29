// Menú más simple (1.9.99): módulos gemelos en un botón con pestañas y Proyectos solo donde el giro lo usa
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/59-menu-simple.mjs
import { nuevaPagina, cerrar, ok, api, db } from './base.mjs';

async function negocio(giro, nombre, wa) {
  const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: nombre, nombre: 'Prueba ' + giro, giro, whatsapp: wa, pin: '1234' });
  if (!r.ok) throw new Error('registrar ' + giro + ': ' + r.error);
  return r.data.token;
}
const menu = pg => pg.evaluate(() => { const h = ACC.mas(); return [...h.el.querySelectorAll('.mgrid .mi span')].map(s => s.textContent); });
const cerrarMenu = pg => pg.evaluate(() => cerrarHojas());
const tabs = pg => pg.evaluate(() => { const el = document.querySelector('#subtabs'); return el && !el.hidden ? [...el.querySelectorAll('button')].map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')) : []; });

// 1) Carwash: 10 botones, lo del giro primero
const tCw = await negocio('carwash', 'Lavado Menú', '96000591');
let pg = await nuevaPagina({ token: tCw });
await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2500);
let m = await menu(pg);
ok('Carwash: 10 botones', m.length === 10, m.join(', '));
ok('Carwash: orden Patio, Agenda, Ventas… Ajustes', m.join('|') === 'Patio|Agenda|Ventas|Tienda en línea|Productos|Clientes|Compras|Caja|Reportes|Ajustes', m.join('|'));
ok('Carwash: sin Proyectos, Gastos, Precios, Usuarios', !m.some(x => /Proyectos|Gastos|Precios|Usuarios|Proveedores|Mensajes/.test(x)));
await pg.waitForTimeout(400); await pg.cap('carwash-menu');
await cerrarMenu(pg);

// 2) Pestañas: Caja · Gastos
await pg.ir('caja');
ok('Caja: pestañas Caja y Gastos', JSON.stringify(await tabs(pg)) === JSON.stringify(['Caja*', 'Gastos']), JSON.stringify(await tabs(pg)));
await pg.cap('caja-pestanas');
await pg.tocar('#subtabs [data-v="gastos"]', 900);
ok('Tocar «Gastos» abre Gastos', await pg.evaluate(() => S.vista) === 'gastos' && JSON.stringify(await tabs(pg)) === JSON.stringify(['Caja', 'Gastos*']));
await pg.cap('gastos-pestanas');
await pg.ir('vender');
ok('Ventas: pestañas Vender e Historial', JSON.stringify(await tabs(pg)) === JSON.stringify(['Vender*', 'Historial']), JSON.stringify(await tabs(pg)));
await pg.ir('pedidos');
ok('Tienda en línea: Pedidos, Mensajes, Mi tienda', JSON.stringify(await tabs(pg)) === JSON.stringify(['Pedidos*', 'Mensajes', 'Mi tienda']), JSON.stringify(await tabs(pg)));
await pg.ir('reportes');
ok('Reportes sin pestañas', (await tabs(pg)).length === 0);

// 3) Enlace directo #gastos
const pgH = await nuevaPagina({ token: tCw });
await pgH.goto('http://localhost:8765/#gastos'); await pgH.waitForTimeout(2500);
ok('Enlace #gastos abre Gastos con sus pestañas', await pgH.evaluate(() => S.vista) === 'gastos' && (await tabs(pgH)).includes('Gastos*'), JSON.stringify(await tabs(pgH)));

// 4) Contador del botón «Tienda en línea» = pedidos + mensajes
m = await pg.evaluate(() => { S.pedidosNuevos = 2; S.chatsNuevos = 3; ACC.mas(); const b = [...document.querySelectorAll('.mgrid .mi')].find(x => /Tienda en línea/.test(x.textContent)); return b && b.querySelector('.cnt') ? b.querySelector('.cnt').textContent : ''; });
ok('Contador de Tienda en línea suma 2 + 3', m === '5', m);
await cerrarMenu(pg);

// 5) Cajero: sin «Mi tienda» ni «Usuarios»
const cj = await pg.evaluate(() => { const r = S.user.rol; S.user.rol = 'cajero'; ir('pedidos'); const t = [...document.querySelectorAll('#subtabs button')].map(b => b.textContent.trim()); const hm = ACC.mas(); const mm = [...hm.el.querySelectorAll('.mgrid .mi span')].map(s => s.textContent); cerrarHojas(); ir('ajustes'); const ta = [...document.querySelectorAll('#subtabs button')].length; S.user.rol = r; return { t, mm, ta }; });
ok('Cajero: Tienda en línea con Pedidos y Mensajes, sin Mi tienda', JSON.stringify(cj.t.map(x => x.replace(/\s*\d+$/, ''))) === JSON.stringify(['Pedidos', 'Mensajes']), JSON.stringify(cj.t));
ok('Cajero: Ajustes sin pestaña de Usuarios', cj.ta === 0, String(cj.ta));
ok('Cajero: no ve Reportes', !cj.mm.includes('Reportes'), cj.mm.join(','));

// 6) Computadora: un botón por grupo arriba
const pc = await nuevaPagina({ token: tCw, pc: true });
await pc.goto('http://localhost:8765/'); await pc.waitForTimeout(2500); await pc.ir('caja');
const top = await pc.evaluate(() => [...document.querySelectorAll('#tnav button')].map(b => b.textContent.trim()));
ok('Computadora: sin Gastos ni Mensajes sueltos arriba', !top.some(x => /^Gastos|^Mensajes|^Mi tienda/.test(x)), top.join('|'));
ok('Computadora: Caja marcado estando en Caja', await pc.evaluate(() => [...document.querySelectorAll('#tnav button.on')].map(b => b.textContent.trim()).join()) === 'Caja');
await pc.cap('pc-caja');

// 7) Restaurante: Mesas, Cocina, Eventos + base; Ventas sin pestañas (se vende desde Mesas)
const tRe = await negocio('comida', 'Comedor Menú', '96000592');
pg = await nuevaPagina({ token: tRe });
await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2500);
m = await menu(pg);
ok('Restaurante: 11 botones con Mesas, Cocina y Eventos primero', m.length === 11 && m.slice(0, 3).join('|') === 'Mesas|Cocina|Eventos', m.join('|'));
await pg.cap('restaurante-menu'); await cerrarMenu(pg);
await pg.ir('ventas');
ok('Restaurante: Ventas sin pestañas', (await tabs(pg)).length === 0, JSON.stringify(await tabs(pg)));

// 8) Pulpería: 8 botones; si ya tenía proyectos, le siguen saliendo
const tPu = await negocio('tienda', 'Pulpería Menú', '96000593');
pg = await nuevaPagina({ token: tPu });
await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2500);
m = await menu(pg);
ok('Pulpería: 8 botones sin Proyectos', m.length === 8 && !m.includes('Proyectos'), m.join('|'));
await pg.cap('pulperia-menu'); await cerrarMenu(pg);
const pj = await api('guardarProyecto', { registro: { nombre: 'Tanda de rosquillas' } }, tPu);
ok('Se creó un proyecto en la pulpería', pj.ok, pj.error);
const pg2 = await nuevaPagina({ token: tPu });
await pg2.goto('http://localhost:8765/'); await pg2.waitForTimeout(5000);
m = await menu(pg2);
ok('Pulpería con proyectos: le sale Proyectos', m.includes('Proyectos'), m.join('|'));
const cfg = (db.T.Config || []).filter(x => x.clave === 'proyectos').map(x => x.valor);
ok('Se guardó la función Proyectos encendida', cfg.includes('si'), JSON.stringify(cfg));
await cerrarMenu(pg2);

// 9) Ajustes › Funciones: Proyectos aparece como función
await pg2.ir('ajustes');
ok('Ajustes: casilla «Proyectos y producción»', await pg2.evaluate(() => !!document.querySelector('[data-k="proyectos"]')));

await cerrar();
