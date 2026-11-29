// Batería: carwash · adelantar citas cuando se libera un espacio (1.9.97)
// Ejecutar: cd supabase/pruebas && node bateria-carwash-adelanto.mjs
// El reloj queda fijo el martes 1 dic 2026 a las 10:40 a. m. (Honduras) para que las horas de las citas sean predecibles
const R = Date; let FIJO = R.UTC(2026, 11, 1, 16, 40, 0); // 10:40 hora de Honduras (UTC-6)
class D extends R { constructor(...a) { if (a.length) super(...a); else super(FIJO); } static now() { return FIJO; } }
globalThis.Date = D;
const { api, db } = await import('./prueba.mjs');
db.push = q => (q.lista ? [] : true);

let pasadas = 0, fallidas = 0;
const ok = (n, c, det) => { if (c) { pasadas++; console.log('✓', n); } else { fallidas++; console.log('✗', n, det === undefined ? '' : JSON.stringify(det).slice(0, 400)); } return !!c; };
const sec = t => console.log('\n── ' + t + ' ──');
const HOY = '2026-12-01';

let wa = 52000000;
async function carwash(nombre) {
  const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: nombre, nombre: 'Dueño ' + nombre, giro: 'carwash', whatsapp: String(wa++), pin: '1234' });
  if (!r.ok) throw new Error('registrar: ' + r.error);
  const tok = r.data.token, b = (await api('bootstrap', {}, tok)).data;
  await api('cargarEjemplos', {}, tok);
  await api('guardar', { entidad: 'Config', registro: { tienda: 'si', tiendaAbre: '07:00', tiendaCierra: '17:00', tiendaDias: '0,1,2,3,4,5,6' } }, tok);
  return { tok, neg: b.negocioId, A: (a, d) => api(a, d, tok) };
}
// Pedido de la tienda con cita y su confirmación (la cita entra a la Agenda)
async function apartar(N, { hora, tam, tel, placa, nombre }) {
  const t = (await api('tiendaInfo', { negocio: N.neg })).data;
  const lav = t.productos.find(p => p.nombre === 'Lavado y aspirado');
  const r = await api('pedir', { negocio: N.neg, nombre: nombre || 'Carlos Mejía', telefono: tel, entrega: 'recoger', cita: HOY, hora, vehiculo: 'Ford Explorer', placa: placa || '',
    pago: 'Efectivo', nota: '', items: [{ id: lav.id, cantidad: 1, opcion: 'Tamaño: ' + tam }] });
  if (!r.ok) throw new Error('pedir: ' + r.error);
  const c = await N.A('estadoPedido', { id: r.data.id, estado: 'confirmado' });
  if (!c.ok) throw new Error('confirmar: ' + c.error);
  return { pedido: r.data, cita: (await N.A('agenda', { tipo: 'cita' })).data.find(a => a.id === c.data.citaId) };
}
const cita = async (N, id) => (await N.A('agenda', { tipo: 'cita' })).data.find(a => a.id === id);

sec('Duración de la cita según el tipo de vehículo');
const N = await carwash('Lavado Express Centro');
const c1 = await apartar(N, { hora: '11:00', tam: 'Camioneta', tel: '99887711', placa: 'HTR-7710' });
ok('cita de la tienda trae duración 40 (Camioneta)', c1.cita && c1.cita.dura === '40' && c1.cita.tipoVeh === 'Camioneta', c1.cita);
ok('cita de la tienda trae la placa', c1.cita && c1.cita.placa === 'HTR-7710', c1.cita && c1.cita.placa);
const c2 = await apartar(N, { hora: '12:00', tam: 'Sedán', tel: '99887722', nombre: 'Daniela Reyes' });
ok('Sedán dura 30', c2.cita && c2.cita.dura === '30', c2.cita);
let g = await N.A('agendaGuardar', { registro: { tipo: 'cita', cliente: 'José Paz', telefono: '99887733', dia: HOY, hora: '13:00', detalle: 'Lavado completo', tipoVeh: 'Microbús' } });
ok('cita anotada a mano con tipo Microbús dura 60', g.ok && g.data.dura === '60', g.data || g.error);
const cMano = g.data;
g = await N.A('agendaGuardar', { registro: { tipo: 'cita', cliente: 'Otro', dia: HOY, hora: '15:00', detalle: 'Lavado', tipoVeh: 'Tractor' } });
ok('tipo desconocido dura 30', g.ok && g.data.dura === '30', g.data || g.error);
await N.A('agendaGuardar', { registro: { id: g.data.id, estado: 'cancelado' } });
await N.A('guardar', { entidad: 'Config', registro: { citaMin: 'Turismo=25;Camioneta=45' } });
g = await N.A('agendaGuardar', { registro: { tipo: 'cita', cliente: 'Prueba', dia: '2026-12-02', hora: '09:00', detalle: 'Lavado', tipoVeh: 'turismo' } });
ok('los minutos los define el negocio (turismo 25, sin importar mayúsculas)', g.ok && g.data.dura === '25', g.data || g.error);
await N.A('guardar', { entidad: 'Config', registro: { citaMin: 'Sedán=30;Camioneta=40;Microbús=60;Moto=20' } });

sec('Patio: la orden se liga sola a su cita');
let o = await N.A('ordenGuardar', { registro: { cliente: 'Ana López', telefono: '99880000', equipo: 'Toyota Yaris', placa: 'PDA 1180', falla: 'Lavado express' } });
ok('orden sin cita queda sin citaId', o.ok && !o.data.citaId, o.data || o.error);
const ordAna = o.data;
o = await N.A('ordenGuardar', { registro: { cliente: 'Carlos', equipo: 'Ford Explorer', placa: 'htr 7710', falla: 'Lavado y aspirado' } });
ok('placa escrita distinto (htr 7710 / HTR-7710) liga la orden con la cita', o.ok && o.data.citaId === c1.cita.id, o.data || o.error);
const ordCarlos = o.data;

sec('Al marcar «Listo» se ofrece la siguiente cita');
await N.A('ordenGuardar', { registro: { id: ordAna.id, estado: 'proceso' } });
let l = await N.A('ordenGuardar', { registro: { id: ordAna.id, estado: 'listo' } });
ok('«Listo» devuelve la siguiente cita (Carlos 11:00)', l.ok && l.data.siguiente && l.data.siguiente.id === c1.cita.id, l.data && l.data.siguiente);
ok('Carlos ya está en el Patio → trae su orden', l.data.siguiente && l.data.siguiente.ordenId === ordCarlos.id, l.data.siguiente);
ok('hora nueva = 10:40 + 10 min = 10:50', l.data.siguiente && l.data.siguiente.horaNueva === '10:50', l.data.siguiente);
ok('trae duración y tipo', l.data.siguiente && l.data.siguiente.dura === '40' && l.data.siguiente.tipoVeh === 'Camioneta', l.data.siguiente);
const l2 = await N.A('ordenGuardar', { registro: { id: ordAna.id, nota: 'cambio de nota' } });
ok('guardar sin cambiar a «Listo» no ofrece nada', l2.ok && !l2.data.siguiente, l2.data && l2.data.siguiente);

let a = await N.A('citaAdelantar', { id: c1.cita.id, modo: 'adentro' });
ok('«Pasarlo a lavado ahora» funciona', a.ok, a.error);
let cc = await cita(N, c1.cita.id);
ok('cita queda adentro, hora 10:40 y conserva la original 11:00', cc.adelanto === 'adentro' && cc.hora === '10:40' && cc.horaOrig === '11:00', cc);
const oc = (await N.A('ordenes', {})).data.find(x => x.id === ordCarlos.id);
ok('su orden pasó a «Lavando»', oc.estado === 'proceso', oc.estado);
a = await N.A('citaAdelantar', { id: c1.cita.id, modo: 'adentro' });
ok('no se adelanta dos veces', !a.ok, a);

sec('Invitación por el chat de la tienda');
l = await N.A('ordenGuardar', { registro: { id: ordCarlos.id, estado: 'listo' } });
ok('al terminar Carlos se ofrece Daniela (12:00)', l.ok && l.data.siguiente && l.data.siguiente.id === c2.cita.id, l.data && l.data.siguiente);
ok('Daniela no está en el Patio y su cita tiene chat', l.data.siguiente && !l.data.siguiente.ordenId && l.data.siguiente.chat === true, l.data.siguiente);
a = await N.A('citaAdelantar', { id: c2.cita.id, modo: 'invitar', canal: 'chat', hora: '10:50' });
ok('invitar por chat', a.ok && a.data.enviado === true, a.data || a.error);
cc = await cita(N, c2.cita.id);
ok('cita invitada con hora nueva 10:50 (su hora sigue 12:00)', cc.adelanto === 'invitado' && cc.horaNueva === '10:50' && cc.hora === '12:00', cc);
const ch = (db.T.Chats || []).find(x => x.telefono && x.telefono.endsWith('99887722'));
const msj = ch && (db.T.Mensajes || []).filter(m => m.chatId === ch.id).map(m => m.texto).join(' | ');
ok('le llegó el mensaje al chat con la hora nueva', msj && msj.includes('10:50') && msj.includes('12:00'), msj);
let mp = await api('misPedidos', { negocio: N.neg, telefono: '99887722', ids: [c2.pedido.id] });
ok('Mis pedidos trae la invitación', mp.ok && mp.data[0].cita && mp.data[0].cita.adelanto === 'invitado' && mp.data[0].cita.horaNueva === '10:50', mp.data && mp.data[0]);
let rs = await api('citaResponder', { negocio: N.neg, id: c2.pedido.id, telefono: '99000000', acepta: true });
ok('otro teléfono no puede responder', !rs.ok, rs);
rs = await api('citaResponder', { negocio: N.neg, id: c2.pedido.id, telefono: '99887722', acepta: true });
ok('el cliente acepta desde la tienda', rs.ok, rs.error);
cc = await cita(N, c2.cita.id);
ok('cita queda a las 10:50, original 12:00, acepto', cc.hora === '10:50' && cc.horaOrig === '12:00' && cc.adelanto === 'acepto', cc);
mp = await api('misPedidos', { negocio: N.neg, telefono: '99887722', ids: [c2.pedido.id] });
ok('Mis pedidos muestra la hora nueva', mp.data[0].cita.hora === '10:50' && mp.data[0].cita.adelanto === 'acepto', mp.data[0].cita);
rs = await api('citaResponder', { negocio: N.neg, id: c2.pedido.id, telefono: '99887722', acepta: false });
ok('responder dos veces da error', !rs.ok, rs);
const ti = (await api('tiendaInfo', { negocio: N.neg })).data;
ok('el cupo de la tienda cuenta la cita en su hora nueva', ti.negocio.cita.ocupadas[HOY + ' 10:50'] === 1 && !ti.negocio.cita.ocupadas[HOY + ' 12:00'], ti.negocio.cita.ocupadas);

sec('Rechazo, WhatsApp y citas que ya no se ofrecen');
// La siguiente es José Paz (13:00, anotada a mano: sin chat)
o = await N.A('ordenGuardar', { registro: { cliente: 'Luis', equipo: 'Kia Rio', falla: 'Lavado' } });
await N.A('ordenGuardar', { registro: { id: o.data.id, estado: 'proceso' } });
l = await N.A('ordenGuardar', { registro: { id: o.data.id, estado: 'listo' } });
ok('se ofrece José Paz (13:00, sin chat)', l.data.siguiente && l.data.siguiente.id === cMano.id && l.data.siguiente.chat === false, l.data.siguiente);
a = await N.A('citaAdelantar', { id: cMano.id, modo: 'invitar', canal: 'wa', hora: '10:50' });
ok('invitar por WhatsApp marca la invitación sin mensaje de chat', a.ok && a.data.enviado === false, a.data || a.error);
a = await N.A('citaRespuesta', { id: cMano.id, acepta: false });
ok('el negocio anota que mantiene su hora', a.ok, a.error);
cc = await cita(N, cMano.id);
ok('rechazo: conserva 13:00 y queda «rechazo»', cc.hora === '13:00' && cc.adelanto === 'rechazo' && !cc.horaNueva, cc);
l = await N.A('ordenGuardar', { registro: { id: o.data.id, estado: 'proceso' } });
l = await N.A('ordenGuardar', { registro: { id: o.data.id, estado: 'listo' } });
ok('quien ya rechazó no se vuelve a ofrecer', !l.data.siguiente || l.data.siguiente.id !== cMano.id, l.data.siguiente);
a = await N.A('citaAdelantar', { id: cMano.id, modo: 'invitar', canal: 'wa', hora: '11:00' });
ok('tampoco se le puede invitar a mano otra vez', !a.ok, a);

// Una cita de hoy cuya hora ya pasó no se ofrece; tampoco con la función apagada
const N2 = await carwash('Carwash Dos');
await N2.A('agendaGuardar', { registro: { tipo: 'cita', cliente: 'Tarde', dia: HOY, hora: '10:00', detalle: 'Lavado', tipoVeh: 'Sedán' } });
o = await N2.A('ordenGuardar', { registro: { cliente: 'X', equipo: 'Auto', falla: 'Lavado', estado: 'proceso' } });
l = await N2.A('ordenGuardar', { registro: { id: o.data.id, estado: 'listo' } });
ok('una cita cuya hora ya pasó no se ofrece', l.ok && !l.data.siguiente, l.data && l.data.siguiente);
const cx = await N2.A('agendaGuardar', { registro: { tipo: 'cita', cliente: 'Luego', dia: HOY, hora: '14:00', detalle: 'Lavado', tipoVeh: 'Sedán' } });
await N2.A('guardar', { entidad: 'Config', registro: { citaAdelanta: 'no' } });
await N2.A('ordenGuardar', { registro: { id: o.data.id, estado: 'proceso' } });
l = await N2.A('ordenGuardar', { registro: { id: o.data.id, estado: 'listo' } });
ok('con «Invitar a pasar antes» apagado no se ofrece nada', l.ok && !l.data.siguiente, l.data && l.data.siguiente);
await N2.A('guardar', { entidad: 'Config', registro: { citaAdelanta: 'si', citaLlegar: '25' } });
await N2.A('ordenGuardar', { registro: { id: o.data.id, estado: 'proceso' } });
l = await N2.A('ordenGuardar', { registro: { id: o.data.id, estado: 'listo' } });
ok('tiempo para que llegue 25 min → 11:05', l.data.siguiente && l.data.siguiente.id === cx.data.id && l.data.siguiente.horaNueva === '11:05', l.data.siguiente);
// Invitación cancelada por el negocio: el cliente ya no puede aceptar
const N3 = await carwash('Carwash Tres');
const c3 = await apartar(N3, { hora: '15:00', tam: 'Sedán', tel: '99112233' });
a = await N3.A('citaAdelantar', { id: c3.cita.id, modo: 'invitar', canal: 'chat', hora: '11:00' });
await N3.A('agendaGuardar', { registro: { id: c3.cita.id, estado: 'cancelado' } });
rs = await api('citaResponder', { negocio: N3.neg, id: c3.pedido.id, telefono: '99112233', acepta: true });
ok('cita cancelada: el cliente ya no puede aceptar', !rs.ok, rs);
// Hora nueva que no queda antes de la original: no se ofrece
const c4 = await apartar(N3, { hora: '10:45', tam: 'Sedán', tel: '99112244' });
o = await N3.A('ordenGuardar', { registro: { cliente: 'Y', equipo: 'Auto', falla: 'Lavado', estado: 'proceso' } });
l = await N3.A('ordenGuardar', { registro: { id: o.data.id, estado: 'listo' } });
ok('si la hora nueva no queda antes de la original (10:50 ≥ 10:45) no se ofrece', !l.data.siguiente || l.data.siguiente.id !== c4.cita.id, l.data.siguiente);

sec('Patio y Agenda a mano');
let ol = (await N.A('ordenes', {})).data.find(x => x.id === ordCarlos.id);
ok('la orden del Patio trae su cita (hora y tipo)', ol && ol.cita && ol.cita.tipoVeh === 'Camioneta' && ol.cita.horaOrig === '11:00', ol && ol.cita);
const N4 = await carwash('Carwash Cuatro');
const c5 = await N4.A('agendaGuardar', { registro: { tipo: 'cita', cliente: 'Mano', telefono: '99445566', dia: HOY, hora: '16:00', detalle: 'Lavado', tipoVeh: 'Camioneta' } });
let of = await N4.A('citaOferta', { id: c5.data.id });
ok('citaOferta de una cita de la Agenda', of.ok && of.data.horaNueva === '10:50' && of.data.chat === false && of.data.dura === '40', of.data || of.error);
const c6 = await N4.A('agendaGuardar', { registro: { tipo: 'cita', cliente: 'Pasada', dia: HOY, hora: '09:00', detalle: 'Lavado' } });
of = await N4.A('citaOferta', { id: c6.data.id });
ok('citaOferta rechaza una cita cuya hora ya pasó', !of.ok, of);

sec('Cobro: no se cobra dos veces');
// Carlos (adelantado, adentro) se cobra desde su orden → su cita queda atendida y su pedido entregado
const pr = (await N.A('bootstrap', {})).data;
const venta = await N.A('venta', { items: [{ productoId: '', descripcion: 'Lavado', cantidad: 1, precio: 320 }], pagos: [{ metodo: 'Efectivo', monto: 320 }], metodo: 'Efectivo', recibido: 320, ordenId: ordCarlos.id });
ok('se cobra la orden de Carlos', venta.ok, venta.error);
cc = await cita(N, c1.cita.id);
ok('su cita quedó atendida', cc.estado === 'atendido' && !!cc.ventaId && cc.ventaId === (venta.data.id || (venta.data.venta || {}).id), cc);
const pc = (await N.A('pedidos', {})).data;
const pedC = (Array.isArray(pc) ? pc : pc.lista || []).find(x => x.id === c1.pedido.id);
ok('su pedido quedó entregado', pedC && pedC.estado === 'entregado', pedC && pedC.estado);

sec('Otro giro sin carwash no cambia');
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Taller', nombre: 'Beto', giro: 'repuestos', whatsapp: String(wa++), pin: '1234' });
const TK = r.data.token;
o = await api('ordenGuardar', { registro: { cliente: 'Z', equipo: 'Moto', falla: 'Frenos', estado: 'proceso' } }, TK);
l = await api('ordenGuardar', { registro: { id: o.data.id, estado: 'listo' } }, TK);
ok('taller: «Listo» sin siguiente y sin error', l.ok && !l.data.siguiente, l.error || l.data.siguiente);

console.log(`\n==== RESULTADO: ${pasadas} pasadas · ${fallidas} fallidas ====`);
process.exit(fallidas ? 1 : 0);
