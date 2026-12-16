// Ajustes › Factura electrónica (preparación, Acuerdo 739-2026): solo con SAR encendido y solo el administrador
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas TZ=America/Tegucigalpa node ui/82-factura-electronica.mjs
import { nuevaPagina, ok, cerrar, esperar, api } from './base.mjs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Papelería Lupita', nombre: 'Lupita', giro: 'variedades', whatsapp: '99223344', pin: '1234' });
const tok = r.data.token, cfg = async () => (await api('bootstrap', {}, tok)).data.config;
ok('Servidor: los seis datos empiezan vacíos', (c => ['feRtnOk', 'feSolvente', 'feInternet', 'feFirma', 'feFirmaVence', 'feFecha'].every(k => c[k] === ''))(await cfg()));
await api('guardarUsuario', { registro: { nombre: 'Caja', usuario: '88112233', rol: 'cajero', activo: true }, clave: '4321' }, tok);
const lc = await api('login', { whatsapp: '88112233', pin: '4321' }), tc = lc.data && lc.data.token;
ok('Cajero: entra', !!tc, JSON.stringify(lc).slice(0, 200));
const gc = await api('guardar', { entidad: 'Config', registro: { feFirma: 'si' } }, tc);
ok('Cajero: no puede cambiar la preparación', !gc.ok && (await cfg()).feFirma === '', JSON.stringify(gc).slice(0, 200));
const pg = await nuevaPagina({ token: tok });
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(600);
await pg.ir('ajustes'); await pg.waitForTimeout(500);
ok('SAR apagado: la sección no sale', (await pg.locator('#aj-fe').count()) === 0);
const sar = await api('guardarSAR', { registro: { activo: true, razon: 'Papelería Lupita', rtn: '05019005123456', direccion: 'Barrio Guamilito', cai: 'A1B2C3-D4E5F6-A7B8C9-D0E1F2-A3B4C5-D6', est: '000', punto: '001', desde: '1', hasta: '500', limite: '2030-08-31' } }, tok);
ok('SAR encendido', sar.ok, JSON.stringify(sar).slice(0, 200));
await pg.reload(); await esperar(pg, 8000); await pg.waitForTimeout(800); await pg.ir('ajustes'); await pg.waitForTimeout(500);
ok('SAR encendido: la sección sale y dice lo que falta', /Falta .*correo en Mi negocio/.test(await pg.locator('#fe-auto').innerText()), await pg.locator('#fe-auto').innerText());
ok('Cuenta 1 de 6 (solo el RTN)', (await pg.textContent('#fe-cuenta')) === '1 de 6 listos', await pg.textContent('#fe-cuenta'));
await pg.selectOption('#fe-firma', 'si'); await pg.fill('#fe-vence', '2020-01-01'); await pg.dispatchEvent('#fe-vence', 'change');
ok('Firma vencida: avisa', /Ya venció/.test(await pg.locator('#fe-auto').innerText()));
await pg.fill('#fe-vence', '2035-12-01'); await pg.locator('label:has([data-k=feSolvente])').click(); await pg.fill('#fe-fecha', '2030-09-01'); await pg.dispatchEvent('#fe-fecha', 'change');
ok('Fecha puesta: avisa de los rangos', /Desde el 01\/09\/2030/.test(await pg.textContent('#fe-nota')));
await pg.cap('factura-electronica');
await pg.locator('#aj-fe [data-a=guardarAj]').click(); await pg.waitForTimeout(1200);
const c = await cfg();
ok('Guardar: queda en el servidor', c.feFirma === 'si' && c.feFirmaVence === '2035-12-01' && c.feSolvente === 'si' && c.feRtnOk === '' && c.feFecha === '2030-09-01', JSON.stringify(c).slice(0, 200));
ok('Guardar: el CAI y el rango no cambian', c.sarCai === 'A1B2C3-D4E5F6-A7B8C9-D0E1F2-A3B4C5-D6' && c.sarHasta === '500' && c.sarActivo === 'si');
const p = (await api('guardar', { entidad: 'Productos', registro: { codigo: 'A1', nombre: 'Lápiz', categoria: 'Escolar', precio: 10, costo: 5, stock: 20, tipo: 'producto', activo: true } }, tok)).data;
const v = await api('venta', { items: [{ productoId: p.id, descripcion: p.nombre, cantidad: 1, precio: 10 }], metodo: 'Efectivo' }, tok);
ok('Vender: sale la factura 000-001-01-00000001', v.ok && v.data.venta.factura === '000-001-01-00000001', JSON.stringify(v).slice(0, 200));
if (tc) { const pc = await nuevaPagina({ token: tc }); await pc.goto('http://localhost:8765/'); await esperar(pc, 8000); await pc.waitForTimeout(600); await pc.ir('ajustes'); await pc.waitForTimeout(500); ok('Cajero: no ve la sección', (await pc.locator('#aj-fe').count()) === 0); }
await cerrar();
