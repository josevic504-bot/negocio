// 1.9.124: apertura de caja (función en prueba «apertura»): aviso en Inicio y en Caja, hoja «Abrir caja», caja abierta y cierre con ese fondo.
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas TZ=America/Tegucigalpa node ui/74-apertura.mjs
import { nuevaPagina, ok, cerrar, esperar, api, OUT } from './base.mjs';
import { db } from '../prueba.mjs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería La Bendición', nombre: 'María', giro: 'tienda', whatsapp: '99881144', pin: '1234' });
const tok = r.data.token, nid = db.T.Licencias[db.T.Licencias.length - 1].id;
await api('guardar', { entidad: 'Config', registro: { fondoCaja: '500' } }, tok);
const vis = (pg, s, t) => pg.evaluate(([s, t]) => [...document.querySelectorAll(s)].some(e => e.getBoundingClientRect().width > 0 && (!t || e.textContent.includes(t))), [s, t]);

// Sin la función en prueba: nada cambia
let pg = await nuevaPagina({ token: tok }); await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(1000);
ok('Sin la función: Inicio sin aviso de caja', !(await vis(pg, '.ap-av')));
await pg.ir('caja'); await pg.waitForTimeout(500);
ok('Sin la función: Caja sin aviso ni botón «Abrir caja»', !(await vis(pg, '.ap-c')) && !(await vis(pg, '[data-a="abrirCaja"]')));
await pg.close();

db.T.Licencias.find(l => l.id === nid).beta = 'apertura';
pg = await nuevaPagina({ token: tok }); await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(1200);
ok('Inicio: aviso «La caja no está abierta»', await vis(pg, '.ap-av', 'La caja no está abierta'));
await pg.evaluate(() => scrollTo(0, 0)); await pg.cap('apertura-inicio');
await pg.tocar('.ap-av', 900); await esperar(pg);
ok('El aviso lleva a Caja', await pg.evaluate(() => S.vista === 'caja'));
ok('Caja: aviso y botón «Abrir caja»', await vis(pg, '.ap-c', 'La caja no está abierta') && await vis(pg, '[data-a="abrirCaja"]'));
await pg.cap('apertura-caja-sin-abrir');
await pg.accion('abrirCaja', 600);
ok('Hoja «Abrir caja» con el fondo de Ajustes puesto', (await pg.inputValue('#ac-f')) === '500');
await pg.fill('#ac-f', ''); await pg.evaluate(() => document.querySelector('.billetes').open = true);
await pg.fill('[data-d="100"]', '4'); await pg.fill('[data-d="20"]', '2'); await pg.waitForTimeout(200);
ok('Contar billetes: 4 × 100 + 2 × 20 = 440', (await pg.inputValue('#ac-f')) === '440');
ok('Avisa que faltan L 60 para el fondo de Ajustes', /Faltan L\s?60\.00/.test(await pg.evaluate(() => document.querySelector('#ac-w').textContent)));
await pg.fill('#ac-n', 'Billetes de 20 para el cambio');
await pg.cap('apertura-hoja');
await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].filter(e => e.getBoundingClientRect().width > 0 && e.textContent.trim() === 'Abrir caja' && !e.dataset.a).pop(); b.click(); }); await pg.waitForTimeout(1500); await esperar(pg);
ok('Caja abierta: «Abierta por María hoy a las … con L 440»', await vis(pg, '.ap-l', 'Abierta por María hoy') && await vis(pg, '.ap-l', '440.00'));
ok('Marca que el fondo de Ajustes es L 500', await vis(pg, '.ap-l i', '500.00'));
ok('Fondo inicial (apertura) L 440 y ya no sale el aviso', await vis(pg, '.cj-r', 'Fondo inicial (apertura)') && !(await vis(pg, '.ap-c')));
await pg.evaluate(() => scrollTo(0, 0)); await pg.cap('apertura-caja-abierta');
await pg.accion('cerrarCaja', 700);
ok('Cierre: el fondo viene con lo de la apertura (440)', (await pg.inputValue('#cc-f')) === '440');
await pg.cap('apertura-cierre');
await pg.evaluate(() => cerrarHojas());
await pg.ir('inicio'); await pg.waitForTimeout(800);
ok('Inicio: ya no avisa', !(await vis(pg, '.ap-av')));
await pg.close();
await cerrar();
