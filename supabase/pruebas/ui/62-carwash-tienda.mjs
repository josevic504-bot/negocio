// Carwash en la tienda en línea: sin dirección de entrega aunque el negocio entregue a domicilio, y hoy solo horas que no han pasado
import { nuevaPagina, cerrar, ok, api, db } from './base.mjs';
import { btn } from './lib.mjs';
db.push = q => (q.lista ? [] : true);
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Carwash Centro', nombre: 'Vic', giro: 'carwash', whatsapp: '96000060', pin: '1234' });
const tok = r.data.token, A = (a, d) => api(a, d, tok);
await A('cargarEjemplos', {});
const neg = (await A('bootstrap', {})).data.negocioId;
await A('guardar', { entidad: 'Config', registro: { tienda: 'si', tiendaEntrega: 'domicilio', tiendaAbre: '00:00', tiendaCierra: '23:59', tiendaDias: '0,1,2,3,4,5,6' } });
const ahora = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Tegucigalpa', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Tegucigalpa' }).format(new Date());
// servidor: una hora de hoy que ya pasó se rechaza
const t0 = (await api('tiendaInfo', { negocio: neg })).data, lav = t0.productos.find(p => p.nombre === 'Lavado y aspirado');
const pasada = ahora > '00:30' ? '00:00' : null;
if (pasada) { const x = await api('pedir', { negocio: neg, nombre: 'Prueba', telefono: '99112233', entrega: 'domicilio', direccion: 'Col X', cita: hoy, hora: pasada, vehiculo: 'Yaris', placa: '', pago: 'Efectivo', nota: '', items: [{ id: lav.id, cantidad: 1, opcion: 'Tamaño: Sedán' }] });
  ok('Servidor: una hora de hoy que ya pasó se rechaza', !x.ok && /ya pasó/.test(x.error), x.error); }
const pg = await nuevaPagina({});
await pg.goto('http://localhost:8765/?tienda=' + neg); await pg.waitForTimeout(2500);
await pg.evaluate(id => { T.cart = {}; T.cart[id + '\u0001Tamaño: Sedán'] = 1; guardarCarrito(); }, lav.id);
await pg.evaluate(() => tCarrito()); await pg.waitForTimeout(800);
if (!(await pg.evaluate(() => !!document.querySelector('#tc')))) { await pg.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Ver mi pedido|Tu pedido|Hacer pedido|Pedir/.test(x.textContent)); if (b) b.click(); }); await pg.waitForTimeout(800); }
const tx = await pg.evaluate(() => document.querySelector('#tc') ? document.querySelector('#tc').innerText : '');
ok('No pide dirección de entrega ni dice «a domicilio»', !!tx && !/Dirección de entrega/.test(tx) && !/domicilio/i.test(tx), tx.slice(0, 300));
ok('Dice que el cliente trae su vehículo', /Traes tu vehículo/.test(tx));
await pg.evaluate(d => { const b = document.querySelector(`#tc [data-dia="${d}"]`); if (b) b.click(); }, hoy); await pg.waitForTimeout(400);
const horas = await pg.evaluate(() => [...document.querySelectorAll('#tc-horas [data-hora]')].map(b => b.dataset.hora).filter(Boolean));
ok('Hoy solo ofrece horas que no han pasado', horas.length > 0 ? horas.every(h => h > ahora) : true, ahora + ' → ' + horas.slice(0, 4).join(','));
await pg.evaluate(() => document.querySelector('#tc-horas').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(200);
await pg.cap('carwash-tienda-horas');
if (horas.length) {
  await pg.tocar(`#tc-horas [data-hora="${horas[0]}"]`, 300);
  await pg.fill('#tc-n', 'José'); await pg.fill('#tc-t', '33130265');
  await pg.evaluate(() => { const v = document.querySelector('#tc-v') || document.querySelector('[id^="tc-ve"]'); if (v) v.value = 'Toyota Yaris'; });
  const ids = await pg.evaluate(() => [...document.querySelectorAll('#tc input')].map(i => i.id).join(','));
  for (const id of ['tc-vh', 'tc-veh', 'tc-v']) { if (ids.split(',').includes(id)) await pg.fill('#' + id, 'Toyota Yaris'); }
  await btn(pg, /Apartar mi lavado/, 2500);
  const p = (db.T.Pedidos || []).slice(-1)[0];
  ok('El apartado entra con «recoger», sin dirección ni envío', p && p.entrega === 'recoger' && !p.direccion && Number(p.envio) === 0 && p.hora === horas[0], p && JSON.stringify({ e: p.entrega, d: p.direccion, env: p.envio, h: p.hora, ids }));
}
// Ya cerró por hoy: el botón «Hoy» no aparece y el calendario empieza mañana
await pg.goto('http://localhost:8765/?tienda=' + neg); await pg.waitForTimeout(2500);
await pg.evaluate(id => { T.info.negocio.abre = '00:00'; T.info.negocio.cierra = '00:40'; T.cita = ''; T.hora = ''; T.cart = {}; T.cart[id + '\u0001Tamaño: Sedán'] = 1; guardarCarrito(); tCarrito(); }, lav.id); await pg.waitForTimeout(800);
const dias = await pg.evaluate(() => [...document.querySelectorAll('.hoja:last-of-type #tc-dias [data-dia], #tc-dias [data-dia]')].map(b => b.textContent.trim()));
ok('Si ya no quedan horas hoy, no ofrece «Hoy»', dias.length && !dias.includes('Hoy') && dias[0] === 'Mañana', dias.join(','));
await pg.evaluate(() => document.querySelector('#tc-dias').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(200);
await pg.cap('carwash-tienda-sin-hoy');
await cerrar(); process.exit(0);
