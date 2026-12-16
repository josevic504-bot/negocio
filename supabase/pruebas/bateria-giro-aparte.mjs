// Batería: productos por giro (función en prueba «giroaparte»)
// Ejecutar: cd supabase/pruebas && node bateria-giro-aparte.mjs
import { api, db } from './prueba.mjs';
let si = 0; const no = [];
const ok = (n, c, d) => { if (c) { si++; console.log('✓ ' + n); } else { no.push(n); console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 400) : '')); } };
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel' } });
const PT = (await api('panelLogin', { clave: 'clave-panel' })).data.token, P = (a, d) => api(a, d, undefined, { panel: PT });
let wa = 32000000;
async function negocio(giro, beta) {
  const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Neg ' + wa, nombre: 'Dueño', giro, whatsapp: String(wa++), pin: '1234' });
  const tok = r.data.token, neg = (await api('bootstrap', {}, tok)).data.negocioId;
  if (beta) await P('panelBeta', { clave: 'giroaparte', id: neg, on: true });
  return { tok, neg };
}
const bs = async t => (await api('bootstrap', {}, t)).data, act = l => l.filter(p => p.activo).map(p => p.nombre).sort();
const nuevo = (t, o) => api('guardar', { entidad: 'Productos', registro: Object.assign({ nombre: 'X', categoria: 'General', precio: 10, costo: 5, stock: 4, tipo: 'producto' }, o) }, t);
const enBase = neg => db.T.Productos.filter(p => p.negocio_id === neg || p._neg === neg || true);

console.log('\n── Cuenta como la de Salvador: muchos cambios antes de encender la función ──');
const A = await negocio('belleza', false);
await api('cargarEjemplos', {}, A.tok);
for (const g of ['tienda', 'variedades', 'ferreteria', 'comida', 'boutique', 'tienda']) await api('cambiarGiro', { giro: g, ejemplos: true, desactivar: true }, A.tok);
await nuevo(A.tok, { nombre: 'Aceite 750 ml', categoria: 'Abarrotes', codigo: '7423382501393', precio: 99, stock: 15 });
const le = await nuevo(A.tok, { nombre: 'Leche sula', categoria: 'Lácteos', stock: 10 });
const ap = await nuevo(A.tok, { nombre: 'Apagado a mano', categoria: 'Snacks' }); await api('guardar', { entidad: 'Productos', registro: { id: ap.data.id, activo: false } }, A.tok);
let b = await bs(A.tok); const totalAntes = b.productos.length;
ok('antes: las categorías de todos los giros se acumulan', new Set(b.productos.map(p => p.categoria)).size > 12);
ok('sin la función, la app no recibe gAparte', b.gAparte === undefined);
ok('sin la función, giroPreparar se rechaza', !(await api('giroPreparar', {}, A.tok)).ok);
await P('panelBeta', { clave: 'giroaparte', id: A.neg, on: true });
b = await bs(A.tok); ok('encendida: pide preparar el giro actual', b.gAparte && !b.gAparte.sem.includes('tienda'), b.gAparte);
let r = await api('giroPreparar', {}, A.tok);
ok('preparar: 3 de prueba + los suyos', r.ok && JSON.stringify(act(r.data.productos)) === JSON.stringify(['Aceite 750 ml', 'Arroz 1 lb', 'Frijoles rojos 1 lb', 'Leche sula', 'Refresco 2 L'].sort()), r.error || act(r.data.productos));
const catsT = [...new Set(r.data.productos.map(p => p.categoria))];
ok('solo quedan categorías de pulpería', catsT.every(c => ['Abarrotes', 'Bebidas', 'Lácteos', 'Snacks', 'Limpieza'].includes(c)), catsT);
ok('no se borró ningún producto en la base', db.T.Productos.length >= totalAntes);
ok('preparar otra vez no duplica', act((await api('giroPreparar', {}, A.tok)).data.productos).length === 5);

console.log('\n── Ir y volver ──');
r = await api('cambiarGiro', { giro: 'ferreteria' }, A.tok);
ok('ferretería: solo sus 3 de prueba', r.ok && JSON.stringify(act(r.data.productos)) === JSON.stringify(['Cemento bolsa 42.5 kg', 'Foco LED 9 W', 'Martillo de uña 16 oz']), r.error || act(r.data.productos));
ok('ferretería: categorías solo de ferretería', r.data.productos.every(p => ['Herramientas', 'Electricidad', 'Plomería', 'Pintura', 'Construcción'].includes(p.categoria)), r.data.productos.map(p => p.categoria));
ok('avisa 5 guardados en pulpería', r.data.gAparte.n.tienda === 5, r.data.gAparte.n);
ok('bootstrap tampoco manda los guardados', (await bs(A.tok)).productos.every(p => !String(p.giro).startsWith('~') && p.nombre !== 'Leche sula'));
const pc = await api('parcial', { p: [le.data.id] }, A.tok); ok('otro teléfono: el guardado se quita', pc.data.ids.length === 1 && pc.data.productos.length === 0);
ok('mismo código de barras permitido en otro giro', (await nuevo(A.tok, { nombre: 'Aceite 750 ml', categoria: 'Lubricantes', codigo: '7423382501393' })).ok);
ok('código repetido dentro del giro se rechaza', !(await nuevo(A.tok, { nombre: 'Otro', codigo: '7423382501393' })).ok);
const cem = (await bs(A.tok)).productos.find(p => /^Cemento/.test(p.nombre));
await api('guardar', { entidad: 'Productos', registro: { id: cem.id, precio: 260 } }, A.tok);
const mar = (await bs(A.tok)).productos.find(p => /^Martillo/.test(p.nombre)); await api('eliminar', { entidad: 'Productos', id: mar.id }, A.tok);
const foco = (await bs(A.tok)).productos.find(p => /^Foco/.test(p.nombre));
const v = await api('venta', { items: [{ productoId: foco.id, cantidad: 2, precio: foco.precio }], metodo: 'Efectivo', pagado: foco.precio * 2, tipo: 'contado' }, A.tok); ok('venta en ferretería', v.ok, v.error);
r = await api('cambiarGiro', { giro: 'tienda' }, A.tok);
const L = r.data.productos, le2 = L.find(p => p.id === le.data.id), ac2 = L.find(p => p.codigo === '7423382501393');
ok('vuelve a pulpería con los 5', act(L).length === 5, act(L));
ok('con su precio, existencia y código', le2 && le2.stock === 10 && ac2 && ac2.precio === 99 && ac2.stock === 15 && ac2.categoria === 'Abarrotes', [le2, ac2]);
ok('el que apagó a mano sigue apagado', L.find(p => p.id === ap.data.id).activo === false);
ok('no vuelve a cargar ejemplos', r.data.agregados === 0);
if (v.ok) { const an = await api('anularVenta', { id: v.data.venta.id, motivo: 'prueba' }, A.tok); ok('anular desde otro giro una venta de ferretería', an.ok && an.data.productos.every(p => !/^Foco/.test(p.nombre)), an.error); }
r = await api('cambiarGiro', { giro: 'ferreteria' }, A.tok);
ok('ferretería conserva lo editado y lo borrado', r.data.productos.find(p => p.id === cem.id).precio === 260 && !act(r.data.productos).some(n => /^Martillo/.test(n)), act(r.data.productos));
ok('existencia devuelta al anular', r.data.productos.find(p => p.id === foco.id).stock === foco.stock, r.data.productos.find(p => p.id === foco.id).stock);

console.log('\n── Los 22 giros ──');
const B = await negocio('tienda', true); await api('giroPreparar', {}, B.tok);
const ids = (await bs(B.tok)).giros.map(g => [g.id, g.cats]); const mal = []; let acum = [];
for (const [g, cats] of ids.concat([ids[0]])) { const x = await api('cambiarGiro', { giro: g }, B.tok); const p = x.ok ? x.data.productos : []; if (p.filter(y => y.activo).length !== 3 || !p.every(y => cats.includes(y.categoria))) mal.push([g, x.error, act(p), p.map(y => y.categoria)]); if (x.ok && x.data.productos.length > 3) acum.push(g); }
ok(ids.length + ' giros: 3 artículos y categorías propias en cada uno', !mal.length && ids.length === 22, mal);
ok('segunda vuelta: no crea nada', await (async () => { const n = db.T.Productos.length; for (const [g] of ids) await api('cambiarGiro', { giro: g }, B.tok); return db.T.Productos.length === n; })());
const cfg = await api('guardar', { entidad: 'Config', registro: { tienda: 'si' } }, B.tok), ti = await api('tiendaInfo', { negocio: B.neg });
ok('tienda en línea: solo los del giro actual', ti.ok && ti.data.productos.length === 3, ti.error || ti.data.productos.map(p => p.nombre));

console.log('\n── Los demás negocios no cambian ──');
const C = await negocio('tienda', false); await api('cargarEjemplos', {}, C.tok);
r = await api('cambiarGiro', { giro: 'ferreteria', ejemplos: true, desactivar: false }, C.tok);
ok('sin la función: conserva los 8 + 8 a la vista, como siempre', act(r.data.productos).length === 16 && r.data.gAparte === undefined, act(r.data.productos).length);
r = await api('cambiarGiro', { giro: 'tienda', ejemplos: true, desactivar: true }, C.tok);
ok('sin la función: desactivar sigue igual', r.data.desactivados === 8);
console.log('\n' + si + ' pasadas · ' + no.length + ' fallidas' + (no.length ? ': ' + no.join(' | ') : '')); process.exit(no.length ? 1 : 0);
