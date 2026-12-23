// Licencia mensual desde la ficha del Panel (2026-12-22). node bateria-mensual.mjs
import { api, db } from './prueba.mjs';
db.push = q => (q.lista ? [{ negocio: '_panel', apagados: '' }] : true);
let pas = 0, fal = 0; const ok = (n, c, d) => { if (c) { pas++; console.log('✓ ' + n); } else { fal++; console.log('✗ ' + n + ' → ' + JSON.stringify(d === undefined ? '' : d).slice(0, 400)); } };
// Reloj movible: la hora de Honduras que ve el motor
const RD = Date; let REL = RD.parse('2027-01-31T15:00:00Z'); // 9 a. m. en Honduras
globalThis.Date = class extends RD { constructor(...a) { if (a.length) super(...a); else super(REL); } static now() { return ++REL; } };
const ir = f => { REL = RD.parse(f + 'T15:00:00Z'); for (const k of Object.keys(db.cache || {})) if (/^L_/.test(k)) delete db.cache[k]; };
await db.aplicar({ props: { PANEL_CLAVE: 'c', TAREAS_CLAVE: 't' } });
const reg = async (n, w) => { const r = await api('registrar', { negocio: n, nombre: 'Ana', giro: 'variedades', ciudad: 'SPS', whatsapp: w, pin: '1234' }); return { w, tok: r.data.token, id: db.T.Licencias.find(l => l.negocio === n).id }; };
const A = await reg('Boutique Sol', '33445566'), B = await reg('Tienda Luna', '33445577');
let pt = (await api('panelLogin', { clave: 'c' })).data.token;
const P = (a, d) => api(a, d || {}, undefined, { panel: pt }), M = (id, d) => P('panelMensual', Object.assign({ id, accion: 'guardar' }, d));
const lic = x => db.T.Licencias.find(l => l.id === x.id), boot = async x => { const e = await api('login', { whatsapp: x.w, pin: '1234' }); if (!e.ok) return e; x.tok = e.data.token; return api('bootstrap', {}, x.tok); }, pend = x => db.T.CuotasLic.filter(c => c.negocioId === x.id && c.estado === 'pendiente');
let r;
ok('sin tocar nada: pago único', (await P('panelNegocio', { id: A.id })).data.mensual === null && !(await boot(A)).data.licMes);
r = await M(A.id, { monto: 0, fecha: '2027-01-31' }); ok('sin monto: no', !r.ok);
r = await M(A.id, { monto: 300, fecha: '' }); ok('sin fecha: no', !r.ok);
r = await M(A.id, { monto: 300, fecha: '2027-01-30' }); ok('fecha pasada: no', !r.ok);
r = await api('panelMensual', { id: A.id, accion: 'guardar', monto: 1, fecha: '2027-01-31' }, A.tok); ok('el negocio no puede ponérsela', !r.ok);
r = await M(A.id, { monto: 300, fecha: '2027-01-31', gracia: 5, plus: true }); ok('activar mensual', r.ok && r.data.estado === 'activa' && r.data.plus && r.data.mensual.m === 300 && r.data.mensual.n === 0 && pend(A).length === 1, r);
let q = r.data.mensual.q; let b = (await boot(A)).data; ok('la app recuerda el pago y sigue abierta', b.cobroVM && b.cobroVM.total === 300 && b.licMes && b.licMes.hasta === '', [b.cobroVM, b.licMes]);
r = await P('panelCuotas', { id: A.id, accion: 'quitar', cuotaId: q }); ok('su cobro no se puede quitar suelto', !r.ok);
r = await P('panelCuotas', { id: A.id, accion: 'pagar', cuotaId: q, meses: 1, monto: 300 }); ok('pago 1: hasta el 28 feb', r.ok && r.data.mensual.hasta === '2027-02-28' && r.data.mensual.prox === '2027-02-28' && r.data.mensual.n === 1 && pend(A).length === 1, r.ok ? r.data.mensual : r);
r = await P('panelCuotas', { id: A.id, accion: 'pagar', cuotaId: q, monto: 300 }); ok('tocar dos veces no lo cobra dos veces', !r.ok && db.T.PagosLic.length === 1);
b = (await boot(A)).data; ok('la app ya no pide pago y dice hasta cuándo', !b.cobroVM && b.licMes.hasta === '2027-02-28', [b.cobroVM, b.licMes]);
let s = (await P('panelResumen')).data; ok('Dashboard: entra fijo L 300 y no aparece como deuda', s.kpis.mensualMes === 300 && s.kpis.mensualN === 1 && !s.porCobrar.some(x => x.id === A.id) && !s.sinPago.some(x => x.id === A.id), [s.kpis.mensualMes, s.porCobrar]);
ok('la cartera trae el próximo cobro', s.cartera.some(c => c.negocioId === A.id && c.estado === 'pendiente' && c.fecha === '2027-02-28'));
q = pend(A)[0].id; r = await P('panelCuotas', { id: A.id, accion: 'pagar', cuotaId: q, monto: 300 }); ok('pago 2 (desde cartera, sin meses): vuelve al 31 mar', r.ok && r.data.mensual.hasta === '2027-03-31', r.data && r.data.mensual);
q = pend(A)[0].id; r = await P('panelCuotas', { id: A.id, accion: 'pagar', cuotaId: q, meses: 12, monto: 3000 }); ok('12 meses con descuento: 31 mar 2028', r.ok && r.data.mensual.hasta === '2028-03-31' && r.data.pagos.some(p => /12 meses/.test(p.concepto) && Number(p.monto) === 3000), r.data && r.data.mensual);
// Atraso, pausa y regreso
r = await M(B.id, { monto: 500, fecha: '2027-01-31', gracia: 5, plus: false }); ok('mensual sin Plus', r.ok && !r.data.plus, r.error);
const cu = db.T.CuotasLic.length; ok('un solo cobro por cliente', pend(B).length === 1);
ir('2027-02-05'); ok('último día de gracia: abre', (await boot(B)).ok);
ir('2027-02-06'); r = await boot(B); ok('pasada la gracia: se pausa', !r.ok && /"tipo":"pago"/.test(r.error), r.error || r.data.cobroVM);
pt = (await api('panelLogin', { clave: 'c' })).data.token; s = (await P('panelResumen')).data; ok('sale atrasado con L 500', s.porCobrar.some(x => x.id === B.id && x.atrasado && x.falta === 500), s.porCobrar);
r = await P('panelCuotas', { id: B.id, accion: 'mover', cuotaId: pend(B)[0].id, fecha: '2027-02-10' }); ok('prórroga: vuelve a abrir', r.ok && r.data.mensual.prox === '2027-02-10' && (await boot(B)).ok, r.error);
r = await P('panelCuotas', { id: B.id, accion: 'pagar', cuotaId: pend(B)[0].id, monto: 500 }); ok('tras la prórroga conserva su día de cobro', r.ok && r.data.mensual.hasta === '2027-02-28', r.data && r.data.mensual);
ir('2027-05-10'); pt = (await api('panelLogin', { clave: 'c' })).data.token;
ok('meses sin pagar: en pausa y un solo mes de deuda', /"tipo":"pago"/.test((await boot(B)).error) && pend(B).length === 1);
r = await P('panelCuotas', { id: B.id, accion: 'pagar', cuotaId: pend(B)[0].id, monto: 500 }); ok('al volver, su mes empieza hoy', r.ok && r.data.mensual.hasta === '2027-06-10' && r.data.mensual.dia === 10 && (await boot(B)).ok, r.data && r.data.mensual);
// Cambios
r = await M(B.id, { monto: 600, fecha: '2027-06-10', gracia: 3, plus: false }); ok('cambiar el monto no mueve lo pagado', r.ok && r.data.mensual.m === 600 && r.data.mensual.hasta === '2027-06-10' && Number(pend(B)[0].monto) === 600 && r.data.mensual.n === 2, r.data && r.data.mensual);
r = await M(B.id, { monto: 600, fecha: '2027-06-15', gracia: 3 }); ok('cambiar el día de cobro', r.ok && r.data.mensual.dia === 15 && r.data.mensual.prox === '2027-06-15' && pend(B).length === 1, r.data && r.data.mensual);
r = await P('panelPago', { id: B.id, monto: 1500, concepto: 'Giro extra' }); ok('un pago de otra cosa no adelanta meses', r.ok && r.data.mensual.hasta === '2027-06-15', r.data && r.data.mensual);
r = await P('panelPago', { id: B.id, monto: 1200, concepto: 'Licencia' }); ok('un pago de licencia por 2 meses sí', r.ok && r.data.mensual.hasta === '2027-08-15' && pend(B).length === 1, r.data && r.data.mensual);
// Contrato
r = await P('panelContrato', { id: B.id, accion: 'previa', monto: 600 }); ok('contrato: se renueva cada mes', r.ok && /al mes/.test(r.data.texto) && /se renueva cada mes/.test(r.data.texto) && /cada mes, el día 15/.test(r.data.texto) && !/sin mensualidades|de por vida/.test(r.data.texto), r.data && r.data.texto.slice(600, 1500));
// Comprobante desde la app
ir('2027-08-15'); pt = (await api('panelLogin', { clave: 'c' })).data.token;
await boot(B); r = await api('cobroComprobante', { foto: 'data:image/png;base64,' + 'A'.repeat(400) }, B.tok); ok('el cliente manda su comprobante', r.ok, r.error);
s = (await P('panelResumen')).data; ok('sale por revisar', s.comprobantes.length === 1);
r = await P('panelCuotas', { id: B.id, accion: 'pagar', cuotaId: s.comprobantes[0].id }); ok('aprobarlo programa el mes siguiente', r.ok && r.data.mensual.hasta === '2027-09-15', r.data && r.data.mensual);
// Volver a pago único
r = await P('panelMensual', { id: B.id, accion: 'quitar' }); ok('a pago único: sigue activa y sin cobros', r.ok && r.data.mensual === null && r.data.estado === 'activa' && pend(B).length === 0 && r.data.cobro === null, r.data && r.data.cobro);
ir('2028-01-01'); ok('y ya no se pausa', (await boot(B)).ok); pt = (await api('panelLogin', { clave: 'c' })).data.token;
r = await P('panelContrato', { id: B.id, accion: 'previa', monto: 3000 }); ok('contrato de pago único igual que antes', /de por vida \(pago único, sin mensualidades\)/.test(r.data.texto));
r = await P('panelAccion', { id: A.id, accion: 'colaborador' }); ok('colaborador: se quita el cobro mensual', r.ok && r.data.mensual === null && pend(A).length === 0, r.error);
r = await M(A.id, { monto: 300, fecha: '2028-01-02' }); ok('a un colaborador no se le pone', !r.ok);
console.log(`\n${pas} pasadas, ${fal} fallidas`); process.exit(fal ? 1 : 0);
