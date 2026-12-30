// 1.9.117: Recibo — ingreso sin productos (sin ISV ni costo). Si queda «disponible para una factura», se usa después
// para pagar una factura del mismo cliente: la factura cuenta completa y el recibo deja de contar por lo usado.
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas TZ=America/Tegucigalpa node ui/70-recibo.mjs [servidor]
import { nuevaPagina, ok, cerrar, esperar, api, db, OUT } from './base.mjs';
const soloServidor = process.argv.includes('servidor');
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Uniformes Ana', nombre: 'Rosa', giro: 'variedades', whatsapp: '99112233', pin: '1234' });
const tok = r.data.token;
await api('guardar', { entidad: 'Config', registro: { isv: '0.15' } }, tok); // desde dic-2026 los negocios nuevos arrancan con «No cobro ISV»: esta prueba usa ISV 15 %
const prod = (await api('guardar', { entidad: 'Productos', registro: { nombre: 'Uniforme escolar', categoria: 'Uniformes', precio: 1540, costo: 900, stock: 20, tipo: 'producto', activo: true } }, tok)).data;
const prod2 = (await api('guardar', { entidad: 'Productos', registro: { nombre: 'Camisa blanca', categoria: 'Uniformes', precio: 600, costo: 350, stock: 20, tipo: 'producto', activo: true } }, tok)).data;
const ana = (await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Ana Martínez', telefono: '98765432' } }, tok)).data.id;
const luis = (await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Luis Paz', telefono: '97654321' } }, tok)).data.id;
const linea = (v, c) => ({ productoId: '', descripcion: c || 'Recibo', cantidad: 1, precio: v });
const venta = (d) => api('venta', Object.assign({ metodo: 'Efectivo', descuento: 0 }, d), tok);
const ventaDe = async id => (await api('cuentaCliente', { id: ana }, tok)).data.ventas.find(x => x.id === id);
const cajaHoy = async () => (await api('caja', {}, tok)).data.k;

// ---------- Crear recibos ----------
const rc1 = await venta({ items: [linea(1000, 'Abono a encargo de uniforme')], clienteId: ana, recibo: 'disp' });
ok('Recibo: se guarda', rc1.ok, rc1.error);
const v1 = rc1.data && rc1.data.venta;
ok('Recibo: sin ISV ni costo, total 1,000', v1 && v1.isv === 0 && v1.costo === 0 && v1.total === 1000, v1 && [v1.isv, v1.costo, v1.total]);
ok('Recibo: queda marcado «disp»', v1 && v1.recibo === 'disp' && Number(v1.usado) === 0);
const cajaAntes = await cajaHoy();
let e = await venta({ items: [{ productoId: prod.id, descripcion: prod.nombre, cantidad: 1, precio: 1540 }], clienteId: ana, recibo: 'si' });
ok('Recibo con producto del inventario → error', !e.ok && /solo el valor y el concepto/.test(e.error), e.error);
e = await venta({ items: [linea(100), linea(200)], clienteId: ana, recibo: 'si' });
ok('Recibo con 2 líneas → error', !e.ok && /solo el valor y el concepto/.test(e.error), e.error);
e = await venta({ items: [linea(100)], recibo: 'disp' });
ok('Recibo disponible sin cliente → error', !e.ok && /cliente/.test(e.error), e.error);
const rcSi = (await venta({ items: [linea(300, 'Arreglo de ruedo')], clienteId: ana, recibo: 'si' })).data.venta;
const rcAnul = (await venta({ items: [linea(400)], clienteId: ana, recibo: 'disp' })).data.venta;
await api('anularVenta', { id: rcAnul.id, motivo: 'prueba' }, tok);
const rcDebe = (await venta({ items: [linea(500)], clienteId: ana, recibo: 'disp', metodo: 'Crédito', recibido: 0 })).data.venta;
ok('Recibo «queda debiendo»: saldo 500', rcDebe && rcDebe.saldo === 500);
let rd = await api('recibosCliente', { clienteId: ana }, tok);
ok('recibosCliente: solo el disponible pagado (no «si», anulado ni debiendo)', rd.ok && rd.data.length === 1 && rd.data[0].id === v1.id && rd.data[0].disp === 1000 && rd.data[0].concepto === 'Abono a encargo de uniforme', JSON.stringify(rd.data || rd.error));

// ---------- Usar un recibo al cobrar una factura ----------
e = await venta({ items: [{ productoId: prod.id, descripcion: prod.nombre, cantidad: 1, precio: 1540 }], clienteId: ana, usarRecibos: [{ id: v1.id, monto: 1200 }] });
ok('Usar más del disponible → error y nada guardado', !e.ok && /disponible/.test(e.error) && Number((await ventaDe(v1.id)).usado) === 0, e.error);
e = await venta({ items: [{ productoId: prod.id, descripcion: prod.nombre, cantidad: 1, precio: 1540 }], clienteId: luis, usarRecibos: [{ id: v1.id, monto: 1000 }] });
ok('Usar recibo de otro cliente → error', !e.ok && /otro cliente|no es de/.test(e.error), e.error);
e = await venta({ items: [{ productoId: prod.id, descripcion: prod.nombre, cantidad: 1, precio: 1540 }], clienteId: ana, usarRecibos: [{ id: rcSi.id, monto: 300 }] });
ok('Usar recibo no disponible → error', !e.ok && /disponible/.test(e.error), e.error);
const fac = await venta({ items: [{ productoId: prod.id, descripcion: prod.nombre, cantidad: 1, precio: 1540 }], clienteId: ana, usarRecibos: [{ id: v1.id, monto: 1000 }] });
ok('Factura con recibo: se guarda', fac.ok, fac.error);
const f1 = fac.data && fac.data.venta;
ok('Factura: total 1,540 con ISV, anticipo 1,000, recibido 540', f1 && f1.total === 1540 && f1.isv > 0 && f1.anticipo === 1000 && f1.recibido === 540 && f1.cambio === 0, f1 && [f1.total, f1.isv, f1.anticipo, f1.recibido]);
ok('Factura: pagoRec con el recibo', f1 && JSON.parse(f1.pagoRec || '[]').some(x => x.id === v1.id && x.m === 1000 && x.n === v1.numero));
ok('Recibo: usado 1,000 y ya no sale disponible', Number((await ventaDe(v1.id)).usado) === 1000 && (await api('recibosCliente', { clienteId: ana }, tok)).data.length === 0);
const cajaDesp = await cajaHoy();
ok('Caja: la factura solo suma lo que faltaba (540)', r2(cajaDesp.ventas - cajaAntes.ventas) === 1540 - 1000 + 300 + 0, [cajaAntes.ventas, cajaDesp.ventas]);
e = await api('anularVenta', { id: v1.id, motivo: 'x' }, tok);
ok('Anular recibo usado → error', !e.ok && new RegExp('ya se usó en la factura ' + f1.numero).test(e.error), e.error);
e = await api('editarVenta', { id: v1.id, motivo: 'x', items: [linea(900)], clienteId: ana, metodo: 'Efectivo' }, tok);
ok('Editar un recibo → error', !e.ok && /no se editan/.test(e.error), e.error);
e = await api('reciboDisp', { id: v1.id, disp: false }, tok);
ok('reciboDisp con lo usado → error', !e.ok && /ya se usó/.test(e.error), e.error);
const an = await api('anularVenta', { id: f1.id, motivo: 'prueba' }, tok);
ok('Anular la factura: el recibo vuelve a estar disponible', an.ok && Number((await ventaDe(v1.id)).usado) === 0 && (await api('recibosCliente', { clienteId: ana }, tok)).data[0].disp === 1000, an.error);
// Factura menor que el recibo: el sobrante queda
const f2 = (await venta({ items: [{ productoId: prod2.id, descripcion: prod2.nombre, cantidad: 1, precio: 600 }], clienteId: ana, usarRecibos: [{ id: v1.id, monto: 600 }] })).data.venta;
ok('Factura de 600 con recibo de 1,000: anticipo 600, nada por pagar', f2 && f2.anticipo === 600 && f2.recibido === 0 && f2.cambio === 0, f2 && [f2.anticipo, f2.recibido, f2.cambio]);
rd = (await api('recibosCliente', { clienteId: ana }, tok)).data;
ok('Quedan 400 disponibles del recibo', rd.length === 1 && rd[0].disp === 400, JSON.stringify(rd));
// Marcar / desmarcar disponible
let dd = await api('reciboDisp', { id: rcSi.id, disp: true }, tok);
ok('reciboDisp: «si» → «disp»', dd.ok && dd.data.recibo === 'disp', dd.error);
dd = await api('reciboDisp', { id: rcSi.id, disp: false }, tok);
ok('reciboDisp: «disp» → «si»', dd.ok && dd.data.recibo === 'si', dd.error);
e = await api('reciboDisp', { id: f2.id, disp: true }, tok);
ok('reciboDisp de una venta normal → error', !e.ok, e.error);

// ---------- Reportes: cada recibo cuenta total − usado (la factura cuenta completa) ----------
// Quedan: recibo 1,000 (usado 600), recibo 300, recibo 500 a crédito y la factura de 600 (ISV incluido, costo 350)
const hoyS = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Tegucigalpa' });
const rep = (await api('reporte', { desde: hoyS, hasta: hoyS }, tok)).data;
const isvF = f2.isv, ganEsp = r2(400 + 300 + 500 + (600 - isvF - 350));
ok('Reporte: ventas 1,800 (no 2,400)', r2(rep.kpi.ventas) === 1800, rep.kpi.ventas);
ok('Reporte: ganancia bruta = recibos netos + factura', r2(rep.kpi.bruta) === ganEsp, [rep.kpi.bruta, ganEsp]);
const ini = (await api('inicio', {}, tok)).data;
ok('Inicio: ventas de hoy 1,800', r2(ini.hoy.ventas) === 1800, ini.hoy.ventas);
ok('Inicio: ganancia de hoy igual al reporte', r2(ini.hoy.ganancia) === ganEsp, ini.hoy.ganancia);
const cc = (await api('cuentaCliente', { id: ana }, tok)).data;
ok('Ficha del cliente: «ha comprado» sin contar doble', r2(cc.totalComprado) === 1800, cc.totalComprado);
// Contabilidad: el recibo entra como venta sin ISV; en la factura, la parte pagada con recibo se debita a Ventas (no a Cuentas por cobrar)
await db.aplicar({ props: { PANEL_CLAVE: 'clave-vic' } });
const pt = (await api('panelLogin', { clave: 'clave-vic' }, undefined, { ip: '10.0.0.9' })).data.token;
const lic = (await api('panelResumen', {}, undefined, { panel: pt })).data.negocios.find(x => x.negocio === 'Uniformes Ana');
await api('panelAccion', { id: lic.id, accion: 'contab' }, undefined, { panel: pt });
const cb = await api('contabilidad', { desde: hoyS.slice(0, 8) + '01', hasta: hoyS }, tok);
const asR = cb.ok && cb.data.asientos.find(a => a.id === 'D' + v1.id), asF = cb.ok && cb.data.asientos.find(a => a.id === 'D' + f2.id);
const cta = n => (cb.data.config && cb.data.config.mapeo && cb.data.config.mapeo[n]) || '';
ok('Contabilidad: recibo sin ISV (solo Caja contra Ventas 1,000)', asR && !asR.lineas.some(l => /ISV/.test(l.detalle || l.desc || '')) && asR.lineas.some(l => l.haber === 1000), cb.error || (asR && JSON.stringify(asR.lineas)));
ok('Contabilidad: factura debita Ventas por el recibo usado (600) y no a Cuentas por cobrar', asF && asF.lineas.some(l => l.debe === 600 && /[Rr]ecibo/.test(l.detalle || l.desc || '')) && !asF.lineas.some(l => /Anticipo aplicado/.test(l.detalle || l.desc || '')), asF && JSON.stringify(asF.lineas));

// Con facturación SAR: el recibo no gasta número de factura
{ const t2 = (await api('registrar', { ciudad: 'Tegucigalpa', negocio: 'Papelería SAR', nombre: 'Mario', giro: 'variedades', whatsapp: '99445566', pin: '1234' })).data.token;
  const gs = await api('guardarSAR', { registro: { activo: true, razon: 'Papelería SAR', rtn: '08011999123456', direccion: 'Col. Kennedy, Tegucigalpa', cai: 'ABC123-DEF456-789012-345678-901234-56', est: '000', punto: '001', desde: '1', hasta: '500', limite: '2030-12-31' } }, t2);
  ok('SAR activado para la prueba', gs.ok, gs.error);
  const rs = await api('venta', { items: [linea(250, 'Servicio de copias')], metodo: 'Efectivo', recibo: 'si' }, t2);
  const vs = await api('venta', { items: [linea(100, 'Copias')], metodo: 'Efectivo' }, t2);
  ok('SAR: el recibo no lleva factura y la venta normal sí (la primera del rango)', rs.ok && rs.data.venta.factura === '' && vs.ok && /0{7}1$/.test(vs.data.venta.factura), [rs.error || rs.data.venta.factura, vs.error || vs.data.venta.factura]); }

function r2(n) { return Math.round(n * 100) / 100; }
if (soloServidor) { await cerrar(); process.exit(0); }

// ================= Pantalla =================
const pg = await nuevaPagina({ token: tok });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500); await pg.texto('Omitir').catch(() => {});
const qa = await pg.locator('.qa button').allInnerTexts();
ok('Inicio: botón «Recibo» después de Vender (5 botones)', qa.length === 5 && /Recibo/.test(qa[1]), qa.join('|'));
await pg.cap('inicio-recibo');
await pg.accion('recibo'); await pg.waitForTimeout(500);
ok('Recibo: se abre la hoja «Recibo»', /^Recibo/.test(await pg.hojaTxt()) && (await pg.locator('#rb-val').count()) === 1);
ok('Recibo: sin cliente no aparece la casilla «disponible»', (await pg.locator('#rb-disp').count()) === 0);
await pg.fill('#rb-val', '850'); await pg.fill('#rb-con', 'Reparación de celular'); await pg.waitForTimeout(200);
ok('Recibo: total sin ISV en vivo', /850\.00/.test(await pg.locator('#rb-tot').innerText()) && /Sin ISV/.test(await pg.locator('.rb-tot').innerText()));
await pg.fill('#rb-dp', '10'); await pg.locator('#rb-dp').dispatchEvent('input'); await pg.waitForTimeout(200);
ok('Recibo: descuento 10 % = L 85 y total L 765', (await pg.inputValue('#rb-dl')) === '85.00' && /765\.00/.test(await pg.locator('#rb-tot').innerText()), await pg.inputValue('#rb-dl'));
await pg.fill('#rb-dp', ''); await pg.locator('#rb-dp').dispatchEvent('input'); await pg.fill('#rb-dl', ''); await pg.locator('#rb-dl').dispatchEvent('input');
ok('Recibo: campo Cliente compacto «Consumidor final · toca para buscar»', (await pg.locator('.cli-sel').count()) === 1 && /Consumidor final/.test(await pg.locator('.cli-sel').innerText()));
await pg.clic('.cli-sel', 400);
ok('Elegir cliente: buscador y filas compactas (Consumidor final + clientes)', (await pg.locator('#pk-q').count()) === 1 && (await pg.locator('.pk-i').count()) === 3, await pg.locator('.pk-i').count());
await pg.fill('#pk-q', '9876'); await pg.waitForTimeout(250);
ok('Elegir cliente: busca por teléfono (sin ofrecer «Usar 9876 sin guardarlo»)', (await pg.locator('.pk-i.libre').count()) === 0 && (await pg.locator('.pk-i[data-id]:not([data-id=""])').count()) === 1 && /Ana Martínez/.test(await pg.locator('.pk-i[data-id]:not([data-id=""])').innerText()));
await pg.cap('elegir-cliente');
await pg.locator('.pk-i[data-id]:not([data-id=""])').first().click(); await pg.waitForTimeout(400);
ok('Recibo: el campo muestra a Ana', /Ana Martínez/.test(await pg.locator('.cli-sel').innerText()));
ok('Recibo: con cliente aparece la casilla, desmarcada', (await pg.locator('#rb-disp').count()) === 1 && !(await pg.locator('#rb-disp').isChecked()));
await pg.cap('recibo-pagado');
await pg.locator('#rb-disp').check(); await pg.clic('[data-a=rbMet][data-m="Transferencia"]'); await pg.waitForTimeout(200);
await pg.locator('button', { hasText: 'Guardar recibo' }).last().click(); await pg.waitForTimeout(1500);
let lt = (await pg.locator('.sheet').last().innerText()).replace(/\s+/g, ' ');
ok('Recibo guardado: «¡Recibo registrado!» por L 850', /Recibo registrado/.test(lt) && /850\.00/.test(lt), lt.slice(0, 200));
const rv = await pg.evaluate(() => S.ultVenta && S.ultVenta.v);
ok('Recibo guardado en el servidor: disp, transferencia, sin ISV', rv && rv.recibo === 'disp' && rv.metodo === 'Transferencia' && rv.isv === 0 && rv.total === 850, JSON.stringify(rv && [rv.recibo, rv.metodo, rv.isv, rv.total]));
const htmlR = await pg.evaluate(() => reciboHTML('venta', S.ultVenta));
ok('Comprobante: título «Recibo», concepto y sin fila de ISV', /<b>Recibo<\/b>/.test(htmlR) && /Reparación de celular/.test(htmlR) && !/<span>ISV<\/span>/.test(htmlR));
await pg.cap('recibo-listo');
await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
// Queda debiendo sin cliente → error
await pg.accion('recibo'); await pg.waitForTimeout(400);
await pg.clic('[data-a=rbModo][data-m="debe"]'); await pg.fill('#rb-val', '300');
await pg.locator('button', { hasText: 'Guardar recibo' }).last().click(); await pg.waitForTimeout(700);
ok('Queda debiendo sin cliente → pide el cliente', /elige el cliente/i.test(await pg.locator('body').innerText()));
await pg.cap('recibo-debe');
await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
// Desde la ficha del cliente
await pg.evaluate(id => ACC.verCliente({ dataset: { id } }), ana); await pg.waitForTimeout(1500);
ok('Ficha del cliente: botón «Recibo»', (await pg.locator('[data-a=reciboCli]').count()) === 1);
await pg.accion('reciboCli'); await pg.waitForTimeout(500);
ok('Desde la ficha: el recibo ya trae al cliente', /Ana Martínez/.test(await pg.locator('.cli-sel').last().innerText()) && (await pg.locator('#rb-disp').count()) + (await pg.locator('.rb-f').count()) >= 1); // 1.9.158: si debe, abre en «Pagar facturas»
await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
// Detalle del recibo: marcar / desmarcar disponible
await pg.evaluate(v => detalleVenta(Object.assign({}, v, { detalle: [] })), rv); await pg.waitForTimeout(600);
ok('Detalle del recibo: casilla «Queda disponible» marcada', (await pg.locator('#rbd-disp').count()) === 1 && await pg.locator('#rbd-disp').isChecked());
await pg.locator('#rbd-disp').uncheck(); await pg.waitForTimeout(1000);
ok('Detalle: al desmarcar queda «si» en el servidor', (await api('cuentaCliente', { id: ana }, tok)).data.ventas.find(x => x.id === rv.id).recibo === 'si');
await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
// Sin señal: el recibo queda en la cola y al volver llega con su marca
await pg.evaluate(() => { S.sinRed = true; });
await pg.accion('recibo'); await pg.waitForTimeout(400);
await pg.fill('#rb-val', '120'); await pg.fill('#rb-con', 'Recibo sin señal');
await pg.locator('button', { hasText: 'Guardar recibo' }).last().click(); await pg.waitForTimeout(1000);
ok('Sin señal: queda guardado en el teléfono', /Sin conexión/.test(await pg.locator('.sheet').last().innerText()) && (await pg.evaluate(() => colaV().length)) === 1);
await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
await pg.evaluate(async () => { S.sinRed = false; await colaEnviar(true); }); await pg.waitForTimeout(2000);
const vsr = db.T.Ventas.find(x => x.total === 120);
ok('Al volver la señal: llega al servidor como recibo sin ISV', vsr && vsr.recibo === 'si' && vsr.isv === 0, JSON.stringify(vsr || null));

// ---------- Usar recibos al cobrar ----------
const rc3 = (await venta({ items: [linea(1000, 'Abono a encargo de uniforme')], clienteId: ana, recibo: 'disp' })).data.venta;
await pg.evaluate(() => { cerrarHojas(); S.ticket = { items: [], clienteId: '', pedidoId: '', descuento: 0 }; guardarTicket(); });
await pg.ir('vender'); await pg.evaluate(id => document.querySelector(`[data-a="vadd"][data-id="${id}"]`).click(), prod.id); await pg.waitForTimeout(400);
await pg.accion('abrirCobro'); await pg.waitForTimeout(500);
ok('Cobro: campo Cliente compacto y sin botón +', (await pg.locator('#cb .cli-sel').count()) === 1 && (await pg.locator('#cb [data-a=nuevoClienteRapido]').count()) === 0);
await pg.clic('#cb .cli-sel', 400); await pg.fill('#pk-q', 'Pedro'); await pg.waitForTimeout(250);
ok('Cobro: nombre que no existe → «Usar «Pedro» sin guardarlo»', /Usar «Pedro» sin guardarlo/.test(await pg.locator('.pk-i.libre').innerText().catch(() => '')));
await pg.locator('.pk-i.libre').click(); await pg.waitForTimeout(400);
ok('Cobro: queda el nombre sin guardar', (await pg.evaluate(() => S.ticket.clienteNombre)) === 'Pedro' && /Pedro/.test(await pg.locator('#cb .cli-sel').innerText()));
await pg.elegirCliente('Luis');
ok('Cobro: cliente sin recibos → no sale el cuadro', (await pg.locator('.rb-recs').count()) === 0);
await pg.elegirCliente('Ana'); await pg.waitForTimeout(500);
// Cambiar de cliente rápido mientras llegan los recibos del anterior: deben quedar los del cliente elegido
await pg.evaluate(() => { const a0 = api; window.__apiOrig = a0; api = async (ac, d, q) => { if (ac === 'recibosCliente') { (window.__rc = window.__rc || []).push(d.clienteId + '@' + (Date.now() % 100000)); await new Promise(r => setTimeout(r, 900)); } return a0(ac, d, q); }; });
await pg.clic('#cb .cli-sel', 300); await pg.fill('#pk-q', 'Luis'); await pg.waitForTimeout(150); await pg.locator('.pk-i[data-id]:not([data-id=""])').first().click(); await pg.waitForTimeout(100);
await pg.clic('#cb .cli-sel', 300); await pg.fill('#pk-q', 'Ana'); await pg.waitForTimeout(150); await pg.locator('.pk-i[data-id]:not([data-id=""])').first().click();
await pg.waitForTimeout(2500);
ok('Cambio rápido de cliente: salen los recibos del último elegido', await pg.evaluate(() => S.ticket.recCli === S.ticket.clienteId) && /Recibos de Ana/.test(await pg.locator('#cb').innerText()) && (await pg.locator('#cb .rb-rec').count()) === 2, JSON.stringify(await pg.evaluate(() => [window.__rc, S.ticket.clienteId, S.ticket.recCli])));
await pg.evaluate(() => { api = window.__apiOrig; });
ok('Cobro: sale «Recibos de Ana» con sus 2 recibos', (await pg.locator('.rb-recs').count()) === 1 && /Recibos de Ana/.test(await pg.locator('.rb-recs').innerText()) && (await pg.locator('.rb-rec').count()) === 2, await pg.locator('.rb-recs').innerText().catch(() => ''));
await pg.locator(`.rb-rec[data-id="${rc3.id}"]`).click(); await pg.waitForTimeout(500);
let cbt = (await pg.locator('#cb').innerText()).replace(/\s+/g, ' ');
ok('Cobro: «Recibo ' + rc3.numero + ' − L 1,000.00» y «Falta por pagar L 540.00»', new RegExp('Recibo ' + rc3.numero + ' − L 1,000\\.00').test(cbt) && /Falta por pagar L 540\.00/.test(cbt), cbt.slice(cbt.indexOf('Total'), cbt.indexOf('Total') + 160));
ok('Cobro: botón «Cobrar L 540.00»', (await pg.locator('button', { hasText: 'Cobrar L 540.00' }).count()) === 1);
await pg.cap('cobro-con-recibo');
// Cambiar de cliente limpia la selección
await pg.elegirCliente('Luis'); await pg.waitForTimeout(300);
ok('Cobro: al cambiar de cliente se quitan los recibos', (await pg.locator('button', { hasText: 'Cobrar L 1,540.00' }).count()) === 1 && (await pg.evaluate(() => Object.keys(S.ticket.usarRec || {}).length)) === 0);
await pg.elegirCliente('Ana'); await pg.waitForTimeout(500);
await pg.locator(`.rb-rec[data-id="${rc3.id}"]`).click(); await pg.waitForTimeout(400);
// Sin señal con un recibo marcado → aviso
await pg.evaluate(() => { S.sinRed = true; }); await pg.locator('button', { hasText: 'Cobrar L 540.00' }).click(); await pg.waitForTimeout(700);
ok('Sin señal con recibo → «Para usar un recibo necesitas internet»', /necesitas internet/.test(await pg.locator('body').innerText()) && (await pg.evaluate(() => colaV().length)) === 0);
await pg.evaluate(() => { S.sinRed = false; });
await pg.locator('button', { hasText: 'Cobrar L 540.00' }).click(); await pg.waitForTimeout(1800);
const fv = await pg.evaluate(() => S.ultVenta && S.ultVenta.v);
ok('Factura cobrada: anticipo 1,000 del recibo y recibido 540', fv && fv.anticipo === 1000 && fv.recibido === 540 && JSON.parse(fv.pagoRec || '[]')[0].id === rc3.id, JSON.stringify(fv && [fv.anticipo, fv.recibido, fv.pagoRec]));
ok('Pantalla final: «Recibo ' + rc3.numero + ' · cobrado hoy»', new RegExp('Recibo ' + rc3.numero + ' · cobrado hoy').test(await pg.locator('.sheet').last().innerText()));
await pg.cap('factura-con-recibo');
const ccF = (await api('cuentaCliente', { id: ana }, tok)).data.ventas.find(x => x.id === rc3.id);
ok('El recibo quedó usado 1,000', Number(ccF.usado) === 1000);
// Factura menor que lo disponible: se usa solo lo necesario
await pg.evaluate(() => cerrarHojas());
await pg.ir('vender'); await pg.evaluate(id => document.querySelector(`[data-a="vadd"][data-id="${id}"]`).click(), prod2.id); await pg.waitForTimeout(400);
await pg.accion('abrirCobro'); await pg.waitForTimeout(400);
await pg.elegirCliente('Ana'); await pg.waitForTimeout(500);
await pg.locator('.rb-rec').first().click(); await pg.waitForTimeout(400);
cbt = (await pg.locator('#cb').innerText()).replace(/\s+/g, ' ');
ok('Factura de 600 con recibo de 400 disponibles: falta 200', /Falta por pagar L 200\.00/.test(cbt), cbt.slice(cbt.indexOf('Total'), cbt.indexOf('Total') + 160));
// Al volver a abrir el cobro, los recibos se piden de nuevo (otro teléfono pudo usarlos mientras tanto)
await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
const otro = await venta({ items: [{ productoId: prod2.id, descripcion: prod2.nombre, cantidad: 1, precio: 600 }], clienteId: ana, usarRecibos: [{ id: v1.id, monto: 400 }] });
ok('Otro teléfono usó los 400 del recibo', otro.ok, otro.error);
await pg.accion('abrirCobro'); await pg.waitForTimeout(1200);
ok('Cobro reabierto: ya no ofrece el recibo usado y cobra L 600', (await pg.locator('.rb-recs').count()) === 0 && (await pg.locator('button', { hasText: 'Cobrar L 600.00' }).count()) === 1, (await pg.locator('#cb').innerText()).replace(/\s+/g, ' ').slice(0, 300));
// Pantalla «Nueva factura»: la misma lista compacta
await pg.evaluate(() => cerrarHojas()); await pg.evaluate(() => { if (typeof abrirFactura === 'function') abrirFactura(); }); await pg.waitForTimeout(700);
await pg.evaluate(() => ACC.fxCliente()); await pg.waitForTimeout(500);
ok('Nueva factura: «Cliente de la factura» con filas compactas', (await pg.locator('.pk-i').count()) >= 3 && (await pg.locator('#fxc-l .li').count()) === 0);
await cerrar();
