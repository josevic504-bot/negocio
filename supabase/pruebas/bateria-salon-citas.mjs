// Batería: salón · citas desde la tienda en línea, con quién se atiende (1.9.139)
// Ejecutar: cd supabase/pruebas && node bateria-salon-citas.mjs
const R = Date; let FIJO = R.UTC(2026, 11, 1, 16, 40, 0); // martes 1 dic 2026, 10:40 a. m. Honduras
class D extends R { constructor(...a) { if (a.length) super(...a); else super(FIJO); } static now() { return FIJO; } }
globalThis.Date = D;
const { api, db } = await import('./prueba.mjs');
db.push = q => (q.lista ? [] : true);
let pasadas = 0, fallidas = 0;
const ok = (n, c, det) => { if (c) { pasadas++; console.log('✓', n); } else { fallidas++; console.log('✗', n, det === undefined ? '' : JSON.stringify(det).slice(0, 400)); } return !!c; };
const sec = t => console.log('\n── ' + t + ' ──');
const DIA = '2026-12-02';
let wa = 53000000;
async function negocio(nombre, giro, cfg) {
  const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: nombre, nombre: 'Dueña ' + nombre, giro, whatsapp: String(wa++), pin: '1234' });
  if (!r.ok) throw new Error('registrar: ' + r.error);
  const tok = r.data.token, b = (await api('bootstrap', {}, tok)).data;
  await api('cargarEjemplos', {}, tok);
  await api('guardar', { entidad: 'Config', registro: Object.assign({ tienda: 'si', tiendaAbre: '08:00', tiendaCierra: '18:00', tiendaDias: '0,1,2,3,4,5,6' }, cfg || {}) }, tok);
  return { tok, neg: b.negocioId, A: (a, d) => api(a, d, tok) };
}
const info = async N => (await api('tiendaInfo', { negocio: N.neg })).data;
const pedir = async (N, items, extra) => { const telefono = String(wa++), r = await api('pedir', Object.assign({ negocio: N.neg, nombre: 'María López', telefono, entrega: 'recoger', pago: 'Efectivo', nota: '', items }, extra || {})); if (r.ok) r.data.telefono = telefono; return r; };

sec('El salón ofrece citas en la tienda');
const S = await negocio('Salón Bella', 'belleza', { salonPersonal: 'Karla, Sofía' });
let t = await info(S);
const corte = t.productos.find(p => p.nombre === 'Corte de cabello'), labial = t.productos.find(p => p.nombre === 'Labial mate');
ok('los ejemplos del salón traen servicios (Corte de cabello)', corte && corte.serv === 1, t.productos.map(p => p.nombre));
ok('tiendaInfo manda la cita del salón con su personal y cupo 2', t.negocio.cita && t.negocio.cita.salon === 1 && t.negocio.cita.cupo === 2 && t.negocio.cita.personal.join() === 'Karla,Sofía', t.negocio.cita);

sec('Reglas al apartar');
let r = await pedir(S, [{ id: corte.id, cantidad: 1 }], { atiende: '' });
ok('con un servicio pide el día', !r.ok && /día de tu cita/.test(r.error), r);
const rv = await pedir(S, [{ id: corte.id, cantidad: 1 }]);
ok('tienda abierta con la versión anterior (sin atiende): pedido normal, sin cita', rv.ok && !rv.data.cita, rv);
await S.A('estadoPedido', { id: rv.data.id, estado: 'cancelado' });
r = await pedir(S, [{ id: corte.id, cantidad: 1 }], { cita: DIA, atiende: '' });
ok('pide la hora', !r.ok && /hora de tu cita/.test(r.error), r);
r = await pedir(S, [{ id: corte.id, cantidad: 1 }], { cita: DIA, hora: '15:00', atiende: 'Pedro' });
ok('rechaza a alguien que no está en la lista', !r.ok && /de la lista/.test(r.error), r);
r = await pedir(S, [{ id: labial.id, cantidad: 1 }], { entrega: 'domicilio', direccion: 'Col. Trejo, casa 5' });
ok('solo productos: pedido normal a domicilio, sin cita', r.ok && !r.data.cita && r.data.entrega === 'domicilio', r);
const r1 = await pedir(S, [{ id: corte.id, cantidad: 1 }, { id: labial.id, cantidad: 1 }], { cita: DIA, hora: '15:00', atiende: 'karla', entrega: 'domicilio', direccion: 'X calle 1' });
ok('servicio + producto: cita con Karla, para recoger (sin domicilio ni envío)', r1.ok && r1.data.cita === DIA && r1.data.hora === '15:00' && r1.data.atiende === 'Karla' && r1.data.entrega === 'recoger' && !Number(r1.data.envio), r1);
r = await pedir(S, [{ id: corte.id, cantidad: 1 }], { cita: DIA, hora: '15:00', atiende: 'Karla' });
ok('Karla ya no está libre a las 3:00', !r.ok && /Karla ya tiene una cita en ese horario/.test(r.error), r);
const r2 = await pedir(S, [{ id: corte.id, cantidad: 1 }], { cita: DIA, hora: '15:00', atiende: 'Sofía' });
ok('Sofía sí, a la misma hora', r2.ok && r2.data.atiende === 'Sofía', r2);
r = await pedir(S, [{ id: corte.id, cantidad: 1 }], { cita: DIA, hora: '15:00', atiende: '' });
ok('con las 2 ocupadas, «con quien esté libre» ve la hora llena', !r.ok && /se llenó/.test(r.error), r);
t = await info(S);
ok('tiendaInfo cuenta 2 a las 3:00 y a Karla y Sofía', t.negocio.cita.ocupadas[DIA + ' 15:00'] === 2 && t.negocio.cita.porPersona[DIA + ' 15:00|karla'] === 1 && t.negocio.cita.porPersona[DIA + ' 15:00|sofía'] === 1, t.negocio.cita);

sec('Confirmar: la cita entra a la Agenda con quién atiende');
const c = await S.A('estadoPedido', { id: r1.data.id, estado: 'confirmado' });
ok('confirmado con citaId', c.ok && c.data.citaId, c);
const ag = (await S.A('agenda', { tipo: 'cita' })).data.find(a => a.id === c.data.citaId);
ok('cita en Agenda: 2 dic 15:00 con Karla, sin datos de vehículo', ag && ag.dia === DIA && ag.hora === '15:00' && ag.atiende === 'Karla' && !ag.tipoVeh && !ag.placa, ag);
t = await info(S);
ok('ya confirmada sigue ocupando el lugar una sola vez', t.negocio.cita.ocupadas[DIA + ' 15:00'] === 2 && t.negocio.cita.porPersona[DIA + ' 15:00|karla'] === 1, t.negocio.cita);
const ag2 = await S.A('agendaGuardar', { registro: { tipo: 'cita', dia: DIA, hora: '16:00', detalle: 'Manicure', cliente: 'Ana', atiende: 'Sofía' } });
t = await info(S);
ok('la cita que anota la dueña también ocupa a Sofía', ag2.ok && t.negocio.cita.porPersona[DIA + ' 16:00|sofía'] === 1, t.negocio.cita);
const mis = await api('misPedidos', { negocio: S.neg, telefono: r1.data.telefono, ids: [r1.data.id] }), mis2 = await api('misPedidos', { negocio: S.neg, telefono: r2.data.telefono, ids: [r2.data.id] });
const m1 = mis.ok && mis.data.find(p => p.id === r1.data.id), m2 = mis2.ok && mis2.data.find(p => p.id === r2.data.id);
ok('Tus pedidos: la confirmada sale «pendiente» con Karla', m1 && m1.cita && m1.cita.estado === 'pendiente' && m1.cita.atiende === 'Karla', mis);
ok('Tus pedidos: la otra sale «porConfirmar» con Sofía', !!m2 && (m2.cita && m2.cita.estado === 'porConfirmar' && m2.cita.atiende === 'Sofía'), m2);
const can = await S.A('estadoPedido', { id: r2.data.id, estado: 'cancelado' });
t = await info(S);
ok('cancelar libera a Sofía', can.ok && !t.negocio.cita.porPersona[DIA + ' 15:00|sofía'], t.negocio.cita);

sec('Salón sin personal: cupo configurable');
const S2 = await negocio('Salón Solo', 'belleza', {});
t = await info(S2);
const c2 = t.productos.find(p => p.nombre === 'Manicure');
ok('sin lista: cupo 1 y sin personal', t.negocio.cita.cupo === 1 && t.negocio.cita.personal.length === 0, t.negocio.cita);
ok('primera cita a las 9:00', (await pedir(S2, [{ id: c2.id, cantidad: 1 }], { cita: DIA, hora: '09:00', atiende: '' })).ok);
r = await pedir(S2, [{ id: c2.id, cantidad: 1 }], { cita: DIA, hora: '09:00', atiende: '' });
ok('segunda a las 9:00: llena', !r.ok && /se llenó/.test(r.error), r);
r = await pedir(S2, [{ id: c2.id, cantidad: 1 }], { cita: DIA, hora: '09:00', atiende: 'Karla' });
ok('sin lista no acepta nombres', !r.ok, r);
await S2.A('guardar', { entidad: 'Config', registro: { salonCupo: '2' } });
ok('con salonCupo 2 cabe otra a las 9:00', (await pedir(S2, [{ id: c2.id, cantidad: 1 }], { cita: DIA, hora: '09:00', atiende: '' })).ok);

sec('Duración de los servicios (1.9.140)');
const S3 = await negocio('Salón Tiempo', 'belleza', { salonPersonal: 'Karla, Sofía', tiendaCierra: '18:00' });
t = await info(S3);
const tinte = t.productos.find(p => p.nombre === 'Tinte de cabello'), corte3 = t.productos.find(p => p.nombre === 'Corte de cabello');
ok('el tinte de ejemplo dura 90 min y el corte 30', tinte && tinte.dura === 90 && corte3.dura === 30, [tinte, corte3]);
const k1 = await pedir(S3, [{ id: tinte.id, cantidad: 1 }], { cita: DIA, hora: '15:00', atiende: 'Karla' });
ok('tinte con Karla a las 3:00 guarda dura 90', k1.ok && k1.data.dura === '90', k1);
for (const [h, esperado] of [['14:00', true], ['14:30', true], ['14:45', false], ['15:30', false], ['16:00', false], ['16:30', true]]) {
  const x = await pedir(S3, [{ id: corte3.id, cantidad: 1 }], { cita: DIA, hora: h, atiende: 'Karla' });
  ok(`corte con Karla a las ${h}: ${esperado ? 'cabe' : 'se cruza'}`, esperado ? x.ok : (!x.ok && /en ese horario/.test(x.error)), x);
  if (x.ok) await S3.A('estadoPedido', { id: x.data.id, estado: 'cancelado' });
}
const so = await pedir(S3, [{ id: corte3.id, cantidad: 1 }], { cita: DIA, hora: '15:30', atiende: 'Sofía' });
ok('Sofía sí puede a las 3:30', so.ok, so);
const li = await pedir(S3, [{ id: corte3.id, cantidad: 1 }], { cita: DIA, hora: '15:45', atiende: '' });
ok('con Karla y Sofía ocupadas, «con quien esté libre» a las 3:45 está lleno', !li.ok && /se llenó/.test(li.error), li);
const tarde = await pedir(S3, [{ id: tinte.id, cantidad: 1 }], { cita: DIA, hora: '17:00', atiende: 'Sofía' });
ok('tinte a las 5:00 terminaría después de cerrar (6:00)', !tarde.ok && /después de que cerramos/.test(tarde.error), tarde);
const dos = await pedir(S3, [{ id: corte3.id, cantidad: 1 }, { id: tinte.id, cantidad: 1 }], { cita: DIA, hora: '08:00', atiende: 'Sofía' });
ok('corte + tinte = 120 min', dos.ok && dos.data.dura === '120', dos);
const cf = await S3.A('estadoPedido', { id: dos.data.id, estado: 'confirmado' });
const agd = (await S3.A('agenda', { tipo: 'cita' })).data.find(a => a.id === cf.data.citaId);
ok('al confirmar, la cita de la Agenda dura 120', agd && agd.dura === '120', agd);
const due = await S3.A('agendaGuardar', { registro: { tipo: 'cita', dia: DIA, hora: '11:00', detalle: 'Peinado', cliente: 'Ana', atiende: 'Karla', dura: '60' } });
ok('la dueña guarda una cita de 60 min', due.ok && due.data.dura === '60', due);
const cr = await pedir(S3, [{ id: corte3.id, cantidad: 1 }], { cita: DIA, hora: '11:30', atiende: 'Karla' });
ok('la cita de la dueña bloquea a Karla a las 11:30', !cr.ok && /en ese horario/.test(cr.error), cr);
const t3 = await info(S3);
ok('tiendaInfo manda los ratos ocupados', t3.negocio.cita.citas.some(c => c[0] === DIA && c[1] === 660 && c[2] === 720 && c[3] === 'karla'), t3.negocio.cita.citas);
const pr = await S3.A('guardar', { entidad: 'Productos', registro: { id: corte3.id, dura: '45' } }), pr2 = await S3.A('guardar', { entidad: 'Productos', registro: { id: corte3.id, dura: '999' } });
ok('guardar duración del servicio (45) y rechazar una fuera de rango', pr.ok && pr.data.dura === '45' && pr2.ok && pr2.data.dura === '', [pr.data && pr.data.dura, pr2.data && pr2.data.dura]);

sec('Otros giros no cambian');
const V = await negocio('Variedades X', 'variedades', {});
t = await info(V);
ok('variedades: sin citas', !t.negocio.cita, t.negocio.cita);
const pv = t.productos[0];
r = await pedir(V, [{ id: pv.id, cantidad: 1 }], { cita: DIA, hora: '09:00', atiende: 'Karla' });
ok('variedades: el pedido no guarda cita ni atiende', r.ok && !r.data.cita && !r.data.atiende, r);

console.log(`\n${pasadas} pasadas · ${fallidas} fallidas`);
process.exit(fallidas ? 1 : 0);
