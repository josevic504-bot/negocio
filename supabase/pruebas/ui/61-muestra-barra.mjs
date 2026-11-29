// Cuenta de muestra: la barra «Modo muestra» va arriba y no tapa el carrito ni la barra de abajo (1.9.101)
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/61-muestra-barra.mjs
import { nuevaPagina, cerrar, ok, db } from './base.mjs';
import { btn } from './lib.mjs';
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel', MUESTRA_CLAVE: 'Muestra2026' } });
const pg = await nuevaPagina({}); pg.setDefaultTimeout(60000);
await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2000);
await pg.evaluate(() => { S.lmodo = 'ing'; pintarLogin(); }); await pg.waitForTimeout(400);
await pg.fill('#l-user', '0000-0000'); await pg.waitForTimeout(200);
await pg.fill('#l-pass', 'Muestra2026'); await btn(pg, /Entrar a la muestra/, 3500);
await pg.tocar('.mu-i[data-g="carwash"]', 500);
await pg.waitForFunction(() => !document.querySelector('#login') || document.querySelector('#login').hidden, null, { timeout: 90000 }).catch(() => {});
await pg.waitForTimeout(1500);
await pg.ir('vender'); await pg.waitForTimeout(600);
await pg.evaluate(() => { const p = S.productos.find(x => x.activo && x.tipo === 'servicio') || S.productos.find(x => x.activo); S.ticket.items.push({ productoId: p.id, descripcion: p.nombre, cantidad: 1, precio: p.precio, costo: 0 }); guardarTicket(); render(); });
await pg.waitForTimeout(800);
const r = await pg.evaluate(() => { const b = document.querySelector('#mu-bar'), c = document.querySelector('.cartbar'), n = document.querySelector('#bnav'); const R = e => e && e.getBoundingClientRect();
  const cruza = (a, z) => a && z && !(a.bottom <= z.top || a.top >= z.bottom); const rb = R(b);
  return { hay: !!b, arriba: rb && rb.top < 60, tapaCarrito: cruza(rb, R(c)), tapaNav: cruza(rb, R(n)), hayCarrito: !!c }; });
ok('Barra de muestra arriba', r.hay && r.arriba, JSON.stringify(r));
ok('No tapa el carrito ni la barra de abajo', r.hayCarrito && !r.tapaCarrito && !r.tapaNav, JSON.stringify(r));
await pg.cap('muestra-vender-carrito');
await pg.evaluate(() => window.scrollTo(0, 600)); await pg.waitForTimeout(300); await pg.cap('muestra-vender-abajo');
// En la muestra, un pedido sin cita también pasa al Patio con su lavador
await pg.evaluate(() => { S.ticket.items = []; guardarTicket(); });
await pg.ir('pedidos'); await pg.waitForTimeout(800);
const pid = await pg.evaluate(() => { const p = (S.pedidosL || []).find(x => ['nuevo', 'confirmado', 'listo'].includes(x.estado) && !x.ventaId); if (p) ACC.verPedido({ dataset: { id: p.id } }); return p ? p.id : ''; });
await pg.waitForTimeout(500);
ok('Muestra: pedido con «Recibir en Patio»', pid && /Recibir en Patio/.test(await pg.hojaTxt()), pid);
await btn(pg, /Recibir en Patio/, 800);
await pg.evaluate(() => { const b = document.querySelector('#rp-lav [data-n]:not([data-n="+"])'); if (b) b.click(); });
await btn(pg, /Recibir vehículo/, 2500);
ok('Muestra: el vehículo entró al Patio', await pg.evaluate(() => S.vista) === 'ordenes');
await pg.cap('muestra-patio-desde-pedido');
await cerrar();
