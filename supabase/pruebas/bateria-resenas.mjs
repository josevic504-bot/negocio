// Batería 1.9.153: reseñas de compradores (función en prueba «resenas») · cd supabase/pruebas && node bateria-resenas.mjs
import { api, db, srv } from './prueba.mjs';
let si = 0, no = 0; const ok = (n, c, d) => { if (c) { si++; console.log('✓ ' + n); } else { no++; console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } };
const mal = (n, r, re) => ok(n, !r.ok && re.test(String(r.error)), r.ok ? 'ACEPTADO' : r.error);
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel' } });
const PT = (await api('panelLogin', { clave: 'clave-panel' })).data.token, P = (a, d) => api(a, d, undefined, { panel: PT });
let wa = 32000000;
async function negocio(nombre, conf) {
  const t = (await api('registrar', { ciudad: 'San Pedro Sula', negocio: nombre, nombre: 'Dueño', giro: 'tienda', whatsapp: String(wa++), pin: '1234' })).data.token, neg = (await api('bootstrap', {}, t)).data.negocioId;
  await P('panelAccion', { id: neg, accion: 'activar', monto: 1, metodo: 'Efectivo' }); await P('panelAccion', { id: neg, accion: 'plus', monto: 1, metodo: 'Efectivo' });
  await api('guardar', { entidad: 'Config', registro: Object.assign({ tienda: 'si', dirOn: 'si', dirCiudad: 'San Pedro Sula', tiendaAbre: '00:00', tiendaCierra: '23:59', tiendaDias: '0,1,2,3,4,5,6' }, conf || {}) }, t);
  const pr = (await api('guardar', { entidad: 'Productos', registro: { nombre: 'Café 1 lb', categoria: 'Abarrotes', precio: 90, costo: 60, stock: 50, tipo: 'producto', activo: true, tienda: true } }, t)).data;
  const p = pr.id || db.T.Productos.filter(x => x.negocio_id === neg && x.nombre === 'Café 1 lb')[0].id;
  return { t, neg, p };
}
const A = await negocio('Pulpería Uno'), B = await negocio('Pulpería Dos');
const vender = async (N, ex) => { const r = await api('venta', Object.assign({ items: [{ productoId: N.p, cantidad: 1 }], metodo: 'Efectivo', recibido: 90, clave: 'k' + Math.random() }, ex || {}), N.t); if (!r.ok) throw new Error(r.error); return db.T.Ventas.filter(v => v.negocio_id === N.neg).slice(-1)[0]; };
const filas = N => (db.T.Resenas || []).filter(x => x.negocio_id === N.neg);
const pub = async N => (await api('tiendaInfo', { negocio: N.neg, res: 1 })).data.resenas;

console.log('\n── Apagada ──');
const v0 = await vender(A);
mal('apagada: no se puede pedir', await api('resenaPedir', { ventaId: v0.id }, A.t), /no están activadas/);
mal('apagada: no hay lista', await api('resenasLista', {}, A.t), /no están activadas/);
ok('apagada: el directorio no recibe reseñas', (await pub(A)) === undefined);
await P('panelBeta', { clave: 'resenas', ids: [A.neg] });
ok('encendida solo en un negocio', ((await api('bootstrap', {}, A.t)).data.beta || []).includes('resenas') && !((await api('bootstrap', {}, B.t)).data.beta || []).includes('resenas'));
ok('encendida y sin reseñas: 0', (await pub(A)).n === 0);
ok('la tienda normal no carga las reseñas', (await api('tiendaInfo', { negocio: A.neg })).data.resenas === undefined);

console.log('\n── Enlace de una venta ──');
let r = await api('resenaPedir', { ventaId: v0.id }, A.t); const e1 = r.data && r.data.enlace; ok('da el enlace', r.ok && /^RS\w+\.\w{16}$/.test(e1), r);
ok('pedirla otra vez da el mismo enlace', (await api('resenaPedir', { ventaId: v0.id }, A.t)).data.enlace === e1 && filas(A).length === 1);
ok('pedida todavía no se publica', (await pub(A)).n === 0 && (await api('resenasLista', {}, A.t)).data.pedidas === 1);
r = await api('resenaVer', { negocio: A.neg, t: e1 }); ok('el cliente abre el enlace', r.ok && r.data.estado === 'abierta' && /^\d{4}-/.test(r.data.fecha), r);
mal('clave cambiada', await api('resenaVer', { negocio: A.neg, t: e1.slice(0, -1) + 'x' }), /no es válido/);
mal('sin clave', await api('resenaVer', { negocio: A.neg, t: e1.split('.')[0] + '.' }), /no es válido/);
mal('el enlace no sirve en otro negocio', await api('resenaEnviar', { negocio: B.neg, t: e1, n: 5 }), /no están activadas/);
mal('sin estrellas', await api('resenaEnviar', { negocio: A.neg, t: e1, texto: 'Bien' }), /estrellas/);
mal('6 estrellas', await api('resenaEnviar', { negocio: A.neg, t: e1, n: 6 }), /estrellas/);
mal('con enlace', await api('resenaEnviar', { negocio: A.neg, t: e1, n: 5, texto: 'Entra a otratienda.com' }), /sin enlaces/);
mal('con teléfono', await api('resenaEnviar', { negocio: A.neg, t: e1, n: 5, texto: 'Mejor llame al 9988-7766' }), /sin números/);
const cfg = k => (db.T.Config.find(c => c.negocio_id === A.neg && c.clave === k) || {}).valor, h0 = cfg('resenasV');
r = await api('resenaEnviar', { negocio: A.neg, t: e1, n: 4, texto: 'Muy rápido.me gustó <b>todo</b> por L 1,250.00', nombre: 'Karla M.' }); ok('publica', r.ok, r);
ok('cambia la huella del directorio', cfg('resenasV') && cfg('resenasV') !== h0);
mal('el enlace sirve una sola vez', await api('resenaEnviar', { negocio: A.neg, t: e1, n: 1 }), /Ya dejaste/);
ok('abrirlo de nuevo lo dice', (await api('resenaVer', { negocio: A.neg, t: e1 })).data.estado === 'ya');
ok('pedirla otra vez avisa que ya opinó', (await api('resenaPedir', { ventaId: v0.id }, A.t)).data.ya === true);
let p = await pub(A); ok('sale en el directorio', p.n === 1 && p.prom === 4 && p.cu[3] === 1 && p.l[0].q === 'Karla M.' && p.l[0].n === 4, p);
ok('no publica la venta, la clave ni el teléfono', Object.keys(p.l[0]).sort().join() === 'c,f,n,q', p.l[0]);
const va = await vender(A), ea = (await api('resenaPedir', { ventaId: va.id }, A.t)).data.enlace; await api('anularVenta', { id: va.id, motivo: 'error' }, A.t);
ok('venta anulada: el enlace se cierra', (await api('resenaVer', { negocio: A.neg, t: ea })).data.estado === 'cerrada'); mal('y no acepta la reseña', await api('resenaEnviar', { negocio: A.neg, t: ea, n: 5 }), /ya no está disponible/);
mal('no se pide de una venta anulada', await api('resenaPedir', { ventaId: va.id }, A.t), /anulada/);
const vv = await vender(A), ev = (await api('resenaPedir', { ventaId: vv.id }, A.t)).data.enlace; filas(A).find(x => x.ventaId === vv.id).pedida = '2026-01-01T10:00';
mal('un enlace viejo vence', await api('resenaEnviar', { negocio: A.neg, t: ev, n: 5 }), /venció/);

console.log('\n── Pedido en línea ──');
const tel = '88001122', pd = (await api('pedir', { negocio: A.neg, nombre: 'Luis Mejía', telefono: tel, entrega: 'recoger', pago: 'Efectivo', items: [{ id: A.p, cantidad: 2 }] })).data.id;
const mis = async () => (await api('misPedidos', { negocio: A.neg, telefono: tel, ids: [pd] })).data[0];
ok('sin entregar: no se le pide', (await mis()).resena === undefined);
mal('sin entregar: no puede opinar', await api('resenaEnviar', { negocio: A.neg, id: pd, telefono: tel, n: 5 }), /cuando recibas/);
await api('estadoPedido', { id: pd, estado: 'confirmado' }, A.t);
r = await api('venta', { items: [{ productoId: A.p, cantidad: 2 }], metodo: 'Efectivo', recibido: 180, pedidoId: pd, clave: 'kp' }, A.t); ok('se entrega y cobra', r.ok, r);
ok('entregado: se le pide', (await mis()).estado === 'entregado' && (await mis()).resena === 'si', await mis());
mal('otro teléfono no puede', await api('resenaEnviar', { negocio: A.neg, id: pd, telefono: '99999999', n: 1 }), /No encontramos/);
mal('sin teléfono no puede', await api('resenaEnviar', { negocio: A.neg, id: pd, n: 1 }), /No encontramos/);
const vp = db.T.Pedidos.find(x => x.id === pd).ventaId, ep = (await api('resenaPedir', { ventaId: vp }, A.t)).data.enlace;
r = await api('resenaEnviar', { negocio: A.neg, id: pd, telefono: tel, n: 2, texto: 'Tardó', nombre: '' }); ok('opina desde «Tus pedidos»', r.ok, r);
mal('y ya no puede por el enlace de esa venta', await api('resenaEnviar', { negocio: A.neg, t: ep, n: 1 }), /Ya dejaste/);
mal('ni dos veces desde el pedido', await api('resenaEnviar', { negocio: A.neg, id: pd, telefono: tel, n: 1 }), /Ya dejaste/);
ok('«Tus pedidos» lo sabe', (await mis()).resena === 'ya');
p = await pub(A); ok('promedio de 4 y 2 = 3, sin nombre sale «Cliente»', p.n === 2 && p.prom === 3 && p.l.some(x => x.q === 'Cliente' && x.n === 2), p);

console.log('\n── El negocio ──');
let L = (await api('resenasLista', {}, A.t)).data; const mala = L.l.find(x => x.n === 2);
r = await api('resenaAccion', { op: 'responder', id: mala.id, texto: 'Gracias, vamos a mejorar.' }, A.t); ok('responde', r.ok && r.data.l.find(x => x.id === mala.id).r === 'Gracias, vamos a mejorar.', r);
ok('la respuesta sale en el directorio', (await pub(A)).l.some(x => x.r === 'Gracias, vamos a mejorar.'));
mal('reportar pide el motivo', await api('resenaAccion', { op: 'reportar', id: mala.id }, A.t), /por qué/);
r = await api('resenaAccion', { op: 'reportar', id: mala.id, motivo: 'No es mi cliente' }, A.t); ok('reporta y sigue publicada', r.ok && (await pub(A)).n === 2);
mal('no hay acción de borrar', await api('resenaAccion', { op: 'borrar', id: mala.id }, A.t), /no válida/);
for (const e of [['guardar', { entidad: 'Resenas', registro: { id: mala.id, estrellas: 5 } }], ['eliminar', { entidad: 'Resenas', id: mala.id }]]) { r = await api(e[0], e[1], A.t); ok('no puede cambiarla con «' + e[0] + '»', !r.ok && Number(filas(A).find(x => x.id === mala.id).estrellas) === 2, r); }
mal('otro negocio no puede responderla', await api('resenaAccion', { op: 'responder', id: mala.id, texto: 'x' }, B.t), /no están activadas/);
await api('guardarUsuario', { registro: { usuario: '99112233', nombre: 'Caja Uno', rol: 'cajero', activo: true }, clave: '1111' }, A.t);
const tc = (await api('login', { whatsapp: '99112233', pin: '1111' })).data.token, vc = await vender(A);
ok('el cajero puede pedir', (await api('resenaPedir', { ventaId: vc.id }, tc)).ok); ok('el cajero no ve ni responde', !(await api('resenasLista', {}, tc)).ok && !(await api('resenaAccion', { op: 'responder', id: mala.id, texto: 'x' }, tc)).ok);

console.log('\n── Panel ──');
r = await P('panelTC', {}); const T = r.ok && r.data.find(x => x.id === A.neg); ok('el Panel las ve todas, con la reportada', T && T.resenas.length === 2 && T.resenas.find(x => x.id === mala.id).reporte === 'No es mi cliente', r);
ok('sabe cuál vino de un pedido en línea', T.resenas.find(x => x.id === mala.id).linea === true && T.resenas.find(x => x.n === 4).linea === false);
mal('sin sesión del Panel no se puede ocultar', await api('panelResenaMarcar', { id: A.neg, rid: mala.id, o: true }, A.t), /PANEL/);
r = await P('panelResenaMarcar', { id: A.neg, rid: mala.id, o: true }); ok('Vic la oculta', r.ok && r.data.oculta === true, r);
p = await pub(A); ok('deja de salir y no cuenta en el promedio', p.n === 1 && p.prom === 4, p);
ok('el negocio la ve como quitada', (await api('resenasLista', {}, A.t)).data.l.find(x => x.id === mala.id).oculta === true);
mal('el cliente no la puede repetir', await api('resenaEnviar', { negocio: A.neg, id: pd, telefono: tel, n: 1 }), /Ya dejaste/);
r = await P('panelResenaMarcar', { id: A.neg, rid: mala.id, o: false }); ok('y la vuelve a mostrar', r.ok && (await pub(A)).n === 2);
await api('guardar', { entidad: 'Config', registro: { dirOn: 'no' } }, A.t); ok('sin Tiendas Catrachas no se piden', !(await api('resenaPedir', { ventaId: vc.id }, A.t)).ok && (await api('resenaVer', { negocio: A.neg, t: e1 })).data.estado === 'cerrada');
console.log(`\n== ${si} pasadas · ${no} fallidas ==`); process.exit(no ? 1 : 0);
