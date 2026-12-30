// 1.9.158: Recibo aplicado a una o varias facturas pendientes — servidor, pantalla, comprobante, anulación, contabilidad y ventas sin doble conteo.
// Ejecutar: cd supabase/pruebas && OUT=/ruta TZ=America/Tegucigalpa node ui/100-recibo-facturas.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db, OUT } from './base.mjs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Motos del Valle', nombre: 'Luis', giro: 'repuestos', whatsapp: '99887766', pin: '1234' });
const tok = r.data.token; await api('guardar', { entidad: 'Config', registro: { plazos: 'si', plzCampos: '', telefono: '9988-7766' } }, tok); db.T.Licencias.forEach(l => { l.contab = 'Sí'; });
const pr = async (n, p) => (await api('guardar', { entidad: 'Productos', registro: { nombre: n, categoria: 'Repuestos', precio: p, costo: p / 2, stock: 50, tipo: 'producto', activo: true, tasaIsv: '15' } }, tok)).data.id;
const P = [[await pr('Llanta 90/90-18', 1200), 1200], [await pr('Batería 12V', 950), 950], [await pr('Kit de arrastre', 1450), 1450]];
const cli = async (n, t) => (await api('guardar', { entidad: 'Clientes', registro: { nombre: n, telefono: t } }, tok)).data.id;
const c = await cli('Carlos Mejía', '98765432'), o = await cli('Otra Persona', '98765433'), z = await cli('Sin Deuda', '98765434');
const cred = async (id, k, x = {}) => { const y = await api('venta', Object.assign({ items: [{ productoId: P[k][0], cantidad: 1, precio: P[k][1] }], clienteId: id, metodo: 'Crédito', recibido: 0 }, x), tok); if (!y.ok) console.log(y.error); return y.data.venta; };
const V = [await cred(c, 0), await cred(c, 1), await cred(c, 2)], vo = await cred(o, 0);
const rec = (partes, monto, x = {}) => api('reciboFacturas', Object.assign({ clienteId: c, metodo: 'Efectivo', monto, partes }, x), tok), saldos = async () => { const d = (await api('cuentaCliente', { id: c }, tok)).data; return V.map(v => d.ventas.find(y => y.id === v.id).saldo).join(); };
let x = await rec([], 0); ok('Sin facturas → error', !x.ok, x.error);
x = await rec([{ id: V[0].id, monto: 1300 }], 1300); ok('Más de lo que debe → error', !x.ok && /solo debe/.test(x.error), x.error);
x = await rec([{ id: vo.id, monto: 100 }], 100); ok('Factura de otro cliente → error', !x.ok, x.error);
x = await rec([{ id: V[0].id, monto: 100 }, { id: V[0].id, monto: 100 }], 200); ok('Factura repetida → error', !x.ok && /dos veces/.test(x.error), x.error);
x = await rec([{ id: V[0].id, monto: 100 }], 500); ok('No suma el valor → error', !x.ok && /no suma/.test(x.error), x.error);
ok('Los errores no guardan nada', (await saldos()) === '1200,950,1450' && !db.T.Abonos?.length, await saldos());
const ini0 = (await api('inicio', {}, tok)).data.hoy, caja0 = (await api('caja', {}, tok)).data.k;
x = await rec([{ id: V[2].id, monto: 1000 }, { id: V[1].id, monto: 950 }], 1950); ok('Paga la 3 en parte y la 2 completa (la 1 no se toca)', x.ok && (await saldos()) === '1200,0,450' && x.data.saldo === 1650, x.error || await saldos());
const ini1 = (await api('inicio', {}, tok)).data.hoy, caja1 = (await api('caja', {}, tok)).data.k;
ok('No suma ventas y sí entra a Caja', ini1.ventas === ini0.ventas && ini1.n === ini0.n && caja1.cobros - caja0.cobros === 1950, JSON.stringify([ini0.ventas, ini1.ventas, caja0.cobros, caja1.cobros]));
const cb = (await api('contabilidad', {}, tok)); ok('Contabilidad cuadra', cb.ok && cb.data.asientos.every(a => Math.abs(a.lineas.reduce((t, l) => t + (+l.debe || 0) - (+l.haber || 0), 0)) < 0.01), cb.error);
const an = await api('anularAbono', { id: x.data.abono.id }, tok); ok('Anular: las facturas vuelven a su saldo', an.ok && (await saldos()) === '1200,950,1450', await saldos());
// Pantalla
const pg = await nuevaPagina({ token: tok }); await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500); await pg.texto('Omitir').catch(() => {}); await pg.waitForTimeout(300);
const vp = pg.viewportSize(); await pg.setViewportSize({ width: vp.width, height: 1240 });
const abre = async id => { await pg.evaluate(id => { cerrarHojas(); abrirRecibo(id); }, id); await pg.waitForTimeout(900); }, T = async q => (await pg.locator(q).last().innerText()).replace(/\s+/g, ' '), ck = k => pg.locator('.rb-f input[type=checkbox]').nth(k), mt = async () => (await pg.locator('.rb-m').evaluateAll(l => l.map(i => i.value))).join();
await abre(c); ok('Salen las 3 facturas y ninguna marcada', await pg.locator('.rb-f').count() === 3 && await pg.locator('.rb-f.on').count() === 0 && !(await pg.locator('#rb-con').isVisible()));
await ck(1).click(); await ck(2).click(); ok('Sin escribir valor: propone lo que deben (2,400)', await pg.inputValue('#rb-val') === '2400' && await mt() === '950.00,1450.00', await mt());
await ck(1).click(); await ck(2).click(); await pg.fill('#rb-val', '1500'); await ck(0).click(); await ck(1).click();
ok('Reparte 1,500: 1,200 y 300', await mt() === '1200.00,300.00' && /queda pagada/.test(await T('.rb-fs')) && /queda debiendo L 650\.00/.test(await T('.rb-fs')) && /nuevo saldo L 2,100\.00/.test(await T('#rb-tot-l')), await mt());
await pg.locator('.rb-m').first().fill('800'); await pg.waitForTimeout(150); ok('Cambiar una a mano ajusta la otra (800 y 700)', await mt() === '800,700.00', await mt());
await pg.locator('.rb-m').nth(1).fill('100'); await pg.waitForTimeout(150); ok('Si no suma, avisa cuánto falta', /Faltan L 600\.00 por aplicar/.test(await T('#rb-fa')), await T('#rb-fa'));
await pg.locator('button', { hasText: 'Guardar recibo' }).last().click(); await pg.waitForTimeout(500); ok('Y no deja guardar', await pg.locator('#rb-val').count() === 1);
await abre(c); await pg.fill('#rb-val', '1500'); await ck(0).click(); await ck(1).click(); await pg.evaluate(() => document.activeElement.blur()); await pg.waitForTimeout(7000); await pg.screenshot({ path: OUT + '/100-recibo.png' });
await pg.locator('button', { hasText: 'Guardar recibo' }).last().click(); await pg.waitForTimeout(1500); let t = await T('body');
ok('Confirmación con el detalle', /¡Recibo registrado!/.test(t) && /Factura V-00001 Pagada/.test(t) && /Queda debiendo L 650\.00/.test(t)); ok('Servidor: 0, 650, 1450', (await saldos()) === '0,650,1450', await saldos());
await pg.evaluate(id => { cerrarHojas(); ACC.verCliente({ dataset: { id } }); }, c); await pg.waitForTimeout(1500); ok('Historial del cliente: «Recibo · Efectivo»', /Recibo · Efectivo/.test(await T('body')));
const h = await pg.evaluate(id => { const c = byId(S.clientes, id), a = S.cuentaAbonos.find(y => !y.anulado), e = document.createElement('div'); e.id = 'pr'; e.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:99999;padding:20px'; e.innerHTML = reciboHTML('abono', { a, c, antes: 3600 }); document.body.append(e); window.print = () => {}; papelAct = '80'; imprimirVentana = (v, d) => { window.__t = ticketHTML(v, d); }; impModo = () => 'ventana'; impRecFac(a, c); return [e.innerText.replace(/\s+/g, ' '), String(window.__t).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')]; }, c);
ok('Comprobante: Recibo, facturas y saldos', /Recibo/.test(h[0]) && !/abono/i.test(h[0]) && /Factura V-00002 Queda debiendo L 650\.00 L 300\.00/.test(h[0]) && /Total recibido L 1,500\.00/.test(h[0]), h[0]);
ok('Impreso: una línea por factura', /Factura V-00001 · pagada/.test(h[1]) && /TOTAL L 1,500\.00/.test(h[1]), h[1]);
await pg.locator('#pr .rc').screenshot({ path: OUT + '/100-comprobante.png' }); await pg.evaluate(() => document.querySelector('#pr').remove());
// Otro ingreso y clientes sin deuda: como antes
await abre(c); await pg.locator('[data-rbt=""]').click(); await pg.waitForTimeout(200); ok('«Otro ingreso»: concepto y descuento como antes', await pg.locator('#rb-con').isVisible() && await pg.locator('#rb-dp').isVisible() && await pg.locator('#rb-disp').count() === 1 && await pg.locator('.rb-f').count() === 0);
await pg.fill('#rb-val', '200'); await pg.fill('#rb-con', 'Servicio'); await pg.locator('button', { hasText: 'Guardar recibo' }).last().click(); await pg.waitForTimeout(1300); ok('«Otro ingreso» guarda un recibo normal y no toca las facturas', (await saldos()) === '0,650,1450' && db.T.Ventas.some(v => v.recibo === 'si' && v.total === 200));
await abre(''); await pg.fill('#rb-con', 'Mano de obra'); await pg.clic('.cli-sel', 400); await pg.fill('#pk-q', 'Carlos'); await pg.waitForTimeout(250); await pg.locator('.pk-i[data-id]:not([data-id=""])').first().click(); await pg.waitForTimeout(900); ok('Con concepto ya escrito, al elegir al cliente se queda en «Otro ingreso»', await pg.locator('#rb-con').isVisible() && await pg.locator('[data-rbt="1"]').count() === 1);
await abre(z); ok('Cliente sin deuda: recibo de siempre', await pg.locator('#rb-fac').isHidden() && await pg.locator('#rb-con').isVisible());
await abre(''); ok('Sin cliente: recibo de siempre', await pg.locator('#rb-con').isVisible());
// Venta a plazos dentro de un recibo
{ const hoyS = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10); const y = await cred(o, 2, { plazo: { tasa: 3, meses: 5, primer: hoyS, prod: {} } }); const s0 = y.saldo; const w = await api('reciboFacturas', { clienteId: o, metodo: 'Efectivo', monto: 1300, partes: [{ id: vo.id, monto: 1200 }, { id: y.id, monto: 100 }] }, tok); const d = (await api('cuentaCliente', { id: o }, tok)).data; ok('Mezcla factura normal y venta a plazos', w.ok && Math.abs(d.ventas.find(q => q.id === y.id).saldo - (s0 - 100)) < 0.01, w.error);
  await pg.evaluate(id => { cerrarHojas(); ACC.verCliente({ dataset: { id } }); }, o); await pg.waitForTimeout(1300); ok('Ficha a plazos muestra el pago', /Abono L 100\.00/.test(await T('body'))); }
await cerrar();
