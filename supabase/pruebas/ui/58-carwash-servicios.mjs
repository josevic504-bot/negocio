// Carwash · varios servicios por vehículo (1.9.98): recibir con servicios, «+ Servicio» en el Patio, quitar y cobrar por línea
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/58-carwash-servicios.mjs
import { nuevaPagina, cerrar, ok, api, db } from './base.mjs';
import { btn } from './lib.mjs';
db.push = q => (q.lista ? [] : true);
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Lavado Express Centro', nombre: 'Marvin Reyes', giro: 'carwash', whatsapp: '96000058', pin: '1234' });
const tok = r.data.token, A = (a, d) => api(a, d, tok);
await A('cargarEjemplos', {});
// Ana ya está adentro (para que el Patio no se vea vacío)
await A('ordenGuardar', { registro: { cliente: 'Ana López', telefono: '99880000', equipo: 'Toyota Yaris', placa: 'PDA 1180', tipoVeh: 'Sedán', lavador: 'José', estado: 'proceso',
  items: [{ productoId: (await A('bootstrap', {})).data.productos.find(p => p.nombre.startsWith('Lavado express')).id }] } });
const pg = await nuevaPagina({ token: tok });
await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2500);
const T = () => db.T.Ordenes || [];

// 1) Recibir vehículo con servicios
await pg.ir('ordenes'); await pg.waitForTimeout(500);
await pg.accion('nuevaOrden', 1200);
await pg.fill('#or-cli', 'Carlos Mejía'); await pg.fill('#or-eq', 'Ford Explorer'); await pg.fill('#or-pl', 'HTR 7710'); await pg.fill('#or-lv', 'Marvin');
await pg.tocar('[data-tv="Camioneta"]', 300);
const marcar = n => pg.evaluate(n => { const r = [...document.querySelectorAll('#or-sl .sv-r')].find(x => x.querySelector('.n').firstChild.textContent === n); r.querySelector('input').click(); }, n);
await marcar('Lavado y aspirado'); await marcar('Pulido y encerado'); await pg.waitForTimeout(300);
const tot = await pg.evaluate(() => document.querySelector('#or-tot').textContent);
ok('Recibir: el total suma los precios de camioneta (320 + 1,200)', /1,520/.test(tot), tot);
ok('Recibir: con servicios se oculta el precio escrito a mano', await pg.evaluate(() => document.querySelector('#or-pp').closest('.fld').hidden));
await pg.evaluate(() => document.querySelector('#or-tv').scrollIntoView({ block: 'start' })); await pg.waitForTimeout(200);
await pg.cap('recibir-servicios');
await btn(pg, /^Recibir vehículo$/, 1500);
await pg.evaluate(() => { try { cerrarHojas(); } catch (e) {} }); await pg.waitForTimeout(300);
let oc = T().find(o => o.placa === 'HTR 7710');
ok('Se guardó con 2 servicios y total 1520', oc && JSON.parse(oc.items).length === 2 && oc.presupuesto === 1520 && oc.tipoVeh === 'Camioneta', oc && [oc.items, oc.presupuesto]);

// 2) Tarjeta del Patio con sus servicios
await pg.ir('ordenes'); await pg.waitForTimeout(600);
const tx = await pg.txt();
ok('Patio: la tarjeta muestra cada servicio y el total', /Lavado y aspirado/.test(tx) && /Pulido y encerado/.test(tx) && /Total/.test(tx), tx.slice(0, 300));
await pg.cap('patio-servicios');

// 3) «+ Servicio» mientras está en el Patio
await pg.tocar(`[data-a="ordServ"][data-id="${oc.id}"]`, 900);
await pg.evaluate(() => { const r = [...document.querySelectorAll('#hs-l .sv-r')].find(x => x.querySelector('.n').firstChild.textContent === 'Limpieza de tapicería'); r.querySelector('input').click(); });
await pg.fill('#hs-w', 'Kevin'); await pg.waitForTimeout(300);
const nt = await pg.evaluate(() => document.querySelector('#hs-t').textContent);
ok('Agregar: nuevo total 1,520 + 950 = 2,470', /2,470/.test(nt), nt);
await pg.cap('agregar-servicio');
await btn(pg, /^Agregar · /, 1500);
oc = T().find(o => o.id === oc.id);
const its = JSON.parse(oc.items);
ok('Se agregó con su lavador (Kevin) y el total subió a 2470', its.length === 3 && its[2].lavador === 'Kevin' && oc.presupuesto === 2470, [its.length, oc.presupuesto]);

// 4) Ficha: quitar un servicio
await pg.ir('ordenes'); await pg.waitForTimeout(500);
await pg.tocar(`[data-a="verOrden"][data-id="${oc.id}"] .ord-h`, 900);
ok('Ficha: lista los servicios con «Quitar»', await pg.evaluate(() => document.querySelectorAll('#or-its [data-qi]').length === 3));
await pg.cap('ficha-servicios');
await pg.evaluate(() => [...document.querySelectorAll('#or-its [data-qi]')].pop().click()); await pg.waitForTimeout(300);
ok('Ficha: al quitar baja el total', /1,520/.test(await pg.evaluate(() => document.querySelector('#or-tot').textContent)));
await btn(pg, /^Guardar$/, 1500);
oc = T().find(o => o.id === oc.id);
ok('Se guardó sin el servicio quitado (total 1520)', JSON.parse(oc.items).length === 2 && oc.presupuesto === 1520, [oc.items, oc.presupuesto]);

// 5) Cobrar: una línea por servicio
await pg.evaluate(() => { try { cerrarHojas(); } catch (e) {} });
await pg.ir('ordenes'); await pg.waitForTimeout(500);
await pg.tocar(`[data-a="ordEstado"][data-id="${oc.id}"][data-e="proceso"]`, 1000);
await pg.tocar(`[data-a="ordEstado"][data-id="${oc.id}"][data-e="listo"]`, 1200);
await pg.evaluate(() => { try { cerrarHojas(); } catch (e) {} });
await pg.tocar(`[data-a="ordCobrar"][data-id="${oc.id}"]`, 1500);
const lineas = await pg.evaluate(() => S.ticket.items.map(i => i.descripcion + '|' + i.precio + '|' + i.variante));
ok('Cobrar: el ticket trae una línea por servicio con su tamaño', lineas.length === 2 && /Camioneta\|320\|Tamaño: Camioneta/.test(lineas[0]), lineas.join(' ; '));
await pg.cap('cobrar-servicios');
await btn(pg, /^Cobrar/, 2500).catch(() => {});
const v = (db.T.Ventas || []).slice(-1)[0];
ok('La venta quedó con 2 líneas y total 1520', v && v.total === 1520 && (db.T.VentaDetalle || []).filter(x => x.ventaId === v.id).length === 2, v && v.total);
await cerrar(); process.exit(0);
