// 1.9.157: abono a capital en ventas a plazos — reglas en el servidor, contabilidad, pantalla de Abonar, recibo, ficha, estado de cuenta y anulación.
// Ejecutar: cd supabase/pruebas && OUT=/ruta TZ=America/Tegucigalpa node ui/99-abono-capital.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db, OUT } from './base.mjs';
const hoyS = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);
const mas = d => new Date(Date.UTC(+hoyS.slice(0, 4), +hoyS.slice(5, 7) - 1, +hoyS.slice(8, 10) + d)).toISOString().slice(0, 10);
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Motos del Valle', nombre: 'Luis', giro: 'repuestos', whatsapp: '99887766', pin: '1234' });
const tok = r.data.token, cfg = o => api('guardar', { entidad: 'Config', registro: o }, tok);
await cfg({ plazos: 'si', telefono: '9988-7766' });
db.T.Licencias.forEach(l => { l.contab = 'Sí'; });
const p = (await api('guardar', { entidad: 'Productos', registro: { nombre: 'Honda XR 150', categoria: 'Motos', precio: 45000, costo: 38000, stock: 90, tipo: 'producto', activo: true, tasaIsv: '15' } }, tok)).data.id;
let nC = 0; const cli = async n => (await api('guardar', { entidad: 'Clientes', registro: { nombre: n, telefono: '987654' + (10 + ++nC), dni: '0501-1990-012' + (10 + nC) } }, tok)).data.id;
const vender = (c, o = {}) => api('venta', { items: [{ productoId: p, cantidad: 1, precio: o.precio || 45000 }], clienteId: c, metodo: 'Crédito', recibido: o.prima ?? 9000, plazo: { tasa: o.tasa ?? 3, meses: o.meses || 12, primer: mas(31), prod: { marca: 'Honda XR 150', anio: '2026', serie: '9C2KD0810TR000123', motor: 'KD08E-1234567' } } }, tok);
const de = async c => (await api('cuentaCliente', { id: c }, tok)).data;
const cap = (c, v, monto, x = {}) => api('abonoCapital', Object.assign({ clienteId: c, ventaId: v, monto, metodo: 'Efectivo' }, x), tok);
const c = await cli('Carlos Mejía'); const v0 = await vender(c); ok('Venta a plazos', v0.ok, v0.error);
let d = await de(c), vid = d.ventas[0].id;
let x = await cap(c, vid, 10000); ok('Apagado por defecto: el servidor lo rechaza', !x.ok && /Activa «Abono a capital»/.test(x.error), x.error);
await cfg({ plzCapital: 'si' });
x = await cap(c, vid, 33000.01); ok('Rechaza más de L 33,000 (la próxima cuota no se toca)', !x.ok && /33,000/.test(x.error), x.error);
x = await cap(c, vid, 10000); d = await de(c); let ap = x.ok ? JSON.parse(x.data.abono.aplicado)[0] : {};
ok('L 10,000: saldo 37,700, perdona 4,500, cuota 9 queda 2,000 + 900', x.ok && d.ventas[0].saldo === 37700 && ap.perd === 4500 && ap.qs.length === 4 && ap.qs[3].n === 9 && ap.qs[3].rc === 2000 && ap.qs[3].ri === 900, x.error || JSON.stringify(ap));
ok('El plan firmado no cambia', JSON.parse(d.ventas[0].plazo).cuotas.every(q => q.c === 3000 && q.i === 1350));
const a1 = x.data.abono.id;
x = await cap(c, vid, 2000); d = await de(c); const a2 = x.data.abono.id;
ok('Segundo abono de L 2,000: salda la cuota 9 (saldo 34,800 = 8 cuotas)', d.ventas[0].saldo === 34800, d.ventas[0].saldo);
x = await api('anularAbono', { id: a1 }, tok); ok('No deja anular el primero antes que el segundo', !x.ok && /más reciente/.test(x.error), x.error);
x = await api('abono', { clienteId: c, monto: 4350, metodo: 'Efectivo', ventaId: vid }, tok); ok('Cuota normal después: 30,450', x.data.saldo === 30450);
await api('anularAbono', { id: a2 }, tok); await api('anularAbono', { id: a1 }, tok); d = await de(c);
ok('Anular ambos: saldo vuelve a 47,850 (52,200 − 4,350)', d.ventas[0].saldo === 47850 && !JSON.parse(d.ventas[0].plazo).caps.length, d.ventas[0].saldo);
x = await cap(c, vid, 30000); d = await de(c); ok('Todo el capital: queda solo la próxima cuota', x.ok && d.ventas[0].saldo === 4350, x.error || d.ventas[0].saldo);
x = await cap(c, vid, 1); ok('Con solo la próxima cuota ya no acepta capital', !x.ok && /Solo queda/.test(x.error), x.error);
x = await api('abono', { clienteId: c, monto: 4350, metodo: 'Efectivo' }, tok); ok('Paga la última: saldo 0', x.data.saldo === 0);
// Atrasado
{ const cA = await cli('Atrasado Uno'); await vender(cA); const f = db.T.Ventas.find(v => v.clienteId === cA), pl = JSON.parse(f.plazo); pl.cuotas[0].f = mas(-5); f.plazo = JSON.stringify(pl);
  x = await cap(cA, f.id, 5000); ok('Con cuota atrasada lo rechaza', !x.ok && /atrasadas/.test(x.error), x.error); }
// Centavos: montos raros, varios abonos y anulación completa
{ let mal = []; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 15; k++) { const cR = await cli('Prueba ' + k); const vv = await vender(cR, { precio: r2(9000 + rnd() * 50000), prima: r2(rnd() * 5000), meses: 3 + Math.floor(rnd() * 20), tasa: k % 5 ? r2(rnd() * 6) : 0 }); if (!vv.ok) { mal.push(vv.error); continue; }
    let q = await de(cR); const ini = q.ventas[0].saldo, id = q.ventas[0].id, ids = [];
    for (let j = 0; j < 3; j++) { const y = await cap(cR, id, r2(100 + rnd() * 3000)); if (y.ok) ids.push(y.data.abono.id); }
    q = await de(cR); const pl = JSON.parse(q.ventas[0].plazo), m = {}; pl.caps.forEach(z => z.q.forEach(w => { m[w.n] = r2((m[w.n] || 0) + w.c + w.i); })); const vig = r2(pl.cuotas.reduce((t, w) => t + w.c + w.i - (m[w.n] || 0), 0));
    if (Math.abs(vig - q.ventas[0].saldo) > 0.001) mal.push('saldo ' + vig + ' ≠ ' + q.ventas[0].saldo);
    for (const z of ids.reverse()) await api('anularAbono', { id: z }, tok); q = await de(cR); if (q.ventas[0].saldo !== ini) mal.push('anular ' + ini + ' ≠ ' + q.ventas[0].saldo); }
  ok('15 ventas con centavos: el saldo cuadra con las cuotas y al anular vuelve igual', !mal.length, mal.join(' | ')); }
// Contabilidad
{ const y = await api('contabilidad', { mes: hoyS.slice(0, 7) }, tok); const as = y.ok ? y.data.asientos : []; const cb = as.filter(a => a.lineas.some(l => /abono a capital/i.test(JSON.stringify(l))));
  ok('Contabilidad: el interés perdonado se resta y los asientos cuadran', cb.length > 0 && as.every(a => Math.abs(a.lineas.reduce((t, l) => t + (Number(l.debe) || 0) - (Number(l.haber) || 0), 0)) < 0.01), y.error || cb.length + ' de ' + as.length); }
// Pantalla
const c2 = await cli('Ana López'); await vender(c2);
const pg = await nuevaPagina({ token: tok }); await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500); await pg.texto('Omitir').catch(() => {}); await pg.waitForTimeout(300);
const vp = pg.viewportSize(); await pg.setViewportSize({ width: vp.width, height: 1180 });
const ficha = async () => { await pg.evaluate(() => cerrarHojas()); await pg.evaluate(id => ACC.verCliente({ dataset: { id } }), c2); await pg.waitForTimeout(1500); };
const T = async s => (await pg.locator(s).last().innerText()).replace(/\s+/g, ' ');
await ficha(); await pg.locator('.plz-card [data-a="plzAbonar"]').click(); await pg.waitForTimeout(700);
await pg.locator('[data-abcap="1"]').click(); await pg.locator('#ab-m').fill('10000'); await pg.waitForTimeout(300);
let t = await T('#ab-ap'); ok('Abonar: muestra cuotas saldadas, cuota 9, ahorro y saldo', /Cuotas 10 a 12/.test(t) && /L 2,900\.00/.test(t) && /L 4,500\.00/.test(t) && /L 37,700\.00/.test(t) && /3 meses antes/.test(t), t);
await pg.screenshot({ path: OUT + '/99-abonar.png' });
await pg.locator('#ab-todo').click(); ok('«Todo» en capital = 33,000', (await pg.inputValue('#ab-m')) === '33000');
await pg.locator('#ab-m').fill('40000'); await pg.waitForTimeout(200); ok('Avisa el máximo', /máximo a capital es L 33,000/.test(await T('#ab-ap')));
await pg.locator('#ab-m').fill('10000'); await pg.locator('button', { hasText: 'Registrar abono' }).last().click(); await pg.waitForTimeout(1500);
t = await T('body'); ok('Confirmación «Abono a capital registrado»', /Abono a capital registrado/.test(t) && /Saldó cuotas 10 a 12/.test(t));
const rec = await pg.evaluate(() => { const h = reciboHTML('abono', S.ultAbono); const e = document.createElement('div'); e.id = 'pr-rec'; e.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:99999;padding:20px'; e.innerHTML = h; document.body.append(e); return e.innerText.replace(/\s+/g, ' '); });
ok('Recibo: título y total dicen «Abono a capital»', (rec.match(/Abono a capital/gi) || []).length >= 3 && !/Comprobante de abono/i.test(rec) && /Saldo actual L 37,700\.00/.test(rec), rec);
await pg.waitForTimeout(300); await pg.locator('#pr-rec .rc').screenshot({ path: OUT + '/99-recibo.png' }); await pg.evaluate(() => document.querySelector('#pr-rec').remove());
await ficha(); t = await T('.plz-card'); ok('Ficha: 3 saldadas a capital, 9 pendientes y última cuota 9', /3 saldadas a capital · 9 pendientes/.test(t) && /Última: cuota 9/.test(t) && /L 2,900\.00/.test(t), t);
ok('Historial: abono a capital', /Abono a capital L 10,000\.00/.test(await T('body'))); await pg.screenshot({ path: OUT + '/99-ficha.png' });
await pg.locator('.plz-card [data-a="plzEstadoCta"]').click(); await pg.waitForTimeout(600); t = await T('.plz-ct');
ok('Estado de cuenta: saldadas, abonado a capital y saldo', (t.match(/Saldada a capital/g) || []).length === 3 && /Abonado a capital L 10,000\.00/.test(t) && /L 37,700\.00/.test(t), t.slice(0, 500));
await ficha(); await pg.locator('.plz-card [data-a="plzContrato"]').click(); await pg.waitForTimeout(500); ok('Contrato nuevo: cláusula de abono a capital y plan original', /Abono a capital: estando al día/.test(await T('.plz-ct')) && /L 52,200\.00/.test(await T('.plz-ct')));
// Apagado: Abonar queda como siempre
await cfg({ plzCapital: 'no' }); await pg.evaluate(() => { S.config.plzCapital = 'no'; }); await ficha(); await pg.locator('.plz-card [data-a="plzAbonar"]').click(); await pg.waitForTimeout(700);
ok('Apagado: no aparece la opción', await pg.locator('[data-abcap]').count() === 0);
await pg.evaluate(() => { cerrarHojas(); ir('ajustes'); }); await pg.waitForTimeout(900); ok('Ajustes tiene la opción', await pg.evaluate(() => !!document.querySelector('[data-k="plzCapital"]')));
await cerrar();
