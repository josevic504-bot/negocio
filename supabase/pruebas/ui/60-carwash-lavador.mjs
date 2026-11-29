// Carwash 1.9.101: lavador al cobrar en Vender, «Recibir en Patio» desde un pedido y barra de muestra que no tapa
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/60-carwash-lavador.mjs
import { nuevaPagina, cerrar, ok, api, db } from './base.mjs';
import { btn } from './lib.mjs';
db.push = q => (q.lista ? [] : true);
const ahoraHN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Tegucigalpa', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).replace(', ', 'T');
const A0 = ahoraHN(), HOY = A0.slice(0, 10), M0 = Number(A0.slice(11, 13)) * 60 + Number(A0.slice(14, 16));
const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const r30 = m => Math.ceil(m / 30) * 30;
if (M0 > 20 * 60) { console.log('Esta prueba necesita correr antes de las 8 p. m. (hora de Honduras)'); process.exit(0); }
const H1 = hm(r30(M0 + 60)), H2 = hm(r30(M0 + 120));

const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Lavado Lavadores', nombre: 'Marvin Reyes', giro: 'carwash', whatsapp: '96000601', pin: '1234' });
const tok = r.data.token, A = (a, d) => api(a, d, tok);
await A('cargarEjemplos', {});
const neg = (await A('bootstrap', {})).data.negocioId;
await A('guardar', { entidad: 'Config', registro: { tienda: 'si', tiendaAbre: '00:00', tiendaCierra: '23:59', tiendaDias: '0,1,2,3,4,5,6' } });
const prods = (await api('tiendaInfo', { negocio: neg })).data.productos;
const lav = prods.find(p => p.nombre === 'Lavado y aspirado'), cha = prods.find(p => /chasis/i.test(p.nombre)) || prods.find(p => p.id !== lav.id);
const ped = await api('pedir', { negocio: neg, nombre: 'Ana Martínez', telefono: '98765432', entrega: 'recoger', cita: HOY, hora: H1, vehiculo: 'Ford Explorer', placa: 'PDA 2210', pago: 'Efectivo', nota: '', items: [{ id: lav.id, cantidad: 1, opcion: 'Tamaño: Camioneta' }, { id: cha.id, cantidad: 1, opcion: 'Tamaño: Camioneta' }] });
ok('Pedido de la tienda creado', ped.ok, ped.error);
await A('estadoPedido', { id: ped.data.id, estado: 'confirmado' });

const pg = await nuevaPagina({ token: tok });
await pg.addInitScript(() => {}); await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2500);
await pg.evaluate(() => { lavRecordar('Kevin'); lavRecordar('José'); lavRecordar('Marvin'); });

// 1) Vender › Cobrar: ¿Quién lo lavó?
await pg.ir('vender');
await pg.evaluate(id => { const p = byId(S.productos, id); S.ticket = { items: [{ productoId: p.id, descripcion: p.nombre, cantidad: 1, precio: p.precio, costo: 0 }], clienteId: '', descuento: 0 }; guardarTicket(); abrirCobro(); }, lav.id);
await pg.waitForTimeout(700);
ok('Cobrar: bloque «¿Quién lo lavó?» con los lavadores', await pg.evaluate(() => { const b = document.querySelector('.cw-cb'); return !!b && /Marvin/.test(b.textContent) && /José/.test(b.textContent) && /\+ Otro/.test(b.textContent); }));
await pg.tocar('.cw-cb [data-n="Marvin"]', 500);
await pg.tocar('.cw-cb [data-tv="Camioneta"]', 400);
await pg.evaluate(() => { const i = document.querySelector('#cb-cwpl'); i.value = 'HCB 4521'; i.dispatchEvent(new Event('input', { bubbles: true })); });
ok('Cobrar: Marvin marcado', await pg.evaluate(() => document.querySelector('.cw-cb [data-n="Marvin"]').classList.contains('on')));
await pg.cap('cobrar-lavador');
const nOrd0 = (db.T.Ordenes || []).length;
await btn(pg, /Cobrar L/, 2000);
const oV = (db.T.Ordenes || []).slice(nOrd0).find(o => o.nota === 'Cobrado en Vender');
ok('La venta quedó en el Patio como entregada con su lavador', oV && oV.estado === 'entregado' && oV.lavador === 'Marvin' && oV.placa === 'HCB 4521' && oV.tipoVeh === 'Camioneta' && !!oV.ventaId, JSON.stringify(oV || {}).slice(0, 300));
ok('Sus servicios llevan el lavador', oV && JSON.parse(oV.items).every(x => x.lavador === 'Marvin'));
await pg.evaluate(() => { try { cerrarHojas(); } catch (e) {} });

// 2) Sin lavador no se crea nada en el Patio
const nOrd1 = (db.T.Ordenes || []).length;
const v2 = await A('venta', { items: [{ productoId: lav.id, descripcion: lav.nombre, cantidad: 1, precio: lav.precio }], metodo: 'Efectivo', recibido: 9999, clave: 'sinlav' });
ok('Venta sin lavador: no agrega al Patio', v2.ok && (db.T.Ordenes || []).length === nOrd1, v2.error);

// 3) Pedido → «Recibir en Patio»
await pg.ir('pedidos'); await pg.waitForTimeout(600);
await pg.evaluate(id => ACC.verPedido({ dataset: { id } }), ped.data.id); await pg.waitForTimeout(500);
ok('Pedido: botón «Recibir en Patio»', /Recibir en Patio/.test(await pg.hojaTxt()));
await pg.cap('pedido-recibir');
await btn(pg, /Recibir en Patio/, 800);
ok('Hoja con los servicios del pedido', /Lavado y aspirado/.test(await pg.hojaTxt()));
await pg.tocar('#rp-lav [data-n="José"]', 300);
await pg.evaluate(() => { const i = document.querySelector('#rp-pl'); i.value = 'PDA 2210'; });
await pg.cap('pedido-recibir-hoja');
await btn(pg, /Recibir vehículo/, 1800);
const oP = (db.T.Ordenes || []).find(o => o.pedidoId === ped.data.id || (o.citaId && o.citaId === (db.T.Pedidos || []).find(p => p.id === ped.data.id).citaId));
ok('El vehículo entró al Patio ligado al pedido', oP && oP.estado === 'recibido' && oP.lavador === 'José' && oP.placa === 'PDA 2210' && oP.cliente === 'Ana Martínez', JSON.stringify(oP || {}).slice(0, 300));
const its = oP ? JSON.parse(oP.items) : [];
const pedTot = (db.T.Pedidos || []).find(p => p.id === ped.data.id).total;
ok('Trae los servicios y el total del pedido', its.length === 2 && Math.abs(Number(oP.presupuesto) - Number(pedTot)) < 0.01, JSON.stringify(its).slice(0, 200) + ' ' + oP?.presupuesto + ' vs ' + pedTot);
ok('Quedó en la pantalla Patio', await pg.evaluate(() => S.vista) === 'ordenes');
await pg.cap('patio-desde-pedido');
const dup = await A('ordenGuardar', { registro: { pedidoId: ped.data.id } });
ok('No se puede recibir dos veces el mismo pedido', !dup.ok && /ya está en el Patio/.test(dup.error), dup.error);
await pg.ir('pedidos'); await pg.evaluate(id => ACC.verPedido({ dataset: { id } }), ped.data.id); await pg.waitForTimeout(500);
ok('El pedido dice «En el Patio»', /En el Patio · O-/.test(await pg.hojaTxt()), (await pg.hojaTxt()).slice(-200));
await pg.evaluate(() => cerrarHojas());

// 4) Cobrar en el Patio → el pedido queda entregado
await pg.ir('ordenes');
await pg.evaluate(id => ACC.ordCobrar({ dataset: { id } }), oP.id); await pg.waitForTimeout(900);
ok('Cobrar desde el Patio: sin bloque de lavador (ya lo tiene)', await pg.evaluate(() => !document.querySelector('.cw-cb')));
await btn(pg, /Cobrar L/, 2000);
const pe2 = (db.T.Pedidos || []).find(p => p.id === ped.data.id), o2 = (db.T.Ordenes || []).find(o => o.id === oP.id);
ok('Al cobrar en el Patio el pedido queda entregado con la misma venta', pe2.estado === 'entregado' && pe2.ventaId && pe2.ventaId === o2.ventaId && o2.estado === 'entregado', JSON.stringify({ pe: pe2.estado, v: pe2.ventaId, o: o2.estado, ov: o2.ventaId }));
await pg.evaluate(() => { try { cerrarHojas(); } catch (e) {} });

// 5) Pedido con anticipo cobrado directo desde Pedidos cierra su vehículo del Patio
const ped3 = await api('pedir', { negocio: neg, nombre: 'Carlos Paz', telefono: '98760000', entrega: 'recoger', cita: HOY, hora: H2, vehiculo: 'Honda Civic', placa: 'HBC 9012', pago: 'Efectivo', nota: '', items: [{ id: lav.id, cantidad: 1, opcion: 'Tamaño: Sedán' }] });
await A('estadoPedido', { id: ped3.data.id, estado: 'confirmado' });
const o3 = (await A('ordenGuardar', { registro: { pedidoId: ped3.data.id, lavador: 'Kevin' } })).data;
const lista = (await A('ordenes', {})).data.find(o => o.id === o3.id);
ok('Patio: la orden del pedido queda ligada a su cita', lista && !!lista.cita, JSON.stringify(lista && lista.cita));
const v3 = await A('venta', { items: [{ productoId: lav.id, descripcion: lav.nombre, cantidad: 1, precio: Number(o3.presupuesto) }], metodo: 'Efectivo', recibido: 9999, pedidoId: ped3.data.id, clave: 'ped3' });
ok('Cobrar el pedido directo saca su vehículo del Patio', v3.ok && (db.T.Ordenes || []).find(o => o.id === o3.id).estado === 'entregado', v3.error);

// 6) Pedido hecho por el negocio, sin cita (como los de la cuenta de muestra)
const pn = await A('pedidoNegocio', { nombre: 'Luis Mejía', telefono: '98761111', entrega: 'recoger', items: [{ id: lav.id, cantidad: 1, opcion: 'Tamaño: Camioneta' }, { id: cha.id, cantidad: 1, opcion: 'Tamaño: Camioneta' }] });
ok('Pedido del negocio sin cita', pn.ok && !pn.data.citaId, pn.error);
const o4 = await A('ordenGuardar', { registro: { pedidoId: pn.data.id, lavador: 'Kevin', placa: 'HDA 1000' } });
const its4 = o4.ok ? JSON.parse(o4.data.items || '[]') : [];
ok('Sin cita: entra al Patio con los servicios del pedido y su lavador', o4.ok && !!o4.data.citaId && (db.T.Pedidos || []).find(p => p.id === pn.data.id).citaId === o4.data.citaId && its4.length === 2 && its4.every(x => x.lavador === 'Kevin') && Math.abs(Number(o4.data.presupuesto) - Number(pn.data.total)) < 0.01, o4.error || JSON.stringify(o4.data).slice(0, 250));
const v4 = await A('venta', { items: its4.map(x => ({ productoId: x.productoId, descripcion: x.nombre, cantidad: x.cantidad, precio: x.precio, variante: x.variante })), metodo: 'Efectivo', recibido: 9999, ordenId: o4.data.id, clave: 'o4' });
const pe4 = (db.T.Pedidos || []).find(p => p.id === pn.data.id);
ok('Sin cita: al cobrar en el Patio el pedido queda entregado', v4.ok && pe4.estado === 'entregado' && pe4.ventaId === v4.data.venta.id, v4.error || pe4.estado);
const ag4 = (db.T.Agenda || []).find(a => a.id === o4.data.citaId);
ok('Sin cita: se creó su cita de hoy y quedó atendida', ag4 && ag4.estado === 'atendido' && ag4.nota === 'Pedido ' + pn.data.numero, JSON.stringify(ag4 || {}).slice(0, 200));
const dup4 = await A('ordenGuardar', { registro: { pedidoId: pn.data.id } });
ok('Pedido ya cobrado no vuelve a entrar al Patio', !dup4.ok, dup4.error);

await cerrar();

