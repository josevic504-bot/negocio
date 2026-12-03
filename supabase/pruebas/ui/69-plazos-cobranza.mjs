// 1.9.116: cobranza de ventas a plazos — ficha con cuotas e historial, abono a una venta con mora, anular abono (revierte la mora),
// estado de cuenta (pagadas / atrasadas / pendientes), recordatorio y Reportes › Cartera.
// Ejecutar: cd supabase/pruebas && OUT=/ruta TZ=America/Tegucigalpa node ui/69-plazos-cobranza.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db, OUT } from './base.mjs';
const hoyS = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);
const mesS = (f, k) => { const a = +f.slice(0, 4), m = +f.slice(5, 7) - 1 + k, d = +f.slice(8, 10), y = a + Math.floor(m / 12), mm = ((m % 12) + 12) % 12, u = new Date(Date.UTC(y, mm + 1, 0)).getUTCDate(); return y + '-' + String(mm + 1).padStart(2, '0') + '-' + String(Math.min(d, u)).padStart(2, '0'); };
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Motos del Valle', nombre: 'Luis', giro: 'repuestos', whatsapp: '99887766', pin: '1234' });
const tok = r.data.token;
await api('guardar', { entidad: 'Config', registro: { plazos: 'si', plzMora: 'si', plzMoraTipo: 'fijo', plzMoraMonto: '100', plzMoraGracia: '5', telefono: '9988-7766' } }, tok);
const prodId = (await api('guardar', { entidad: 'Productos', registro: { nombre: 'Honda XR 150', categoria: 'Motos', precio: 45000, costo: 38000, stock: 5, tipo: 'producto', activo: true, tasaIsv: '15' } }, tok)).data.id;
const cliId = (await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Carlos Mejía', telefono: '98765432', dni: '0501-1990-01234' } }, tok)).data.id;
const vr = await api('venta', { items: [{ productoId: prodId, cantidad: 1, precio: 45000 }], clienteId: cliId, metodo: 'Crédito', recibido: 9000, plazo: { tasa: 3, meses: 12, primer: hoyS, prod: { marca: 'Honda XR 150', anio: '2026', serie: '9C2KD0810TR000123', motor: 'KD08E-1234567' } } }, tok);
ok('Venta a plazos creada', vr.ok, vr.error);
// Las cuotas 1 a 3 ya vencieron (la 3 hace unos 28 días) y la 4 vence en 2 días
const fila = db.T.Ventas.find(v => v.plazo); const pl = JSON.parse(fila.plazo);
const primer = (() => { const d = new Date(Date.UTC(+hoyS.slice(0, 4), +hoyS.slice(5, 7) - 1, +hoyS.slice(8, 10) + 2)); return mesS(d.toISOString().slice(0, 10), -3); })();
pl.cuotas.forEach((q, k) => { q.f = mesS(primer, k); }); pl.primer = primer; fila.plazo = JSON.stringify(pl);
const pg = await nuevaPagina({ token: tok });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500); await pg.texto('Omitir').catch(() => {}); await pg.waitForTimeout(300);
await pg.evaluate(id => ACC.verCliente({ dataset: { id } }), cliId); await pg.waitForTimeout(1500);
let t = (await pg.locator('.plz-card').innerText()).replace(/\s+/g, ' ');
ok('Ficha: tarjeta «Atrasado» con 0 pagadas y 3 atrasadas de 12', /Atrasado/.test(t) && /0 pagadas · 3 atrasadas · 9 pendientes de 12/.test(t), t);
ok('Ficha: aviso de la cuota 1 con mora L 300 (3 cuotas)', /Cuota 1 venció/.test(t) && /mora L 300\.00/.test(t) && /vencido total L 13,050\.00/.test(t), t);
ok('Ficha: próxima cuota 4 de L 4,350', /Próxima: cuota 4/.test(t) && /L 4,350\.00/.test(t));
{ const bt = (await pg.locator('body').innerText()).replace(/\s+/g, ' '); ok('Ficha: historial con la prima', /Prima L 9,000\.00/.test(bt), bt.slice(bt.indexOf('pagos') - 40, bt.indexOf('pagos') + 200)); }
await pg.screenshot({ path: OUT + '/69-ficha.png' });
// Abonar desde la tarjeta: cuotas, mora marcada y chips
await pg.locator('.plz-card [data-a="plzAbonar"]').click(); await pg.waitForTimeout(800);
t = (await pg.locator('#ab-plz').innerText()).replace(/\s+/g, ' ');
ok('Abonar: lista las cuotas atrasadas y la mora marcada', /Cuota 1/.test(t) && /Atrasada/.test(t) && /Cobrar mora de la cuota 1, la cuota 2, la cuota 3: L 300\.00/.test(t) && await pg.locator('#ab-mora').isChecked(), t);
await pg.locator('[data-abm="1"]').click(); await pg.waitForTimeout(200);
ok('Abonar: «1 cuota» con mora = L 4,650', (await pg.inputValue('#ab-m')) === '4650');
t = (await pg.locator('#ab-ap').innerText()).replace(/\s+/g, ' ');
ok('Abonar: explica la aplicación (mora → cuota 1 interés + capital)', /mora L 300\.00 → cuota 1 \(L 1,350\.00 interés \+ L 3,000\.00 capital\)/.test(t) && /queda debiendo L 47,850\.00/.test(t), t);
await pg.screenshot({ path: OUT + '/69-abonar.png' });
await pg.locator('button', { hasText: 'Registrar abono' }).last().click(); await pg.waitForTimeout(1500);
let cc = (await api('cuentaCliente', { id: cliId }, tok)).data, v = cc.ventas[0], plz = JSON.parse(v.plazo);
ok('Servidor: saldo 52,200 + 300 − 4,650 = 47,850 y 3 moras registradas', v.saldo === 47850 && (plz.moras || []).length === 3 && plz.moras.every(m => m.ab), [v.saldo, JSON.stringify(plz.moras)]);
const ab1 = cc.abonos[0];
ok('Servidor: el abono guarda la mora aplicada', JSON.parse(ab1.aplicado)[0].mora === 300);
const mal = await api('abono', { clienteId: cliId, monto: 500, metodo: 'Efectivo', mora: { ventaId: v.id, cuotas: [9] } }, tok);
ok('Servidor: no cobra mora de una cuota que no está atrasada', !mal.ok && /mora pendiente/.test(mal.error), mal.error);
// Ficha actualizada
await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pg.evaluate(() => cerrarHojas()); await pg.evaluate(id => ACC.verCliente({ dataset: { id } }), cliId); await pg.waitForTimeout(1500);
t = (await pg.locator('.plz-card').innerText()).replace(/\s+/g, ' ');
ok('Ficha: 1 pagada, 2 atrasadas y sin mora pendiente', /1 pagada · 2 atrasadas/.test(t) && !/mora L/.test(t), t);
{ const bt = (await pg.locator('body').innerText()).replace(/\s+/g, ' '); ok('Historial: «Abono L 4,650 · mora L 300 + cuota 1»', /Abono L 4,650\.00/.test(bt) && /mora L 300\.00 \+ cuota 1/.test(bt), bt.slice(bt.indexOf('Historial de pagos'), bt.indexOf('Historial de pagos') + 250)); }
// Estado de cuenta
await pg.locator('.plz-card [data-a="plzEstadoCta"]').click(); await pg.waitForTimeout(600);
t = (await pg.locator('.plz-ct').innerText()).replace(/\s+/g, ' ');
ok('Estado de cuenta: resumen (pagado L 4,350, 1 de 12, mora cobrada L 300, saldo L 47,850)', /L 4,350\.00/.test(t) && /1 de 12/.test(t) && /L 300\.00/.test(t) && /L 47,850\.00/.test(t), t.slice(0, 400));
ok('Estado de cuenta: cuota 1 pagada tarde, 2 y 3 atrasadas, 4 pendiente', /Pagada .* días tarde/.test(t) && (t.match(/Atrasada \d+ días/g) || []).length === 2 && /Pendiente/.test(t));
ok('Estado de cuenta: historial con prima y abono aplicado', /Prima L 9,000\.00/.test(t) && /mora L 300\.00 \+ cuota 1/.test(t));
{ const html = await pg.evaluate(() => document.querySelector('.plz-doc-prev').innerHTML); const pc = await pg.context().newPage(); await pc.setViewportSize({ width: 816, height: 1056 }); await pc.setContent('<body style="background:#fff;padding:40px 52px;margin:0">' + html + '</body>'); await pc.waitForTimeout(300); await pc.screenshot({ path: OUT + '/69-estado-cuenta.png', fullPage: true }); await pc.close(); }
await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
// Anular el abono devuelve el saldo y quita la mora
const an = await api('anularAbono', { id: ab1.id }, tok);
cc = (await api('cuentaCliente', { id: cliId }, tok)).data; v = cc.ventas[0]; plz = JSON.parse(v.plazo);
ok('Anular abono: saldo vuelve a 52,200 y se quitan las moras', an.ok && v.saldo === 52200 && !(plz.moras || []).length, [v.saldo, plz.moras]);
// Abono de 2 cuotas sin mora
await pg.evaluate(() => cerrarHojas()); await pg.evaluate(id => ACC.verCliente({ dataset: { id } }), cliId); await pg.waitForTimeout(1500);
await pg.locator('.plz-card [data-a="plzAbonar"]').click(); await pg.waitForTimeout(800);
await pg.locator('#ab-mora').uncheck(); await pg.locator('[data-abm="2"]').click(); await pg.waitForTimeout(200);
ok('Abonar sin mora: «2 cuotas» = L 8,700', (await pg.inputValue('#ab-m')) === '8700');
await pg.locator('button', { hasText: 'Registrar abono' }).last().click(); await pg.waitForTimeout(1500);
cc = (await api('cuentaCliente', { id: cliId }, tok)).data;
ok('Servidor: saldo 43,500 sin mora', cc.ventas[0].saldo === 43500);
// Reportes › Cartera
await pg.evaluate(() => cerrarHojas()); await pg.ir('reportes'); await pg.waitForTimeout(500);
await pg.locator('[data-a="rtab"][data-k="cartera"]').click(); await pg.waitForTimeout(1500);
t = (await pg.locator('#rp').innerText()).replace(/\s+/g, ' ');
ok('Cartera: por cobrar L 43,500, vencido L 4,450 (cuota 3 + mora), cobrado L 8,700', /Por cobrar L 43,500\.00/.test(t) && /Vencido L 4,450\.00/.test(t) && /Cobrado este mes L 8,700\.00/.test(t), t.slice(0, 300));
ok('Cartera: intereses cobrados L 2,700 (2 cuotas)', /Intereses y mora cobrados L 2,700\.00/.test(t), t.slice(0, 400));
ok('Cartera: Carlos con cuota 3 atrasada', /Carlos Mejía/.test(t) && /cuota 3 atrasada/.test(t));
const wa = await pg.locator('#rp a.plz-wa').getAttribute('href');
ok('Cartera: recordatorio por WhatsApp con la cuota 3', /wa\.me\/50498765432/.test(wa) && /cuota%203/.test(wa), wa.slice(0, 120));
await pg.locator('[data-a="cartFil"][data-f="atr"]').click(); await pg.waitForTimeout(1200);
ok('Cartera: filtro «Atrasados» lo muestra', /Carlos Mejía/.test(await pg.locator('#rp').innerText()));
await pg.screenshot({ path: OUT + '/69-cartera.png' });
await cerrar();
