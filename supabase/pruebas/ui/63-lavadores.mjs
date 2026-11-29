// Carwash · Lavadores (1.9.102): lista del día, «Llegó», ficha con la semana, adelanto, pagar y ajustes
import { nuevaPagina, cerrar, ok, api, db } from './base.mjs';
import { btn } from './lib.mjs';
db.push = q => (q.lista ? [] : true);
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Lavado Express Centro', nombre: 'Marvin Reyes', giro: 'carwash', whatsapp: '96000061', pin: '1234' });
const tok = r.data.token, A = (a, d) => api(a, d, tok);
await A('cargarEjemplos', {});
const b = (await A('bootstrap', {})).data, P = n => b.productos.find(p => p.nombre === n);
await A('guardar', { entidad: 'Config', registro: { lavPago: 'Sedán=40;Camioneta=50', lavPagoBase: '40', lavExtra: 'Pulido y encerado=60', lavBonos: 'carros=3:200;asistencia=150;puntual=100' } });
const hoyD = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Tegucigalpa' })).getDay(), todos = '0,1,2,3,4,5,6', sinHoy = [0, 1, 2, 3, 4, 5, 6].filter(x => x !== hoyD).join(',');
const K = (await A('lavadorGuardar', { registro: { nombre: 'Kevin Mejía', telefono: '99001122', dias: todos, entra: '06:00' } })).data;
db.T.Lavadores.find(l => l.id === K.id).creado = '2026-11-01T08:00'; // ya trabajaba: los días sin marcar salen como falta
const J = (await A('lavadorGuardar', { registro: { nombre: 'Josué Paz', dias: todos, entra: '06:00' } })).data;
await A('lavadorGuardar', { registro: { nombre: 'Pedro Díaz', dias: sinHoy, entra: '07:00' } });
await A('lavAsistencia', { lavadorId: J.id, hora: '06:25' }); // tarde
const lav = P('Lavado y aspirado'), pul = P('Pulido y encerado');
for (const [tv, its] of [['Sedán', [{ productoId: lav.id }]], ['Camioneta', [{ productoId: lav.id }, { productoId: pul.id, lavador: 'Josué Paz' }]], ['Sedán', [{ productoId: lav.id }]]]) {
  const o = (await A('ordenGuardar', { registro: { cliente: 'Cliente', equipo: 'Carro', falla: 'x', lavador: 'Kevin Mejía', tipoVeh: tv, items: its } })).data;
  await A('ordenGuardar', { registro: { id: o.id, estado: 'listo' } });
}
const pg = await nuevaPagina({ token: tok });
await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2500);

await pg.ir('ordenes'); await pg.waitForTimeout(800);
const tabs = await pg.evaluate(() => [...document.querySelectorAll('#subtabs button')].map(b => b.textContent.trim()));
ok('El Patio tiene pestañas Patio y Lavadores', tabs.join('|') === 'Patio|Lavadores', tabs);
await pg.ir('lavadores'); await pg.waitForTimeout(900);
let tx = await pg.txt();
ok('Lista: trabajan 2 hoy, Pedro libre', /Trabajan hoy\s*2/.test(tx) && /Libre hoy/.test(tx), tx.slice(0, 300));
ok('Josué llegó tarde', /tarde/.test(tx));
await pg.cap('lavadores-hoy');
await pg.tocar(`[data-a="lavLlego"][data-id="${K.id}"]`, 1200);
tx = await pg.txt();
ok('«Llegó» marca a Kevin y el cupo sube a 2', /Llegaron\s*2/.test(tx) && /Caben por hora\s*2/.test(tx) && (db.T.Asistencia || []).some(a => a.lavadorId === K.id), tx.slice(0, 300));
await pg.cap('lavadores-llegaron');

await pg.tocar(`.lav[data-id="${K.id}"] .tx`, 900);
tx = await pg.evaluate(() => document.querySelector('#lv-f').innerText);
ok('Ficha: 3 carros (2 sedán × 40 + 1 camioneta × 50) y bono de carros', /Sedán · 2 × L\s40/.test(tx) && /Camioneta · 1 × L\s50/.test(tx) && /3 carros o más/.test(tx), tx.slice(0, 500));
const pd = await pg.evaluate(() => { const b = [...document.querySelectorAll('.lav-as .d')].find(x => !x.disabled && x.classList.contains('fal')); return b ? b.dataset.lvd : ''; });
if (pd) { await pg.tocar(`[data-lvd="${pd}"]`, 600); await pg.cap('lavador-marcar-dia'); await btn(pg, /^Llegó$/, 1200);
  ok('Marcar un día pasado desde la ficha', (db.T.Asistencia || []).some(a => a.lavadorId === K.id && a.dia === pd), pd); }
await pg.tocar('[data-lv="adelanto"]', 600);
await pg.fill('#lm-m', '100'); await pg.fill('#lm-d', 'Para el bus');
await btn(pg, /^Guardar$/, 1200);
tx = await pg.evaluate(() => document.querySelector('#lv-f').innerText);
ok('Adelanto aparece y se resta', /Para el bus/.test(tx) && /Adelantos\s*−L\s100/.test(tx) && (db.T.Gastos || []).some(g => g.detalle === 'Adelanto a Kevin Mejía'), tx.slice(0, 600));
await pg.cap('lavador-ficha');
const s = (await A('lavSemana', { lavadorId: K.id })).data;
await pg.evaluate(() => { window.open = () => null; });
await pg.evaluate(() => document.querySelector('.lav-as').scrollIntoView({ block: 'center' }));
const dias = await pg.evaluate(() => [...document.querySelectorAll('.lav-as .d')].map(b => b.querySelector('small').textContent));
ok('Asistencia: 7 días en la ficha (incluye domingo)', dias.length === 7 && dias.some(d => d.startsWith('Dom')), dias);
ok('Ficha: total de bonos y total de carros', /Total bonos/.test(tx) || /Total bonos/.test(await pg.evaluate(() => document.querySelector('#lv-f').innerText)));
await btn(pg, /Pagar semana/, 800);
await pg.fill('#lp-m', String(s.total - 50));
ok('Pagar menos avisa que el resto pasa a la semana siguiente', /pasa a la semana siguiente/.test(await pg.evaluate(() => document.querySelector('#lp-r').innerText)));
await pg.cap('lavador-pagar-parte');
await btn(pg, /^Pagar$/, 1500);
ok('Pagar registra el gasto Planilla por lo pagado y el saldo pasa', (db.T.Gastos || []).some(g => g.detalle === 'Pago semanal a Kevin Mejía' && g.monto === s.total - 50) && (db.T.LavMovs || []).some(m => m.tipo === 'saldo' && m.monto === 50) && /Pagado/.test(await pg.evaluate(() => document.querySelector('#lv-f').innerText)), s.total);
await pg.cap('lavador-pagado');
await pg.evaluate(() => cerrarHojas()); await pg.waitForTimeout(300);

await pg.accion('lavAjustes', 900);
ok('Ajustes muestra el pago por tipo y bonos', await pg.evaluate(() => document.querySelector('[data-pg="Sedán"]').value === '40'));
await pg.fill('#la-as', '175');
await btn(pg, /^Guardar$/, 1200);
ok('Ajustes se guardan', /asistencia=175/.test((db.T.Config || []).find(c => c.clave === 'lavBonos').valor));
await pg.accion('lavAjustes', 900); await pg.evaluate(() => document.querySelector('#la-tot').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(200);
ok('Ajustes: suma de bonos (200 + 175 + 100 = 475)', /475/.test(await pg.evaluate(() => document.querySelector('#la-tot').textContent)));
await pg.cap('lavadores-ajustes'); await pg.evaluate(() => cerrarHojas());

await pg.accion('lavNuevo', 700);
ok('Nuevo lavador: los 7 días caben y vienen marcados', await pg.evaluate(() => document.querySelectorAll('#lv-d button.on').length === 7));
await pg.fill('#lv-n', 'Luis Castro'); await pg.fill('#lv-e', '08:00');
await pg.cap('lavador-nuevo');
await btn(pg, /^Guardar$/, 1200);
ok('Nuevo lavador guardado con domingo', (db.T.Lavadores || []).some(l => l.nombre === 'Luis Castro' && l.dias.split(',').includes('0')));

await pg.ir('ordenes'); await pg.waitForTimeout(800);
await pg.accion('nuevaOrden', 1000);
const dl = await pg.evaluate(() => [...document.querySelectorAll('#dl-or-lv option')].map(o => o.value));
ok('En el Patio el lavador se elige de la lista (los que llegaron primero)', dl[0] === 'Josué Paz' || dl[0] === 'Kevin Mejía', dl);
await cerrar(); process.exit(0);
