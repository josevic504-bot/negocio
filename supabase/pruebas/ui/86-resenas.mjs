// 1.9.153: reseñas de compradores en pantalla · cd supabase/pruebas && OUT=/ruta node ui/86-resenas.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db } from './base.mjs';
await db.aplicar({ props: { PANEL_CLAVE: 'clave123' } });
const PT = (await api('panelLogin', { clave: 'clave123' })).data.token, P = (a, d) => api(a, d, undefined, { panel: PT });
const tk = (await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería Doña Lupe', nombre: 'Lupe', giro: 'tienda', whatsapp: '33110001', pin: '1234' })).data.token, neg = (await api('bootstrap', {}, tk)).data.negocioId;
await P('panelAccion', { id: neg, accion: 'activar', monto: 1, metodo: 'Efectivo' }); await P('panelAccion', { id: neg, accion: 'plus', monto: 1, metodo: 'Efectivo' });
await api('guardar', { entidad: 'Config', registro: { tienda: 'si', dirCiudad: 'San Pedro Sula', dirOn: 'no', tiendaAbre: '00:00', tiendaCierra: '23:59', tiendaDias: '0,1,2,3,4,5,6' } }, tk);
await api('guardar', { entidad: 'Productos', registro: { nombre: 'Café 1 lb', categoria: 'Abarrotes', precio: 90, costo: 60, stock: 50, tipo: 'producto', activo: true, tienda: true } }, tk);
await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Karla Mejía', telefono: '99887766' } }, tk);
const prod = db.T.Productos.find(x => x.nombre === 'Café 1 lb').id, cli = db.T.Clientes.find(x => x.nombre === 'Karla Mejía').id;
const vender = async () => { const r = await api('venta', { items: [{ productoId: prod, cantidad: 1 }], clienteId: cli, metodo: 'Efectivo', recibido: 90, clave: 'k' + Math.random() }, tk); if (!r.ok) throw new Error(r.error); return db.T.Ventas.slice(-1)[0]; };
const v1 = await vender();
const abre = async () => { const pg = await nuevaPagina({ token: tk }); await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2500); await pg.addStyleTag({ content: '#toasts{display:none!important}' }); return pg; };
const abreVenta = (pg, id) => pg.evaluate(async id => { cerrarHojas(); await new Promise(r => setTimeout(r, 300)); const r = await api('ventas', { desde: hoy(), hasta: hoy() }), l = r.lista || r; detalleVenta(l.find(x => x.id === id)); }, id);

let pg = await abre(); await abreVenta(pg, v1.id); await pg.waitForTimeout(500);
ok('apagada: la venta no trae «Pedir reseña»', await pg.locator('[data-a=resenaPedir]').count() === 0);
ok('apagada: no hay pestaña Reseñas', await pg.evaluate(() => !puedeVer('resenas')));
await P('panelBeta', { clave: 'resenas', ids: [neg] });
pg = await abre(); await pg.ir('resenas'); ok('sin Tiendas Catrachas explica cómo encenderla', /enciende «Tiendas Catrachas»/.test(await pg.txt())); await pg.cap('resenas-sin-tc');
await api('guardar', { entidad: 'Config', registro: { dirOn: 'si' } }, tk);
pg = await abre(); await pg.ir('resenas'); await pg.waitForTimeout(600); ok('vacía invita a pedir la primera', /Todavía no tienes reseñas/.test(await pg.txt())); await pg.cap('resenas-vacia');
await abreVenta(pg, v1.id); await pg.waitForTimeout(700); await pg.cap('venta'); ok('la venta trae «Pedir reseña»', await pg.locator('[data-a=resenaPedir]:visible').count() === 1);
await pg.accion('resenaPedir', 1200); await pg.cap('pedir');
const href = await pg.locator('.sheet a.btn.wa.big').last().getAttribute('href'), txt = decodeURIComponent(href.split('text=')[1]), url = txt.match(/https?:\S+/)[0];
ok('WhatsApp va al cliente con su nombre y el enlace', /wa\.me\/50499887766/.test(href) && /Hola Karla/.test(txt) && /resena=RS\w+\.\w{16}/.test(url), txt);

// El cliente
const c = await nuevaPagina(); await c.goto('http://localhost:8765/?tienda=' + neg + '&' + url.split('?')[1]); await c.waitForTimeout(3000);
ok('el enlace abre la calificación con el nombre de la tienda', /¿Cómo te fue con tu compra\?/.test(await c.hojaTxt()) && /Pulpería Doña Lupe/.test(await c.hojaTxt()), await c.hojaTxt());
await c.evaluate(() => [...document.querySelectorAll('.sheet-f button')].pop().click()); await c.waitForTimeout(500); ok('sin estrellas no publica', db.T.Resenas.find(x => x.ventaId === v1.id).estado === 'pedida');
await c.locator('#rs-e [data-n="5"]').click(); await c.fill('#rs-c', 'Pedí en la mañana y a mediodía ya lo tenía en mi casa.'); await c.fill('#rs-n', 'Karla M.'); await c.addStyleTag({ content: '#toasts{display:none!important}' }); await c.waitForTimeout(300);
ok('dice «Excelente» con 5', /Excelente/.test(await c.hojaTxt())); await c.cap('cliente');
await c.evaluate(() => [...document.querySelectorAll('.sheet-f button')].pop().click()); await c.waitForTimeout(1500);
ok('queda publicada', db.T.Resenas.find(x => x.ventaId === v1.id).estado === 'visible' && await c.locator('.sheet').count() === 0);
await c.reload(); await c.waitForTimeout(3000); ok('abrir el enlace otra vez no deja opinar de nuevo', await c.locator('#rs-e').count() === 0);

// Pedido en línea
const tel = '88001122', pd = (await api('pedir', { negocio: neg, nombre: 'Suyapa López', telefono: tel, entrega: 'recoger', pago: 'Efectivo', items: [{ id: prod, cantidad: 2 }] })).data.id;
await api('estadoPedido', { id: pd, estado: 'confirmado' }, tk); await api('venta', { items: [{ productoId: prod, cantidad: 2 }], metodo: 'Efectivo', recibido: 180, pedidoId: pd, clave: 'kp' }, tk);
const s = await nuevaPagina(); await s.addInitScript(([n, id, tel]) => { localStorage.setItem('gnvm@/|pedidos_' + n, JSON.stringify([id])); localStorage.setItem('gnvm@/|cliente_tienda', JSON.stringify({ nombre: 'Suyapa López', telefono: tel })); }, [neg, pd, tel]);
await s.goto('http://localhost:8765/?tienda=' + neg); await s.waitForTimeout(3000); ok('«Tus pedidos» le pide la reseña', await s.locator('[data-rsn]').count() === 1, await s.locator('#t-mis').innerText().catch(() => ''));
await s.evaluate(() => document.getElementById('t-mis').scrollIntoView({ block: 'center' })); await s.waitForTimeout(400); await s.cap('tus-pedidos');
await s.locator('[data-rsn]').click(); await s.waitForTimeout(500); ok('propone el nombre corto', await s.inputValue('#rs-n') === 'Suyapa L.');
await s.locator('#rs-e [data-n="4"]').click(); await s.fill('#rs-c', 'Muy amables. Solo tardaron un poco.'); await s.evaluate(() => [...document.querySelectorAll('.sheet-f button')].pop().click()); await s.waitForTimeout(1800);
ok('después agradece', /Gracias por tu reseña/.test(await s.locator('#t-mis').innerText()) && await s.locator('[data-rsn]').count() === 0);

// El negocio responde y reporta
await pg.evaluate(() => cerrarHojas()); await pg.ir('inicio'); await pg.ir('resenas'); await pg.waitForTimeout(700); ok('lista con promedio 4.5', /4\.5/.test(await pg.txt()) && /Suyapa L\./.test(await pg.txt()) && /Karla M\./.test(await pg.txt()), await pg.txt());
await pg.locator('[data-a=resenaResponder]').first().click(); await pg.waitForTimeout(500); await pg.fill('#rs-r', 'Gracias por avisarnos, Suyapa.'); await pg.evaluate(() => [...document.querySelectorAll('.sheet-f button')].pop().click()); await pg.waitForTimeout(1200);
ok('la respuesta queda debajo', /Tu respuesta/.test(await pg.txt())); await pg.cap('resenas');
await pg.locator('[data-a=resenaReportar]').first().click(); await pg.waitForTimeout(500); await pg.fill('#rs-m', 'No es mi cliente'); await pg.evaluate(() => [...document.querySelectorAll('.sheet-f button')].pop().click()); await pg.waitForTimeout(1200); ok('reportada', /La reportaste/.test(await pg.txt()));
ok('la app no se sale de ancho', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

// Panel
const pp = await nuevaPagina(); await pp.goto('http://localhost:8765/?panel'); await pp.waitForTimeout(1500); const inp = pp.locator('input[type=password]').first(); await inp.fill('clave123'); await inp.press('Enter'); await pp.waitForTimeout(2500); await pp.addStyleTag({ content: '#toasts{display:none!important}' });
await pp.evaluate(() => ACC.panelTCRevisar()); await pp.waitForTimeout(2000); await pp.locator('[data-t=res]').click(); await pp.waitForTimeout(500); ok('Panel: la reportada sale de primero', /La reportó: No es mi cliente/.test(await pp.hojaTxt()), await pp.hojaTxt()); await pp.cap('panel');
await pp.evaluate(() => [...document.querySelectorAll('[data-ro]')].find(b => /Ocultar/.test(b.innerText)).click()); await pp.waitForTimeout(1200); ok('Panel: ocultar', db.T.Resenas.filter(x => x.estado === 'oculta').length === 1 && /Mostrar/.test(await pp.hojaTxt()));
await cerrar();
