// Menos datos al abrir (2026-12-11): el teléfono manda la huella de sus productos en 64 grupos (pb) y el bootstrap
// devuelve solo los grupos que cambiaron. Las funciones de la app se toman del propio index.html.
import fs from 'node:fs';
import { api, db } from './prueba.mjs';
db.push = q => (q.lista ? [] : true);
const html = fs.readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const corta = (ini, fin) => { const i = html.indexOf(ini), j = html.indexOf(fin, i); if (i < 0 || j < 0) throw new Error('No encontré ' + ini); return html.slice(i, j); };
const app = new Function(corta('function huella53(t)', 'function juntarProd(') + '\nreturn { prodCubos, juntarCubos };')();
let pas = 0, fal = 0; const ok = (n, c, d) => { if (c) { pas++; console.log('✓', n); } else { fal++; console.log('✗', n, d || ''); } };
await db.aplicar({ props: { PANEL_CLAVE: 'clave123', RT_SECRETO: 'secreto' } });
const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Repuestos Prueba', nombre: 'Vic', giro: 'tienda', whatsapp: '33130265', pin: '1234' });
const TOK = reg.data.token;
const g = (entidad, registro) => api('guardar', { entidad, registro }, TOK, { dev: 'tel1' });
const filas = Array.from({ length: 1300 }, (_, i) => ({ _fila: i + 2, nombre: 'Repuesto ' + i + ' ñandú «x»', existencia: 5, costo: 10, precio: 15, categoria: 'Varios' }));
await api('importarProductos', { filas, catDefecto: 'Varios' }, TOK, { dev: 'tel1' });
const A = (await g('Productos', { nombre: 'Bujía', precio: 80, costo: 50, stock: 10, tipo: 'producto', activo: true, categoria: 'Motor' })).data;
const tam = x => JSON.stringify(x).length;
const clave = l => JSON.stringify(l.map(p => JSON.stringify(p)).sort());
const abrir = async (tel, tok) => { const pb = tel ? app.prodCubos(tel) : undefined; const r = await api('bootstrap', { app: '1.9.135' }, tok || TOK, { dev: 'tel1', pb }); return r; };
const completo = async tok => (await api('bootstrap', {}, tok || TOK, { dev: 'tel9' })).data.productos;

let r = await abrir(null); ok('sin huella: baja todo (app vieja)', r.ok && r.data.productos.length >= 1000 && !r.data.prodCubos, r.error);
const kbTodo = tam(r.data); let tel = r.data.productos;
r = await abrir(tel);
ok('con huella y sin cambios: no baja ningún producto', r.ok && r.data.productos.length === 0 && r.data.prodCubos.length === 0, r.error || JSON.stringify(r.data.prodCubos));
console.log('   tamaño al abrir: antes', kbTodo, 'bytes · ahora', tam(r.data), 'bytes');
tel = app.juntarCubos(tel, r.data.productos, r.data.prodCubos); ok('la lista del teléfono queda igual', clave(tel) === clave(await completo()));

await api('venta', { items: [{ productoId: A.id, cantidad: 2, precio: 80 }], metodo: 'Efectivo', recibido: 160, clave: 'v1' }, TOK, { dev: 'tel2' });
r = await abrir(tel);
ok('otro teléfono vendió: baja solo 1 grupo', r.ok && r.data.prodCubos.length === 1 && r.data.productos.length < 60 && r.data.productos.some(p => p.id === A.id), JSON.stringify(r.data && r.data.prodCubos));
console.log('   después de una venta en otro teléfono:', tam(r.data), 'bytes,', r.data.productos.length, 'productos');
tel = app.juntarCubos(tel, r.data.productos, r.data.prodCubos); ok('teléfono = servidor después de juntar', clave(tel) === clave(await completo()));
ok('la existencia de la bujía quedó en 8', Number(tel.find(p => p.id === A.id).stock) === 8);

const N = (await g('Productos', { nombre: 'Cadena nueva', precio: 300, costo: 200, stock: 5, tipo: 'producto', activo: true, categoria: 'Motor' })).data;
const borrado = tel[5].id; const el = await api('eliminar', { entidad: 'Productos', id: borrado }, TOK, { dev: 'tel2' }); if (!el.ok) console.log('   eliminar:', el.error);
r = await abrir(tel); tel = app.juntarCubos(tel, r.data.productos, r.data.prodCubos);
ok('producto nuevo y uno borrado: teléfono = servidor', clave(tel) === clave(await completo()), r.error);
ok('el producto nuevo llegó', tel.some(p => p.id === N.id));

const tel2 = tel.map(p => Object.assign({}, p)); tel2[10].stock = 999; tel2.splice(20, 1);
r = await abrir(tel2); const t2 = app.juntarCubos(tel2, r.data.productos, r.data.prodCubos);
ok('teléfono con datos raros (cambiados o faltantes): se corrige solo', clave(t2) === clave(await completo()) && r.data.prodCubos.length <= 2, JSON.stringify(r.data.prodCubos));

r = await abrir(tel.slice(0, 3).concat([{ id: 'OTRO-NEGOCIO', nombre: 'x' }]));
const t3 = app.juntarCubos(tel.slice(0, 3).concat([{ id: 'OTRO-NEGOCIO', nombre: 'x' }]), r.data.productos, r.data.prodCubos);
ok('lista de otro negocio: queda igual al servidor', clave(t3) === clave(await completo()));

const cj = await api('guardarUsuario', { registro: { usuario: '99990000', nombre: 'Cajera', rol: 'cajero', activo: true }, clave: '5555' }, TOK);
const lg = await api('login', { whatsapp: '99990000', pin: '5555' }, undefined, { dev: 'tel3' });
if (lg.ok && lg.data && lg.data.token) {
  const TC = lg.data.token; let tc = (await api('bootstrap', {}, TC, { dev: 'tel3' })).data.productos;
  r = await api('bootstrap', {}, TC, { dev: 'tel3', pb: app.prodCubos(tc) });
  ok('cajero (sin costos): misma huella, no baja nada', r.ok && r.data.productos.length === 0 && !('costo' in tc[0]), r.error || r.data.prodCubos.length);
} else console.log('  (cajero no se pudo probar:', cj.error || '', lg.error || '', ')');
console.log(`\n${pas} pasadas, ${fal} fallidas`); process.exit(fal ? 1 : 0);
