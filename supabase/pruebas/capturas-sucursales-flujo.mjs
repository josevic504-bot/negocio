// Flujo completo de Sucursales en el navegador (lo carga capturas-sucursales.mjs con PASO9=./capturas-sucursales-flujo.mjs)
export default async function ({ app, kev, api, tok, tk, neg, db, ok, shot, vista }) {
  const filas = t => (db.T[t] || []).filter(x => x.negocio_id === neg);
  const total = () => { const p = {}; filas('Productos').filter(x => x.tipo === 'producto').forEach(x => { p[x.id] = x.stock; }); filas('ExistSuc').forEach(e => { p[e.productoId] = (p[e.productoId] || 0) + e.stock; }); return p; };
  const boton = (pg, txt) => pg.evaluate(t => { const b = [...PILA[PILA.length - 1].el.querySelectorAll('button')].find(x => x.textContent.includes(t)); if (b) b.click(); return !!b; }, txt);
  const t0 = total();
  // ---- Dueño: Inicio con la tarjeta y envío ----
  await app.evaluate(() => { cerrarHojas(); aplicarTienda(''); }); await app.waitForTimeout(800);
  await vista(app, 'inicio'); await app.waitForTimeout(800);
  ok('Inicio del dueño trae la tarjeta Sucursales', await app.evaluate(() => /Sucursales/.test((document.querySelector('.suc-card') || {}).textContent || '')));
  await app.evaluate(() => ACC.sucEnviar()); await app.waitForTimeout(1200);
  for (const q of ['Pastillas', 'Aceite']) {
    await app.evaluate(q => { const i = document.getElementById('se-q'); i.value = q; i.dispatchEvent(new Event('input')); }, q); await app.waitForTimeout(250);
    await app.evaluate(() => { const b = PILA[PILA.length - 1].el.querySelector('[data-se="add"]'); if (b) b.click(); }); await app.waitForTimeout(200);
  }
  for (let i = 0; i < 3; i++) await app.evaluate(() => { const b = PILA[PILA.length - 1].el.querySelector('[data-se="q"][data-k="1"][data-d="1"]'); if (b) b.click(); });
  await app.waitForTimeout(300);
  const nItems = await app.evaluate(() => PILA[PILA.length - 1].el.querySelectorAll('.qty').length);
  ok('el dueño agrega 2 productos al envío', nItems === 2, nItems);
  await shot(app, '05-enviar');
  ok('envía', await boton(app, 'Enviar')); await app.waitForTimeout(1500);
  const tr = filas('Traslados').slice(-1)[0];
  ok('el envío queda en camino con 5 unidades', tr && tr.estado === 'camino' && JSON.parse(tr.items).reduce((a, x) => a + x.cantidad, 0) === 5, tr);
  // ---- Kevin recibe ----
  await kev.evaluate(() => { cerrarHojas(); S.inicio = null; ir('inicio'); }); await kev.waitForTimeout(1800);
  ok('a Kevin le sale «Te llegó un envío»', await kev.evaluate(() => /Te llegó un envío/.test(document.getElementById('main').textContent)));
  await shot(kev, '06a-kevin-aviso');
  await kev.evaluate(() => { const b = document.querySelector('[data-a="sucRecibir"]'); b.click(); }); await kev.waitForTimeout(1200);
  await kev.evaluate(() => { const b = PILA[PILA.length - 1].el.querySelector('[data-k="1"][data-d="-1"]'); b.click(); }); await kev.waitForTimeout(200);
  await kev.evaluate(() => { document.getElementById('sr-n').value = 'Uno venía dañado'; });
  await shot(kev, '06-recibir');
  ok('Kevin acepta', await boton(kev, 'Aceptar lo recibido')); await kev.waitForTimeout(1500);
  const tr2 = filas('Traslados').find(x => x.id === tr.id);
  ok('queda aceptado en parte con la nota', tr2.estado === 'parcial' && tr2.notaRecibe === 'Uno venía dañado', tr2);
  const t1 = total(); ok('la existencia total no cambia', Object.keys(t0).every(k => Math.abs((t1[k] || 0) - t0[k]) < 0.001));
  // ---- Kevin abona ----
  await kev.evaluate(() => { cerrarHojas(); ACC.sucAbonar(); }); await kev.waitForTimeout(600);
  await kev.evaluate(() => { const h = PILA[PILA.length - 1].el; h.querySelector('#sa-m').value = '100'; h.querySelector('[data-m="Transferencia"]').click(); h.querySelector('#sa-n').value = 'Depósito BAC'; });
  await shot(kev, '07-abonar');
  ok('Kevin envía el abono', await boton(kev, 'Enviar abono')); await kev.waitForTimeout(1500);
  ok('el abono queda por confirmar', (filas('AbonosSuc').slice(-1)[0] || {}).estado === 'pendiente');
  await vista(kev, 'sucursales'); await kev.waitForTimeout(800); await shot(kev, '07b-kevin-cuenta');
  // ---- Dueño confirma ----
  await app.evaluate(() => { cerrarHojas(); S.inicio = null; S.f.sucT = 'res'; ir('sucursales'); }); await app.waitForTimeout(1800);
  ok('el dueño ve el abono por confirmar', await app.evaluate(() => !!document.querySelector('[data-a="sucConfirmar"]')));
  await shot(app, '08-confirmar');
  await app.evaluate(() => document.querySelector('[data-a="sucConfirmar"]').click()); await app.waitForTimeout(1500);
  ok('el abono queda confirmado', (filas('AbonosSuc').slice(-1)[0] || {}).estado === 'confirmado');
  const deuda = JSON.parse(tr2.items).reduce((a, x) => a + x.recibido * x.precio, 0) - 100;
  const cs = (await api('cuentasSuc', {}, tok)).data[0];
  ok('el saldo es lo aceptado menos el abono', Math.abs(cs.saldo - deuda) < 0.01, { s: cs.saldo, deuda });
  // ---- Inventario por local y menú ----
  await app.evaluate(() => { cerrarHojas(); S.f.rtab = 'inventario'; S.f.rgiro = ''; ir('reportes'); }); await app.waitForTimeout(2200);
  ok('el inventario muestra la existencia por local', await app.evaluate(() => document.querySelectorAll('.suc-loc').length > 0));
  await app.evaluate(() => { const x = document.querySelector('.suc-loc'); if (x) window.scrollTo(0, x.getBoundingClientRect().top + scrollY - 200); }); await app.waitForTimeout(300);
  await shot(app, '09-inventario');
  await app.evaluate(() => { window.scrollTo(0, 0); cerrarHojas(); S.inicio = null; ir('inicio'); }); await app.waitForTimeout(1500);
  await app.evaluate(() => ACC.mas()); await app.waitForTimeout(700);
  ok('el menú trae Sucursales', await app.evaluate(() => !!PILA[PILA.length - 1].el.querySelector('[data-v="sucursales"]')));
  await shot(app, '10-menu');
  await app.evaluate(() => cerrarHojas());
  await vista(app, 'inicio'); await app.waitForTimeout(800); await shot(app, '11-dueno-inicio-tarjeta');
}
