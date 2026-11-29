// Carwash · adelantar citas cuando se libera un espacio (1.9.97): ajustes, Patio, hoja de adelanto, tienda y Agenda
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/57-carwash-adelanto.mjs
import { nuevaPagina, cerrar, ok, api, db, OUT } from './base.mjs';
import { btn } from './lib.mjs';
db.push = q => (q.lista ? [] : true);
// Hora de Honduras ahora, para que las citas queden en el futuro
const ahoraHN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Tegucigalpa', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).replace(', ', 'T');
const A0 = ahoraHN(), HOY = A0.slice(0, 10), M0 = Number(A0.slice(11, 13)) * 60 + Number(A0.slice(14, 16));
const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const r30 = m => Math.ceil(m / 30) * 30;
if (M0 > 20 * 60) { console.log('Esta prueba necesita correr antes de las 8 p. m. (hora de Honduras)'); process.exit(0); }
const H1 = hm(r30(M0 + 30)), H2 = hm(r30(M0 + 90)), H3 = hm(r30(M0 + 150));

const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Lavado Express Centro', nombre: 'Marvin Reyes', giro: 'carwash', whatsapp: '96000057', pin: '1234' });
const tok = r.data.token, A = (a, d) => api(a, d, tok);
await A('cargarEjemplos', {});
const neg = (await A('bootstrap', {})).data.negocioId;
await A('guardar', { entidad: 'Config', registro: { tienda: 'si', tiendaAbre: '00:00', tiendaCierra: '23:59', tiendaDias: '0,1,2,3,4,5,6' } });
const lav = (await api('tiendaInfo', { negocio: neg })).data.productos.find(p => p.nombre === 'Lavado y aspirado');
async function apartar(nombre, tel, hora, tam, placa, veh) {
  const p = await api('pedir', { negocio: neg, nombre, telefono: tel, entrega: 'recoger', cita: HOY, hora, vehiculo: veh, placa, pago: 'Efectivo', nota: '', items: [{ id: lav.id, cantidad: 1, opcion: 'Tamaño: ' + tam }] });
  const c = await A('estadoPedido', { id: p.data.id, estado: 'confirmado' });
  return { pedido: p.data.id, cita: c.data.citaId };
}
const carlos = await apartar('Carlos Mejía', '99887711', H1, 'Camioneta', 'HTR-7710', 'Ford Explorer');
const daniela = await apartar('Daniela Reyes', '99887722', H2, 'Sedán', 'PDA-2210', 'Honda Civic');
const jose = (await A('agendaGuardar', { registro: { tipo: 'cita', cliente: 'José Paz', telefono: '99887733', dia: HOY, hora: H3, detalle: 'Lavado completo', tipoVeh: 'Microbús', placa: 'HBC 9012' } })).data;
const ana = (await A('ordenGuardar', { registro: { cliente: 'Ana López', telefono: '99880000', equipo: 'Toyota Hilux gris', placa: 'HCB 4521', falla: 'Lavado express', lavador: 'Marvin', estado: 'proceso' } })).data;
const ordC = (await A('ordenGuardar', { registro: { cliente: 'Carlos Mejía', equipo: 'Ford Explorer', placa: 'htr 7710', falla: 'Lavado y aspirado' } })).data;
ok('La orden de Carlos se ligó a su cita por la placa', ordC.citaId === carlos.cita, ordC.citaId);

const pg = await nuevaPagina({ token: tok });
await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2500);

// 1) Ajustes › Mi tienda en línea
await pg.ir('tienda'); await pg.waitForTimeout(800);
ok('Mi tienda: lista de minutos por tipo de vehículo', await pg.evaluate(() => document.querySelectorAll('#cw-min .cw-row').length === 4));
await pg.evaluate(() => { const r = [...document.querySelectorAll('#cw-min .cw-n')].find(i => i.value === 'Sedán'); r.value = 'Turismo / Sedán'; r.dispatchEvent(new Event('input', { bubbles: true })); });
ok('Mi tienda: el campo oculto se actualiza', await pg.evaluate(() => document.querySelector('[data-k="citaMin"]').value.startsWith('Turismo / Sedán=30;Camioneta=40')));
await pg.evaluate(() => { const r = [...document.querySelectorAll('#cw-min .cw-n')].find(i => i.value === 'Turismo / Sedán'); r.value = 'Sedán'; r.dispatchEvent(new Event('input', { bubbles: true })); });
await pg.evaluate(() => document.querySelector('#cw-min').scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -120)); await pg.waitForTimeout(300);
await pg.cap('ajustes-minutos');
await pg.evaluate(() => document.querySelector('[data-k="citaLlegar"]').value = '10');
await pg.tocar('[data-a="guardarAj"][data-s="info"]', 1500);
ok('Mi tienda: se guardan los minutos', String((db.T.Config || []).find(x => x.clave === 'citaMin')?.valor || '').includes('Camioneta=40'));

// 2) Patio: Carlos con su cita; marcar Ana «Listo» → Carlos ya está en el Patio
await pg.ir('ordenes'); await pg.waitForTimeout(600);
ok('Patio: la tarjeta de Carlos muestra su cita', /Tiene cita hoy/.test(await pg.txt()));
await pg.cap('patio-con-cita');
await pg.tocar(`[data-a="ordEstado"][data-id="${ana.id}"][data-e="listo"]`, 1500);
let t = await pg.hojaTxt();
ok('Hoja: se liberó un espacio, siguiente Carlos, ya está en el Patio', /Siguiente cita: Carlos/.test(t) && /Ya está en el Patio/.test(t) && /Ahora/.test(t) && !/Tamaño/.test(t), t.slice(0, 220));
await pg.cap('hoja-ya-en-patio');
await btn(pg, /Pasarlo a lavado ahora/, 1500);
ok('Carlos pasó a lavado', (db.T.Ordenes || []).find(o => o.id === ordC.id).estado === 'proceso');
ok('Su cita quedó adelantada', (db.T.Agenda || []).find(a => a.id === carlos.cita).adelanto === 'adentro');

// 3) Carlos «Listo» → Daniela no está: invitación por el chat
await pg.ir('ordenes'); await pg.waitForTimeout(600);
await pg.tocar(`[data-a="ordEstado"][data-id="${ordC.id}"][data-e="listo"]`, 1500);
t = await pg.hojaTxt();
ok('Hoja: siguiente Daniela con hora nueva', /Daniela/.test(t) && /para que llegue/.test(t) && /Invitar a pasar antes/.test(t), t.slice(0, 260));
await pg.cap('hoja-invitar');
await btn(pg, /Invitar a pasar antes/, 1500);
const cD = Object.assign({}, (db.T.Agenda || []).find(a => a.id === daniela.cita));
ok('Daniela quedó invitada', cD.adelanto === 'invitado' && cD.horaNueva && cD.horaNueva < H2, cD.adelanto + ' ' + cD.horaNueva);

// 4) Tienda: Daniela ve la invitación y acepta
const tp = await nuevaPagina({});
await tp.addInitScript(([neg, pid]) => { localStorage.setItem('gnvm@/|pedidos_' + neg, JSON.stringify([pid])); localStorage.setItem('gnvm@/|cliente_tienda', JSON.stringify({ nombre: 'Daniela Reyes', telefono: '99887722' })); }, [neg, daniela.pedido]);
await tp.goto('http://localhost:8765/?tienda=' + neg); await tp.waitForTimeout(3000);
ok('Tienda: aviso «¡Puedes pasar antes!»', await tp.evaluate(() => !!document.querySelector('#t-mis .cw-inv')));
await tp.evaluate(() => document.querySelector('#t-mis').scrollIntoView({ block: 'start' })); await tp.waitForTimeout(400);
await tp.cap('tienda-invitacion');
await tp.tocar('[data-cr][data-si="1"]', 2000);
const cD2 = (db.T.Agenda || []).find(a => a.id === daniela.cita);
ok('Tienda: Daniela aceptó, su cita queda a la hora nueva', cD2.adelanto === 'acepto' && cD2.hora === cD.horaNueva && cD2.horaOrig === H2, JSON.stringify(cD2));
ok('Tienda: ahora dice «¡adelantado!»', /adelantado/.test(await tp.evaluate(() => document.querySelector('#t-mis').innerText)));
await tp.evaluate(() => document.querySelector('#t-mis').scrollIntoView({ block: 'start' }));
await tp.cap('tienda-aceptada');

// 5) Agenda: etiquetas y «Podría pasar desde»
await pg.ir('agenda'); await pg.waitForTimeout(800);
const ta = await pg.txt();
ok('Agenda: Carlos «Entró antes» y Daniela «Adelantó»', /Entró antes/.test(ta) && /Adelantó/.test(ta), ta.slice(0, 300));
ok('Agenda: José «Podría pasar desde» cuando termine Daniela (su hora nueva + 30 min)', (() => { const h = cD.horaNueva, t = Number(h.slice(0, 2)) * 60 + Number(h.slice(3)) + 30, hh = Math.floor(t / 60); return ta.includes('Podría pasar desde ' + ((hh % 12) || 12) + ':' + String(t % 60).padStart(2, '0')); })(), ta.slice(0, 400));
ok('Agenda: tipo y minutos en cada cita', /Camioneta · 40 min/.test(ta) && /Microbús · 60 min/.test(ta));
await pg.cap('agenda');
// José: «Pasar antes» desde su cita (anotada a mano → WhatsApp)
await pg.tocar(`[data-a="verAgenda"][data-id="${jose.id}"]`, 900);
ok('Cita de José: tipo de vehículo y botón «Pasar antes»', /Pasar antes/.test(await pg.evaluate(() => [...document.querySelectorAll('.sheet-f button')].map(b => b.innerText).join(' '))));
await btn(pg, /Pasar antes/, 1500);
t = await pg.hojaTxt();
ok('Hoja manual: WhatsApp para la cita anotada a mano', /WhatsApp/.test(await pg.evaluate(() => [...document.querySelectorAll('.sheet-f button')].map(b => b.innerText).join(' '))) && /no vino de la tienda/.test(t), t.slice(0, 200));
await pg.cap('hoja-manual-whatsapp');
await btn(pg, /Ahora no/, 600);

// 6) Recibir vehículo: «¿Viene con cita?»
await pg.ir('ordenes'); await pg.waitForTimeout(500);
await pg.accion('nuevaOrden', 1500);
const opts = await pg.evaluate(() => [...document.querySelectorAll('#or-ci option')].map(o => o.textContent));
ok('Recibir vehículo: lista las citas de hoy sin vehículo (José)', opts.some(x => /José Paz/.test(x)) && !opts.some(x => /Carlos/.test(x)), opts.join(' | '));
await pg.evaluate(id => { const s = document.querySelector('#or-ci'); s.value = id; s.dispatchEvent(new Event('change')); }, jose.id);
ok('Al elegir la cita se llenan cliente, vehículo, placa y servicio', await pg.evaluate(() => /José Paz/.test(document.querySelector('#or-cli').value) && document.querySelector('#or-eq').value === 'Microbús' && document.querySelector('#or-pl').value === 'HBC 9012' && /Lavado completo/.test(document.querySelector('#or-fa').value)));
await pg.cap('recibir-con-cita');
await btn(pg, /Recibir vehículo/, 1500);
await pg.evaluate(() => { try { cerrarHojas(); } catch (e) {} });
const oj = (db.T.Ordenes || []).find(o => o.citaId === jose.id);
ok('La orden nueva quedó ligada a la cita de José', !!oj);
await cerrar(); process.exit(0);
