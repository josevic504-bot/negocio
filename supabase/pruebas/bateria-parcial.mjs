// Menos llamadas del programa (2026-12-10): el aviso al instante lleva los códigos de los productos que cambiaron y la acción
// «parcial» baja solo eso (productos indicados, clientes, proveedores y categorías de gastos) en vez de todo el negocio.
// Ejecutar: cd supabase/pruebas && node bateria-parcial.mjs
import { api, db, srv } from './prueba.mjs';
db.push = q => (q.lista ? [] : true);
let pasadas = 0, fallidas = 0; const fallos = [];
const ok = (nombre, cond, detalle) => { if (cond) { pasadas++; console.log('✓', nombre); } else { fallidas++; fallos.push(nombre); console.log('✗', nombre, detalle || ''); } return !!cond; };
const sec = t => console.log('\n── ' + t + ' ──');
const efectos = () => { const e = db.efectos || []; db.efectos = []; return e; };
const avisos = () => efectos().filter(e => e.rt).map(e => e.rt);
const prodsDe = rt => ((rt.t || []).find(x => x && typeof x === 'object') || {}).p;
const tablasDe = rt => (rt.t || []).filter(x => typeof x === 'string');
await db.aplicar({ props: { PANEL_CLAVE: 'clave123', RT_SECRETO: 'secreto' } });

const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Repuestos Prueba', nombre: 'Vic', giro: 'tienda', whatsapp: '33130265', pin: '1234' });
const TOK = reg.data.token, NEG = db.T.Licencias[0].id;
const g = (entidad, registro, tok) => api('guardar', { entidad, registro }, tok || TOK, { dev: 'tel1' });
const A = (await g('Productos', { nombre: 'Bujía', precio: 80, costo: 50, stock: 10, tipo: 'producto', activo: true, categoria: 'Motor' })).data;
const B = (await g('Productos', { nombre: 'Cadena', precio: 300, costo: 200, stock: 5, tipo: 'producto', activo: true, categoria: 'Motor' })).data;
const C = (await g('Clientes', { nombre: 'Doña Marta', telefono: '99887766', limite: 5000 })).data;
efectos();

sec('El aviso lleva los productos que cambiaron');
let r = await api('venta', { items: [{ productoId: A.id, cantidad: 2, precio: 80 }], metodo: 'Crédito', clienteId: C.id, recibido: 0, clave: 'k1' }, TOK, { dev: 'tel1' });
ok('venta al crédito', r.ok, r.error);
let rt = avisos();
ok('un aviso al canal del negocio', rt.length === 1 && /^n[0-9a-f]{32}$/.test(rt[0].canal), JSON.stringify(rt));
ok('dice qué tablas cambiaron (Ventas y Productos)', rt[0] && tablasDe(rt[0]).includes('Ventas') && tablasDe(rt[0]).includes('Productos'), JSON.stringify(rt[0] && rt[0].t));
ok('lleva solo el producto vendido', rt[0] && JSON.stringify(prodsDe(rt[0])) === JSON.stringify([A.id]), JSON.stringify(rt[0] && rt[0].t));
ok('lleva el equipo que hizo el cambio', rt[0] && rt[0].dev === 'tel1');

sec('Cambios sin productos no llevan lista');
await g('Clientes', { id: C.id, nombre: 'Doña Marta R.', telefono: '99887766', limite: 5000 });
rt = avisos();
ok('cliente editado: aviso sin lista de productos', rt.length === 1 && tablasDe(rt[0]).includes('Clientes') && prodsDe(rt[0]) === undefined, JSON.stringify(rt));
r = await api('guardarGasto', { registro: { categoria: 'Luz', detalle: 'ENEE', monto: 500, metodo: 'Efectivo' } }, TOK, { dev: 'tel1' });
rt = avisos();
ok('gasto: aviso de Gastos sin productos', r.ok && rt.length === 1 && tablasDe(rt[0]).includes('Gastos') && prodsDe(rt[0]) === undefined, (r.error || '') + JSON.stringify(rt));

sec('Muchos productos a la vez: sin lista (el teléfono baja todo)');
const filas = Array.from({ length: 120 }, (_, i) => ({ _fila: i + 2, nombre: 'Repuesto ' + i, existencia: 3, costo: 10, precio: 15, categoria: 'Varios' }));
r = await api('importarProductos', { filas, catDefecto: 'Varios' }, TOK, { dev: 'tel1' });
rt = avisos();
ok('carga de 120 productos', r.ok && r.data.cargados === 120, r.error || JSON.stringify(r.data).slice(0, 120));
ok('aviso de Productos sin lista (más de 100)', rt.length === 1 && tablasDe(rt[0]).includes('Productos') && prodsDe(rt[0]) === undefined, JSON.stringify(rt).slice(0, 200));

sec('Las lecturas no avisan');
await api('bootstrap', { app: '1.9.135' }, TOK, { dev: 'tel1' }); await api('parcial', { p: [A.id], c: 1 }, TOK, { dev: 'tel1' });
ok('bootstrap y parcial no mandan aviso', avisos().length === 0);

sec('parcial: baja solo lo pedido');
r = await api('parcial', { p: [A.id, 'R-NO-EXISTE'] }, TOK);
ok('responde', r.ok, r.error);
ok('trae solo el producto pedido que existe', r.ok && r.data.productos.length === 1 && r.data.productos[0].id === A.id, JSON.stringify(r.data && r.data.productos).slice(0, 200));
ok('con la existencia nueva (10 − 2 = 8)', r.ok && Number(r.data.productos[0].stock) === 8, r.data && r.data.productos[0] && r.data.productos[0].stock);
ok('devuelve los códigos pedidos (el que no vino se borró)', r.ok && JSON.stringify(r.data.ids) === JSON.stringify([A.id, 'R-NO-EXISTE']));
ok('sin c/v/g no trae clientes, proveedores ni gastos', r.ok && !('clientes' in r.data) && !('proveedores' in r.data) && !('gastoCats' in r.data));
r = await api('parcial', { c: 1, v: 1, g: 1 }, TOK);
const marta = r.ok && r.data.clientes.find(x => x.id === C.id);
ok('clientes con su saldo (debe L 160)', marta && Number(marta.saldo) === 160, JSON.stringify(marta));
ok('proveedores y categorías de gastos', r.ok && Array.isArray(r.data.proveedores) && Array.isArray(r.data.gastoCats) && r.data.gastoCats.some(x => x.categoria === 'Luz'), JSON.stringify(r.data && r.data.gastoCats).slice(0, 160));
ok('sin p no trae productos', r.ok && !('productos' in r.data));
const boot = (await api('bootstrap', {}, TOK)).data;
const pa = (await api('parcial', { p: [A.id, B.id], c: 1 }, TOK)).data;
ok('mismos datos que bootstrap (productos)', JSON.stringify(pa.productos) === JSON.stringify(boot.productos.filter(p => p.id === A.id || p.id === B.id)));
ok('mismos datos que bootstrap (clientes)', JSON.stringify(pa.clientes) === JSON.stringify(boot.clientes));
const tam = JSON.stringify(pa).length, tamB = JSON.stringify(boot).length;
ok('mucho más liviano que bootstrap (' + tam + ' vs ' + tamB + ' bytes)', tam * 5 < tamB);
r = await api('parcial', { p: Array.from({ length: 300 }, (_, i) => 'X' + i) }, TOK);
ok('pide como máximo 200 productos', r.ok && r.data.ids.length === 200);

sec('Permisos por rol, igual que bootstrap');
await api('guardarUsuario', { registro: { nombre: 'Bodega', usuario: '9911-4401', rol: 'bodega' }, clave: '5556' }, TOK);
const TB = (await api('login', { whatsapp: '99114401', pin: '5556' })).data.token;
r = await api('parcial', { p: [A.id], c: 1, v: 1, g: 1 }, TB);
ok('bodega: productos sí; clientes y gastos no', r.ok && r.data.productos.length === 1 && !r.data.clientes && !r.data.gastoCats, r.error || JSON.stringify(Object.keys(r.data || {})));
await api('guardarUsuario', { registro: { nombre: 'Caja', usuario: '9911-4402', rol: 'cajero' }, clave: '5557' }, TOK);
const TC = (await api('login', { whatsapp: '99114402', pin: '5557' })).data.token;
r = await api('parcial', { c: 1, v: 1, g: 1 }, TC);
ok('cajero: clientes y gastos sí; proveedores no', r.ok && Array.isArray(r.data.clientes) && !r.data.proveedores && Array.isArray(r.data.gastoCats), r.error || JSON.stringify(Object.keys(r.data || {})));
r = await api('parcial', { p: [A.id] }, 'token-falso');
ok('sin sesión válida: rechazado', !r.ok);

sec('Soporte: la respuesta de Vic llega al instante al negocio');
r = await api('soporteCrear', { motivo: 'error', modulo: 'Ventas', texto: 'No me imprime', foto: '', version: '1.9.135' }, TOK);
efectos();
const PT = (await srv.atender({ action: 'panelLogin', data: { clave: 'clave123' } })).data.token;
const sop = (await srv.atender({ action: 'panelSoporte', panel: PT, data: {} })).data;
r = await srv.atender({ action: 'panelSoporteResponder', panel: PT, data: { id: sop[0].id, texto: 'Ya lo revisamos' } });
rt = avisos();
const canalNeg = (await api('bootstrap', {}, TOK)).data.rt;
ok('Panel responde', r.ok, r.error);
ok('aviso «Soporte» al canal del negocio', rt.some(x => x.canal === canalNeg && tablasDe(x).includes('Soporte')), JSON.stringify(rt));

console.log(fallidas ? `\n${fallidas} fallaron, ${pasadas} bien:\n - ` + fallos.join('\n - ') : `\nTodo bien: ${pasadas} pruebas`);
process.exit(fallidas ? 1 : 0);
