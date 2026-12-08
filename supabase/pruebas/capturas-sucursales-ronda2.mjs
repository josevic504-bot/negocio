// Sucursales ronda 2 en el navegador (después del flujo: PASO9=./capturas-sucursales-flujo.mjs PASO10=./capturas-sucursales-ronda2.mjs)
export default async function ({ app, api, tok, neg, db, ok, shot, vista, pagina }) {
  const filas = t => (db.T[t] || []).filter(x => x.negocio_id === neg);
  const boton = (pg, txt) => pg.evaluate(t => { const b = [...PILA[PILA.length - 1].el.querySelectorAll('button')].find(x => x.textContent.includes(t)); if (b) b.click(); return !!b; }, txt);
  await api('guardarUsuario', { registro: { nombre: 'Marta', usuario: '99001155', rol: 'admin', tienda: 'S1' }, clave: '5555' }, tok);
  const tm = (await api('login', { whatsapp: '99001155', pin: '5555' })).data.token;
  const m = await pagina(tm); await m.evaluate(() => cerrarHojas());
  // ---- Lo que la sucursal no ve ----
  const nav = await m.evaluate(() => document.getElementById('bnav').textContent);
  ok('barra de abajo de la sucursal: Sucursal en vez de Pedidos', /Sucursal/.test(nav) && !/Pedidos/.test(nav), nav);
  ok('la sucursal no tiene pedidos, tienda en línea ni proyectos', await m.evaluate(() => !puedeVer('pedidos') && !puedeVer('tienda') && !puedeVer('mensajes') && !puedeVer('proyectos')));
  await m.evaluate(() => ACC.mas()); await m.waitForTimeout(700); await shot(m, 'r2-01-menu-sucursal'); await m.evaluate(() => cerrarHojas());
  // ---- Productos: solo los suyos, sin crear, con su precio ----
  await vista(m, 'productos');
  const pv = await m.evaluate(() => ({ n: S.productos.filter(p => p.tipo === 'producto').length, mas: !!document.querySelector('#hdr [data-a="nuevoProducto"]'), xl: !!document.querySelector('[data-a="importarExcel"]') }));
  const recibidos = new Set(filas('ExistSuc').filter(e => e.sucursal === 'S1').map(e => e.productoId)).size;
  ok('Productos de la sucursal: solo lo recibido, con botón de crear y Excel (ronda 3)', pv.n === recibidos && pv.mas && pv.xl, { pv, recibidos });
  await shot(m, 'r2-02-productos');
  await m.evaluate(() => ACC.nuevoProducto()); await m.waitForTimeout(800);
  ok('el formulario avisa que el producto es solo de la sucursal', await m.evaluate(() => /solo de/.test(PILA[PILA.length - 1].el.textContent) && /Sucursal Centro/.test(PILA[PILA.length - 1].el.textContent)));
  await m.evaluate(() => { const h = PILA[PILA.length - 1].el; h.querySelector('#pf-nom').value = 'Casco integral'; h.querySelector('#pf-precio').value = '1500'; h.querySelector('#pf-costo').value = '900'; const st = h.querySelector('#pf-stock'); if (st) st.value = '2'; });
  await m.evaluate(() => { const b = [...PILA[PILA.length - 1].el.querySelectorAll('button')].find(x => x.textContent.trim() === 'Llantas'); if (b) b.click(); }); await m.waitForTimeout(200);
  await shot(m, 'r3-01-nuevo-producto-sucursal');
  ok('guarda el producto de la sucursal', await boton(m, 'Guardar')); await m.waitForTimeout(1500);
  const cn = filas('Productos').find(p => p.nombre === 'Casco integral');
  ok('queda solo de la sucursal', cn && cn.sucursal === 'S1', cn);
  await vista(m, 'productos'); await m.evaluate(() => { const i = document.querySelector('#main input[type="search"], #main .search input'); if (i) { i.value = 'Casco'; i.dispatchEvent(new Event('input')); } }); await m.waitForTimeout(500);
  await shot(m, 'r3-02-lista-con-propio');
  await app.evaluate(() => aplicarTienda('P')); await app.waitForTimeout(1200);
  ok('la principal no ve el producto de la sucursal', await app.evaluate(() => !S.productos.some(p => p.nombre === 'Casco integral')));
  const pid = await m.evaluate(() => { const p = S.productos.find(x => x.tipo === 'producto'); formPrecioSuc(p); return p.id; }); await m.waitForTimeout(600);
  await m.evaluate(() => { document.getElementById('ps-p').value = '990'; }); await shot(m, 'r2-03-precio-sucursal');
  ok('guarda el precio de la sucursal', await boton(m, 'Guardar precio')); await m.waitForTimeout(1200);
  ok('el precio queda solo en la sucursal', filas('ExistSuc').find(e => e.id === 'S1|' + pid).precio === 990 && filas('Productos').find(p => p.id === pid).precio !== 990);
  // ---- Compras y proveedor Principal ----
  await vista(m, 'compras'); await m.waitForTimeout(800);
  ok('Compras: el envío sale como compra a la principal', await m.evaluate(() => /E-0001/.test(document.getElementById('main').textContent) && /Envío de la principal/.test(document.getElementById('main').textContent)));
  await shot(m, 'r2-04-compras');
  await vista(m, 'proveedores'); await m.waitForTimeout(1000);
  ok('Proveedores: la principal con su saldo y Pagar', await m.evaluate(() => { const e = document.getElementById('prov-suc'); return !!e && /casa matriz/.test(e.textContent); }));
  await shot(m, 'r2-05-proveedores');
  // ---- Carga inicial ----
  await vista(m, 'sucursales'); await m.waitForTimeout(1200);
  ok('Sucursales de la encargada trae la carga inicial', await m.evaluate(() => !!document.querySelector('[data-a="sucCarga"]')));
  await m.evaluate(() => document.querySelector('[data-a="sucCarga"]').click()); await m.waitForTimeout(1200);
  const cat = filas('Productos').find(p => p.tipo === 'producto' && p.activo && !filas('ExistSuc').some(e => e.id === 'S1|' + p.id));
  await m.evaluate(q => { const i = document.getElementById('sc-q'); i.value = q; i.dispatchEvent(new Event('input')); }, cat.nombre.slice(0, 8)); await m.waitForTimeout(300);
  await m.evaluate(() => { const b = PILA[PILA.length - 1].el.querySelector('[data-sc="add"]'); if (b) b.click(); }); await m.waitForTimeout(200);
  await m.evaluate(() => { const i = PILA[PILA.length - 1].el.querySelector('.sc-n'); i.value = '6'; i.dispatchEvent(new Event('change')); });
  await shot(m, 'r2-06-carga-inicial');
  ok('carga al inventario', await boton(m, 'Cargar al inventario')); await m.waitForTimeout(1500);
  const ec = filas('ExistSuc').find(e => e.id === 'S1|' + cat.id);
  ok('la carga entra a la sucursal sin deuda', ec && ec.stock === 6, ec);
  // ---- Dueño ----
  await app.evaluate(() => { cerrarHojas(); aplicarTienda(''); }); await app.waitForTimeout(900);
  await app.evaluate(() => ACC.sucEnviar()); await app.waitForTimeout(1200);
  ok('Enviar trae el botón de escanear', await app.evaluate(() => !!PILA[PILA.length - 1].el.querySelector('[data-se="scan"]')));
  await shot(app, 'r2-07-enviar-escanear'); await app.evaluate(() => cerrarHojas());
  await vista(app, 'reportes'); await app.waitForTimeout(800);
  await vista(app, 'sucursales'); await app.waitForTimeout(1200);
  ok('desde Sucursales el dueño pasa a ver la sucursal', await app.evaluate(() => { const b = [...document.querySelectorAll('[data-a="sucVer"]')].find(x => x.dataset.t === 'S1'); if (b) b.click(); return !!b; }));
  await app.waitForTimeout(1500);
  ok('queda viendo la sucursal, en Inicio', await app.evaluate(() => S.tienda === 'S1' && S.vista === 'inicio'));
  await shot(app, 'r4-02-viendo-sucursal');
  await vista(app, 'reportes'); await app.waitForTimeout(1200);
  await shot(app, 'r2-08-reportes-por-local');
  await app.evaluate(() => aplicarTienda('')); await app.waitForTimeout(900);
  await vista(app, 'inicio'); await app.waitForTimeout(900); await shot(app, 'r2-09-inicio-dueno');
  await app.evaluate(() => { S.f.sucT = 'loc'; }); await vista(app, 'sucursales'); await app.evaluate(() => { S.f.sucT = 'loc'; R.sucursales(); }); await app.waitForTimeout(800);
  ok('Locales trae Carga inicial, Cerrar carga y Desactivar', await app.evaluate(() => !!document.querySelector('[data-a="sucDesactivar"]') && !!document.querySelector('[data-a="sucCargaCerrar"]')));
  await shot(app, 'r2-10-locales');
  // Deja la cuenta sin pendientes para poder desactivar
  for (const a of filas('AbonosSuc').filter(x => x.estado === 'pendiente')) await api('abonoSucResolver', { id: a.id, aceptar: true }, tok);
  for (const t of filas('Traslados').filter(x => x.estado === 'camino')) await api('trasladoAnular', { id: t.id, motivo: 'prueba' }, tok);
  await app.evaluate(() => document.querySelector('[data-a="sucDesactivar"]').click()); await app.waitForTimeout(1500);
  const txt = await app.evaluate(() => PILA.length ? PILA[PILA.length - 1].el.textContent : '');
  ok('la hoja de desactivar muestra deuda, lo que regresa y lo que queda', /Debe a la principal/.test(txt) && /Mercadería que regresa/.test(txt), txt.slice(0, 200));
  await shot(app, 'r2-11-desactivar');
  ok('desactiva', await boton(app, 'Desactivar sucursal')); await app.waitForTimeout(2000);
  ok('ya no hay sucursales activas', await app.evaluate(() => !modoSuc()) && !filas('ExistSuc').some(e => e.sucursal === 'S1' && e.stock > 0));
  await shot(app, 'r2-12-tras-desactivar');
}
