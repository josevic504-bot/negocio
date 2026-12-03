// 1.9.115: Ventas a plazos — DNI y datos del cliente, prima + interés fijo mensual sobre el precio completo + meses,
// datos del producto (serie/VIN, motor), plan de cuotas capital/interés, contrato, saldo con intereses, abono y validaciones.
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas TZ=America/Tegucigalpa node ui/68-plazos.mjs
import { nuevaPagina, ok, cerrar, esperar, api, OUT } from './base.mjs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Motos del Valle', nombre: 'Luis', giro: 'repuestos', whatsapp: '99887766', pin: '1234' });
const tok = r.data.token;
await api('guardar', { entidad: 'Config', registro: { rtn: '05019000123456', direccion: 'Barrio Guamilito, San Pedro Sula', telefono: '9988-7766' } }, tok);
await api('guardar', { entidad: 'Productos', registro: { nombre: 'Honda XR 150', categoria: 'Motos', precio: 45000, costo: 38000, stock: 5, tipo: 'producto', activo: true, tasaIsv: '15' } }, tok);
const cliId = (await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Carlos Mejía', telefono: '98765432', direccion: 'Col. Rivera Hernández, SPS' } }, tok)).data.id;
const pg = await nuevaPagina({ token: tok });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500); await pg.texto('Omitir').catch(() => {});
// Sin la función, no aparece nada nuevo
ok('Sin activar: no hay DNI en el cliente', await pg.evaluate(() => { formCliente(); const x = !!document.querySelector('#cf-dni'); cerrarHojas(); return !x; }));
// Activar la función y la mora desde Ajustes (como lo hace el dueño)
await api('guardar', { entidad: 'Config', registro: { plazos: 'si' } }, tok);
await pg.evaluate(async () => { S.config = await api('config', {}, true).catch(() => S.config); });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(500); await pg.texto('Omitir').catch(() => {}); await pg.waitForTimeout(300);
await pg.ir('ajustes'); await pg.waitForTimeout(500);
ok('Ajustes: aparece «Ventas a plazos»', (await pg.locator('#aj-plazos').count()) === 1);
await pg.locator('#aj-plazos select[data-k="plzMora"]').selectOption('si');
await pg.locator('#aj-plazos input[data-k="plzMoraMonto"]').fill('100'); await pg.locator('#aj-plazos input[data-k="plzMoraGracia"]').fill('5');
await pg.locator('#aj-plazos textarea[data-k="plzClausulas"]').fill('La motocicleta queda a nombre del vendedor hasta el pago de la última cuota.');
await pg.locator('#aj-plazos [data-a="guardarAj"]').click(); await pg.waitForTimeout(1200);
ok('Ajustes: mora y cláusula guardadas', await pg.evaluate(() => S.config.plzMora === 'si' && S.config.plzMoraMonto === '100' && /última cuota/.test(S.config.plzClausulas) && S.config.plzCampos.includes('serie')));
// Ficha del cliente: DNI y datos para plazos
await pg.evaluate(id => formCliente(byId(S.clientes, id)), cliId); await pg.waitForTimeout(500);
ok('Cliente: campos DNI y «Para ventas a plazos»', (await pg.locator('#cf-dni').count()) === 1 && (await pg.locator('#cf-tr').count()) === 1);
await pg.fill('#cf-dni', '0501199001'); await pg.locator('button', { hasText: /^Guardar$/ }).last().click(); await pg.waitForTimeout(600);
ok('Cliente: DNI incompleto da error', /13 números/.test(await pg.locator('body').innerText()));
await pg.fill('#cf-dni', '0501199001234'); await pg.fill('#cf-tr', 'Maquila Sur · operario'); await pg.fill('#cf-ref', 'Ana Mejía (hermana) 9911-2233\nJosé Paz (vecino) 9744-5566');
await pg.locator('button', { hasText: /^Guardar$/ }).last().click(); await pg.waitForTimeout(1200);
ok('Cliente: DNI con guiones y referencias guardados', await pg.evaluate(id => { const c = byId(S.clientes, id); return c.dni === '0501-1990-01234' && /Maquila/.test(c.trabajo) && c.referencias.split('\n').length === 2; }, cliId));
// Vender a plazos
await pg.ir('vender'); await pg.fill('#v-q', 'Honda'); await pg.waitForTimeout(400); await pg.tocar('.pc[data-a=vadd]'); await pg.waitForTimeout(500);
await pg.accion('abrirCobro'); await pg.fill('#cb-cli', 'Carlos Mejía · 98765432'); await pg.locator('#cb-cli').dispatchEvent('change'); await pg.waitForTimeout(500);
await pg.clic('[data-a=cbMet][data-m="Crédito"]'); await pg.waitForTimeout(400);
ok('Cobro: aparece «Venta a plazos (con interés)»', (await pg.locator('#plz-on').count()) === 1);
await pg.locator('.plz-sw').click(); await pg.waitForTimeout(400);
ok('Cobro: propone 3 % y 12 meses', (await pg.inputValue('#plz-ta')) === '3' && (await pg.inputValue('#plz-me')) === '12');
await pg.fill('#plz-pr', '9000'); await pg.waitForTimeout(300);
let res = (await pg.locator('#plz-res').innerText()).replace(/\s+/g, ' ');
ok('Cobro: financia L 36,000, interés L 16,200, 12 cuotas de L 4,350', /36,000\.00/.test(res) && /16,200\.00/.test(res) && /12 cuotas de L 4,350\.00/.test(res) && /3,000\.00 a capital \+ L 1,350\.00 de interés/.test(res), res);
{ const mt = (await pg.locator('.plz-box').innerText()).replace(/\s+/g, ' '); ok('Cobro: muestra la mora', /L 100\.00 por cuota atrasada, después de 5 días/.test(mt), mt.slice(-200)); }
await pg.fill('#plz-me', '10'); await pg.waitForTimeout(200); res = (await pg.locator('#plz-res').innerText()).replace(/\s+/g, ' ');
ok('Cobro: meses a mano (10) → 10 cuotas de L 4,950', /10 cuotas de L 4,950\.00/.test(res), res);
await pg.fill('#plz-me', '12'); await pg.waitForTimeout(200);
// Sin serie no deja vender
await pg.locator('button', { hasText: 'Vender a plazos' }).last().click(); await pg.waitForTimeout(800);
ok('Validación: pide la serie o chasis', /serie o chasis/.test(await pg.locator('body').innerText()));
await pg.screenshot({ path: OUT + '/68-cobro-plazos.png' });
await pg.accion('plzProd'); await pg.waitForTimeout(400);
ok('Datos del producto: marca del producto', (await pg.inputValue('#pp-marca')) === 'Honda XR 150');
await pg.fill('#pp-anio', '2026'); await pg.fill('#pp-color', 'Rojo'); await pg.fill('#pp-serie', '9c2kd0810tr000123'); await pg.fill('#pp-motor', 'KD08E-1234567');
await pg.screenshot({ path: OUT + '/68-datos-producto.png' });
await pg.locator('button', { hasText: /^Listo$/ }).last().click(); await pg.waitForTimeout(500);
ok('Datos del producto: resumen en el cobro', /Honda XR 150 · 2026 · Rojo · serie …0123/.test(await pg.locator('.plz-prod').innerText()));
await pg.accion('plzTabla'); await pg.waitForTimeout(400);
ok('Tabla de pagos: 12 filas y totales', (await pg.locator('.plz-tabla tbody tr').count()) === 12 && /36,000\.00 16,200\.00 52,200\.00/.test((await pg.locator('.plz-tabla tfoot').innerText()).replace(/\s+/g, ' ')));
await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
await pg.locator('button', { hasText: 'Vender a plazos' }).last().click(); await pg.waitForTimeout(2000);
const lista = (await pg.locator('body').innerText()).replace(/\s+/g, ' ');
ok('Venta lista: resumen «12 cuotas de L 4,350» y contrato PL-00001', /Venta a plazos · 12 cuotas de L 4,350\.00/.test(lista) && /PL-00001/.test(lista), lista.slice(0, 300));
await pg.accion('plzContrato'); await pg.waitForTimeout(600);
const ct = (await pg.locator('.plz-ct').innerText()).replace(/\s+/g, ' ');
ok('Contrato: comprador con DNI, trabajo y referencias', /0501-1990-01234/.test(ct) && /Maquila Sur/.test(ct) && /Ana Mejía/.test(ct));
ok('Contrato: producto con serie en mayúsculas y motor', /Honda XR 150, 2026, color rojo/.test(ct) && /9C2KD0810TR000123/.test(ct) && /KD08E-1234567/.test(ct));
ok('Contrato: condiciones (prima, interés 3 % · L 1,350, total con prima L 61,200)', /9,000\.00/.test(ct) && /3 % · L 1,350\.00/.test(ct) && /61,200\.00/.test(ct), ct.slice(ct.indexOf('CONDICIONES'), ct.indexOf('CONDICIONES') + 400));
ok('Contrato: tabla con saldo de capital 33,000 … 0', /L 33,000\.00/.test(ct) && (await pg.locator('.plz-ct tbody tr').count()) === 12);
ok('Contrato: cláusulas de mora, ISV y la del negocio', /se cobrará L 100\.00/.test(ct) && /intereses no llevan ISV/.test(ct) && /última cuota/.test(ct));
{ const html = await pg.evaluate(() => plzContratoHtml(S.ultVenta.v)); const css = await pg.evaluate(() => [...document.styleSheets].map(x => { try { return [...x.cssRules].map(r => r.cssText).join('\n'); } catch (e) { return ''; } }).join('\n'));
  const pc = await pg.context().newPage(); await pc.setViewportSize({ width: 816, height: 1056 }); await pc.setContent('<html><head><style>' + css + '</style></head><body style="background:#fff;padding:40px 52px;margin:0">' + html + '</body></html>'); await pc.waitForTimeout(400);
  await pc.screenshot({ path: OUT + '/68-contrato.png', fullPage: true }); await pc.close(); }
// Servidor: saldo con intereses y plan guardado
const cc = (await api('cuentaCliente', { id: cliId }, tok)).data;
const v = cc.ventas[0], pl = JSON.parse(v.plazo);
ok('Servidor: saldo = 36,000 + 16,200 y el cliente debe L 52,200', v.saldo === 52200 && v.interes === 16200 && cc.saldo === 52200, [v.saldo, v.interes, cc.saldo]);
ok('Servidor: plan 12 cuotas, primera L 3,000 + L 1,350, prima L 9,000', pl.cuotas.length === 12 && pl.cuotas[0].c === 3000 && pl.cuotas[0].i === 1350 && pl.prima === 9000 && pl.num === 'PL-00001');
const ab = await api('abono', { clienteId: cliId, monto: 4350, metodo: 'Efectivo' }, tok);
ok('Abono de una cuota baja el saldo a L 47,850', ab.ok && ab.data.saldo === 47850, ab.error);
const ed = await api('editarVenta', { id: v.id, motivo: 'x', items: [], clienteId: cliId, metodo: 'Crédito' }, tok);
ok('Editar una venta a plazos: no se permite', !ed.ok && /a plazos/.test(ed.error), ed.error);
const mal = await api('venta', { items: [{ productoId: await pg.evaluate(() => S.productos.find(p => p.nombre === 'Honda XR 150').id), cantidad: 1, precio: 45000 }], clienteId: cliId, metodo: 'Crédito', recibido: 1000, plazo: { tasa: 3, meses: 12, primer: '2020-01-01', prod: { serie: 'X', motor: 'Y' } } }, tok);
ok('Servidor: rechaza primer pago en el pasado', !mal.ok && /primer pago/.test(mal.error), mal.error);
// Ficha del cliente: la compra dice «a plazos» y abre el contrato
await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
await pg.evaluate(() => cerrarHojas()); await pg.evaluate(id => ACC.verCliente({ dataset: { id } }), cliId); await pg.waitForTimeout(1500);
ok('Ficha: DNI y compra «a plazos»', /DNI 0501-1990-01234/.test(await pg.locator('body').innerText()) && /a plazos/.test(await pg.locator('body').innerText()));
await cerrar();
