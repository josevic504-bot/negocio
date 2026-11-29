// Batería: carwash · lavadores (asistencia, pago semanal, bonos, adelantos, cupo de citas) 1.9.102
const R = Date; let FIJO = R.UTC(2026, 11, 1, 16, 40, 0); // martes 1 dic 2026, 10:40 a. m. Honduras
class D extends R { constructor(...a) { if (a.length) super(...a); else super(FIJO); } static now() { return FIJO; } }
globalThis.Date = D;
const { api, db } = await import('./prueba.mjs');
db.push = q => (q.lista ? [] : true);
let pasadas = 0, fallidas = 0;
const ok = (n, c, det) => { if (c) { pasadas++; console.log('✓', n); } else { fallidas++; console.log('✗', n, det === undefined ? '' : JSON.stringify(det).slice(0, 500)); } return !!c; };
const sec = t => console.log('\n── ' + t + ' ──');
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Lavado Express', nombre: 'Marvin', giro: 'carwash', whatsapp: '53100001', pin: '1234' });
const tok = r.data.token, A = (a, d) => api(a, d, tok);
await A('cargarEjemplos', {});
const b = (await A('bootstrap', {})).data, neg = b.negocioId;
const P = n => b.productos.find(p => p.nombre === n);
const lav = P('Lavado y aspirado'), pul = P('Pulido y encerado');
await A('guardar', { entidad: 'Config', registro: { lavPago: 'Sedán=40;Camioneta=50', lavPagoBase: '35', lavExtra: 'Pulido y encerado=60', lavBonos: 'carros=3:200;asistencia=150;puntual=100', lavTarde: '10', tienda: 'si', tiendaAbre: '07:00', tiendaCierra: '17:00' } });

sec('Sin lavadores: el cupo es el de siempre');
let t = (await api('tiendaInfo', { negocio: neg })).data;
ok('sin lavadores, la tienda no manda cupoSem', t.negocio.cita && t.negocio.cita.cupoSem === undefined, t.negocio.cita);

sec('Lavadores y horario');
let x = await A('lavadorGuardar', { registro: { nombre: 'Kevin', telefono: '9999-0001', dias: '1,2,3,4,5,6', entra: '07:00' } });
ok('se crea un lavador', x.ok && x.data.id.startsWith('LV'), x.error);
const K = x.data; db.T.Lavadores.find(l => l.id === K.id).creado = '2026-11-20T08:00'; // ya trabajaba antes
x = await A('lavadorGuardar', { registro: { nombre: 'Josué', dias: '2,3,4,5,6', entra: '08:00' } }); const J = x.data; db.T.Lavadores.find(l => l.id === J.id).creado = '2026-11-20T08:00';  // libre lunes
x = await A('lavadorGuardar', { registro: { nombre: 'Pedro', dias: '1,3,5', entra: '07:00' } }); const Pd = x.data;   // no trabaja martes
ok('no deja repetir el nombre', !(await A('lavadorGuardar', { registro: { nombre: 'kevin' } })).ok);
ok('hora de entrada no válida da error', !(await A('lavadorGuardar', { registro: { nombre: 'Luis', entra: '25:00' } })).ok);
ok('días se limpian y ordenan', (await A('lavadorGuardar', { registro: { id: Pd.id, dias: '5,1,3,9,3' } })).data.dias === '1,3,5');

sec('Cupo de citas = lavadores');
t = (await api('tiendaInfo', { negocio: neg })).data;
ok('por día de la semana: dom 0, lun 2, mar 2, mié 3', t.negocio.cita.cupoSem[0] === 0 && t.negocio.cita.cupoSem[1] === 2 && t.negocio.cita.cupoSem[2] === 2 && t.negocio.cita.cupoSem[3] === 3, t.negocio.cita.cupoSem);
ok('hoy 10:40 nadie marcó llegada y ya pasó la tolerancia: cupo 0', t.negocio.cita.cupoHoy === 0, t.negocio.cita.cupoHoy);
x = await A('lavAsistencia', { lavadorId: K.id, hora: '06:55' });
ok('se marca la llegada de Kevin (a tiempo)', x.ok && !x.data.tarde && x.data.cupoHoy === 1, x);
x = await A('lavAsistencia', { lavadorId: J.id, hora: '08:25' });
ok('Josué llegó 8:25: tarde', x.ok && x.data.tarde && x.data.cupoHoy === 2, x);
ok('marcar dos veces no duplica', (await A('lavAsistencia', { lavadorId: K.id })).ok && (db.T.Asistencia || []).filter(a => a.lavadorId === K.id).length === 1);
const pedir = (dia, hora, tel) => api('pedir', { negocio: neg, nombre: 'Cli', telefono: tel, entrega: 'recoger', cita: dia, hora, vehiculo: 'Yaris', placa: '', pago: 'Efectivo', nota: '', items: [{ id: lav.id, cantidad: 1, opcion: 'Tamaño: Sedán' }] });
let p1 = await pedir('2026-12-01', '14:00', '99000001'), p2 = await pedir('2026-12-01', '14:00', '99000002'), p3 = await pedir('2026-12-01', '14:00', '99000003');
ok('hoy caben 2 carros a la misma hora (2 lavadores presentes)', p1.ok && p2.ok && !p3.ok && /llenó/.test(p3.error), [p1.error, p2.error, p3.error]);
const dom = await pedir('2026-12-06', '09:00', '99000004');
ok('domingo nadie trabaja: no deja apartar', !dom.ok && /no atendemos/.test(dom.error), dom.error);
x = await A('lavAsistencia', { lavadorId: J.id, quitar: true });
ok('quitar la llegada baja el cupo', x.ok && x.data.cupoHoy === 1, x);
await A('lavAsistencia', { lavadorId: J.id, hora: '08:25' });

sec('Carros, extras y pago de la semana');
const orden = async (lavador, tipoVeh, items) => { const o = (await A('ordenGuardar', { registro: { cliente: 'C', equipo: 'Carro', falla: 'x', lavador, tipoVeh, items } })).data; await A('ordenGuardar', { registro: { id: o.id, estado: 'listo' } }); return o; };
await orden('Kevin', 'Sedán', [{ productoId: lav.id }]);
await orden('Kevin', 'Camioneta', [{ productoId: lav.id }, { productoId: pul.id, lavador: 'Josué' }]); // pulido lo hizo Josué
await orden('Kevin', 'Rastra', [{ productoId: lav.id }]);  // tipo sin tarifa: base 35
const enPatio = (await A('ordenGuardar', { registro: { cliente: 'C', equipo: 'X', falla: 'x', lavador: 'Kevin', tipoVeh: 'Sedán', items: [{ productoId: lav.id }] } })).data; // sigue en el Patio
let s = (await A('lavSemana', { lavadorId: K.id })).data;
ok('semana de lunes 30 nov a domingo 6 dic', s.semana === '2026-11-30' && s.fin === '2026-12-06', s);
ok('Kevin: 3 carros terminados (el del Patio no cuenta) = 40+50+35 = 125', s.carros === 3 && s.montoCarros === 125, s);
ok('el pulido no es de Kevin', s.extras === 0);
let sj = (await A('lavSemana', { lavadorId: J.id })).data;
ok('Josué: 0 carros y 1 extra de pulido = 60', sj.carros === 0 && sj.extras === 1 && sj.montoExtras === 60, sj);
ok('asistencia: Kevin trabaja lun y mar y solo vino el martes (1 de 2)', s.laborables === 2 && s.presentes === 1, s);
ok('bono de carros (3 o más) se gana', s.bonos.find(b => b.k === 'carros').si === true, s.bonos);
ok('Kevin faltó el lunes: sin bono de asistencia ni puntualidad', !s.bonos.find(b => b.k === 'asistencia').si && !s.bonos.find(b => b.k === 'puntual').si, s.bonos);
ok('Josué (libre lunes) asistió 1 de 1 pero llegó tarde: asistencia sí, puntual no', sj.laborables === 1 && sj.bonos.find(b => b.k === 'asistencia').si && !sj.bonos.find(b => b.k === 'puntual').si, sj.bonos);

sec('Lavado cobrado directo en Vender');
const vv = await A('venta', { items: [{ productoId: lav.id, cantidad: 1, precio: 250 }], metodo: 'Efectivo', recibido: 250, clave: 'lv1', cw: { lavador: 'Josué', tipoVeh: 'Sedán', placa: '' } });
sj = (await A('lavSemana', { lavadorId: J.id })).data;
ok('el lavado cobrado en Vender cuenta para Josué (1 carro sedán = 40)', vv.ok && sj.carros === 1 && sj.montoCarros === 40, vv.error || sj);

sec('Adelantos y descuentos');
const gastos0 = (db.T.Gastos || []).length;
x = await A('lavMov', { lavadorId: K.id, tipo: 'adelanto', monto: 100, detalle: 'Para el bus' });
ok('adelanto queda anotado y sale como gasto Planilla', x.ok && x.data.gastoId && (db.T.Gastos || []).length === gastos0 + 1 && db.T.Gastos.slice(-1)[0].categoria === 'Planilla', x.error);
const adel = x.data;
x = await A('lavMov', { lavadorId: K.id, tipo: 'descuento', monto: 25, detalle: 'Toalla perdida' });
ok('descuento no toca la caja', x.ok && !x.data.gastoId && (db.T.Gastos || []).length === gastos0 + 1);
ok('monto 0 da error', !(await A('lavMov', { lavadorId: K.id, tipo: 'adelanto', monto: 0 })).ok);
s = (await A('lavSemana', { lavadorId: K.id })).data;
ok('total = 125 carros + 200 bono − 100 adelanto − 25 descuento = 200', s.total === 200, s);

sec('Pagar la semana');
const rc = await A('guardarUsuario', { registro: { nombre: 'Caja', usuario: '53100002', rol: 'cajero', activo: true }, clave: '5678' });
const tokC = (await api('login', { whatsapp: '53100002', pin: '5678' })).data.token, C = (a, d) => api(a, d, tokC);
ok('el cajero ve los lavadores', (await C('lavadores', {})).ok);
ok('si el total cambió mientras lo veía, avisa', !(await C('lavPagar', { lavadorId: K.id, total: 999 })).ok);
ok('no deja pagar más de lo que le toca', !(await C('lavPagar', { lavadorId: K.id, total: 200, monto: 250 })).ok);
x = await C('lavPagar', { lavadorId: K.id, total: 200, monto: 150 });
ok('se paga una parte: gasto Planilla por 150', x.ok && x.data.pagado && x.data.pagado.monto === 150 && db.T.Gastos.slice(-1)[0].monto === 150, x.error || x.data);
ok('los 50 que faltan pasan a la semana siguiente', x.data.pagado.pasa === 50 && (db.T.LavMovs || []).some(m => m.tipo === 'saldo' && m.monto === 50 && m.semana === '2026-12-07'), x.data.pagado);
ok('no deja pagar dos veces', !(await C('lavPagar', { lavadorId: K.id })).ok);
ok('después del pago no deja anotar adelantos en esa semana', !(await A('lavMov', { lavadorId: K.id, tipo: 'adelanto', monto: 10 })).ok);
ok('el cajero no puede anular movimientos', !(await C('lavMovAnular', { id: adel.id })).ok);
ok('no deja anular un adelanto de semana pagada', !(await A('lavMovAnular', { id: adel.id })).ok);
ok('no deja cambiar la asistencia de una semana pagada', !(await A('lavAsistencia', { lavadorId: K.id, dia: '2026-11-30', hora: '07:00' })).ok);

sec('Lista del día');
let L = (await A('lavadores', {})).data;
const k = L.lavadores.find(l => l.id === K.id), pd = L.lavadores.find(l => l.id === Pd.id), j = L.lavadores.find(l => l.id === J.id);
ok('Kevin llegó 06:55 y lleva 3 carros hoy', k.llego === '06:55' && k.carrosHoy === 3 && !k.tarde, k);
ok('Josué llegó tarde', j.tarde === true);
ok('Pedro hoy no trabaja', pd.trabajaHoy === false);
x = await A('lavadorGuardar', { registro: { id: Pd.id, activo: false } });
L = (await A('lavadores', {})).data;
ok('dar de baja lo saca de la lista', !L.lavadores.some(l => l.id === Pd.id) && L.inactivos.some(l => l.id === Pd.id));
t = (await api('tiendaInfo', { negocio: neg })).data;
ok('y del cupo: miércoles queda en 2', t.negocio.cita.cupoSem[3] === 2, t.negocio.cita.cupoSem);

sec('Asistencia de días pasados');
const josS = (await A('lavAsistencia', { lavadorId: J.id, dia: '2026-11-30', hora: '08:00' }));
ok('se marca un día pasado aunque sea su día libre (lunes de Josué)', josS.ok);
let sj2 = (await A('lavSemana', { lavadorId: J.id })).data;
ok('vino en su día libre: cuenta como día trabajado (2 de 2)', sj2.presentes === 2 && sj2.laborables === 2, sj2);
ok('no deja marcar un día futuro', !(await A('lavAsistencia', { lavadorId: J.id, dia: '2026-12-03' })).ok);
x = await A('lavAsistencia', { lavadorId: J.id, dia: '2026-12-01', hora: '07:55' });
ok('cambiar la hora de un día ya marcado (ya no es tarde)', x.ok && !x.data.tarde && db.T.Asistencia.filter(a => a.lavadorId === J.id && a.dia === '2026-12-01').length === 1, x);
ok('marcar falta en un día pasado', (await A('lavAsistencia', { lavadorId: J.id, dia: '2026-11-30', quitar: true })).ok && (await A('lavSemana', { lavadorId: J.id })).data.presentes === 1);

sec('Quedó debiendo: se cierra la semana y pasa en contra');
const T3 = (await A('lavadorGuardar', { registro: { nombre: 'Tito' } })).data;
await A('lavMov', { lavadorId: T3.id, tipo: 'adelanto', monto: 80, detalle: 'x' });
let st = (await A('lavSemana', { lavadorId: T3.id })).data;
ok('con adelanto y sin carros el total es −80 (sin bonos porque faltó)', st.total < 0, st);
x = await A('lavPagar', { lavadorId: T3.id, total: st.total });
ok('cerrar semana sin pago: no hay gasto y pasa −' + Math.abs(st.total), x.ok && x.data.pagado.monto === 0 && x.data.pagado.pasa === st.total, x.error || x.data);

sec('Recién registrado');
const nuevo = (await A('lavadorGuardar', { registro: { nombre: 'Luis', dias: '1,2,3,4,5,6', entra: '07:00' } })).data;
const sn = (await A('lavSemana', { lavadorId: nuevo.id })).data;
ok('registrado el martes: el lunes de esa semana sí cuenta como falta (2 días, 0 presentes)', sn.laborables === 2 && sn.presentes === 0 && !sn.bonos.find(b => b.k === 'asistencia').si, sn);
ok('la semana anterior a su registro no cuenta', (await A('lavSemana', { lavadorId: nuevo.id, semana: '2026-11-23' })).data.laborables === 0);
const tardeH = (await A('lavadorGuardar', { registro: { nombre: 'Mario', dias: '0,1,2,3,4,5,6', entra: '11:00' } })).data;
const sm = (await A('lavSemana', { lavadorId: tardeH.id })).data;
ok('hoy antes de su hora de entrada queda «pendiente», no falta (solo cuenta el lunes)', sm.laborables === 1 && sm.dias[1].pend === true, sm.dias);

sec('Semana siguiente');
FIJO = R.UTC(2026, 11, 7, 16, 0, 0); // lunes 7 dic
const tok2 = (await api('login', { whatsapp: '53100001', pin: '1234' })).data.token; const A2 = (a, d) => api(a, d, tok2);
x = await A2('lavSemana', { lavadorId: K.id }); if (!x.ok) console.log(x.error); s = x.data;
ok('la semana nueva empieza sin carros y con el saldo pendiente (+50)', s.semana === '2026-12-07' && s.carros === 0 && !s.pagado && s.saldoAnt === 50 && s.total === 50, s);
ok('trae los 7 días de la semana, del lunes al domingo', s.dias.length === 7 && s.dias[6].dia === '2026-12-13');
// Anular el pago de la semana anterior quita también el saldo que pasó
const pagoAnt = (db.T.LavMovs || []).find(m => m.tipo === 'pago' && m.lavadorId === K.id);
ok('el saldo no se anula suelto', !(await A2('lavMovAnular', { id: (db.T.LavMovs || []).find(m => m.tipo === 'saldo').id })).ok);
x = await A2('lavMovAnular', { id: pagoAnt.id });
ok('anular el pago anterior quita el saldo de esta semana', x.ok && (await A2('lavSemana', { lavadorId: K.id })).data.saldoAnt === 0, x.error);
x = await A2('lavPagar', { lavadorId: K.id, semana: '2026-12-02', total: 200 });
ok('se vuelve a pagar completo (sin saldo)', x.ok && x.data.pagado.monto === 200 && !x.data.pagado.pasa, x.error || x.data);
ok('se puede ver la semana anterior pagada', (await A2('lavSemana', { lavadorId: K.id, semana: '2026-12-02' })).data.pagado.monto === 200);
console.log(`\n==== RESULTADO: ${pasadas} pasadas · ${fallidas} fallidas ====`);
process.exit(fallidas ? 1 : 0);
