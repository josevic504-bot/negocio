// Batería: el dueño carga productos desde Excel (Productos › Cargar desde Excel), incluido el Excel de Treinta, y deshace la carga
// Ejecutar: cd supabase/pruebas && node bateria-importar-negocio.mjs
import { api, db } from './prueba.mjs';
let pasadas = 0, fallidas = 0; const fallos = [];
const ok = (n, c, d) => { if (c) { pasadas++; console.log('✓ ' + n); } else { fallidas++; fallos.push(n); console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } return !!c; };
const sec = t => console.log('\n── ' + t + ' ──');

const r0 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería Andrés', nombre: 'Andrés', giro: 'tienda', whatsapp: '43000001', pin: '1234' });
const TOK = r0.data.token;
const G = (e, reg) => api('guardar', { entidad: e, registro: reg }, TOK);
const arroz = (await G('Productos', { nombre: 'Arroz 1 lb', categoria: 'Granos', precio: 18, costo: 14, stock: 50, tipo: 'producto' })).data;
// Filas tal como las arma la app con el Excel de Treinta (Código del producto, Nombre, Categoría, Notas, Cant., Costo unitario, Precio unitario)
const filas = [
  { _fila: 9, nombre: 'Refesco medio litro', existencia: 2, costo: 15, precio: 17 },
  { _fila: 10, codigo: 'CF-01', nombre: 'Café molido 200 g', categoria: 'Abarrotes', descripcion: 'Bolsa', existencia: 10, costo: 38, precio: 45 },
  { _fila: 11, nombre: 'Arroz 1 lb', existencia: 40, costo: 15, precio: 20 },
  { _fila: 12, nombre: 'Producto sin precio', existencia: 3, costo: 5 }
];

sec('Permisos');
const cj = await api('guardarUsuario', { registro: { nombre: 'Cajero', usuario: '9911-4400', rol: 'cajero' }, clave: '5555' }, TOK);
const lg = await api('login', { whatsapp: '99114400', pin: '5555' });
const TCAJ = lg.ok && (lg.data.token || (lg.data.negocios && null));
console.log('   (token cajero:', !!TCAJ, lg.ok ? '' : lg.error, ')');
let r = TCAJ ? await api('importarProductos', { filas, revisar: true, catDefecto: 'Varios' }, TCAJ) : { ok: false, error: 'sin cajero' };
ok('el cajero no puede cargar', !r.ok, r.error);

sec('Revisar');
r = await api('importarProductos', { filas, revisar: true, catDefecto: 'Varios' }, TOK);
ok('revisar: 2 nuevos, 1 se actualiza, 1 con error', r.ok && r.data.nuevos === 2 && r.data.actualizados === 1 && r.data.errores.length === 1, r.data || r.error);
ok('revisar: sin categoría queda en «Varios»', r.ok && r.data.lista.find(x => x.nombre === 'Refesco medio litro').categoria === 'Varios');
ok('revisar: no guarda nada', db.T.Productos.filter(p => p.nombre === 'Refesco medio litro').length === 0);

sec('Cargar');
r = await api('importarProductos', { filas, catDefecto: 'Varios' }, TOK);
ok('carga 3 productos', r.ok && r.data.cargados === 3, r.data || r.error);
const ref = db.T.Productos.find(p => p.nombre === 'Refesco medio litro');
ok('refresco: precio 17, costo 15, existencia 2, «Varios»', ref && ref.precio === 17 && ref.costo === 15 && Number(ref.stock) === 2 && ref.categoria === 'Varios', ref);
const caf = db.T.Productos.find(p => p.nombre === 'Café molido 200 g');
ok('café: código y descripción', caf && caf.codigo === 'CF-01' && caf.descripcion === 'Bolsa', caf);
let ar = db.T.Productos.find(p => p.id === arroz.id);
ok('arroz existente: se actualiza (precio 20, existencia 40), no se duplica', ar.precio === 20 && Number(ar.stock) === 40 && db.T.Productos.filter(p => p.nombre === 'Arroz 1 lb').length === 1, ar);
ok('responde la lista para deshacer (2 nuevos + 1 con su estado anterior)', r.ok && r.data.deshacer.length === 3 && r.data.deshacer.filter(x => x.nuevo).length === 2 && r.data.deshacer.find(x => x.id === arroz.id).antes.precio === 18);
ok('responde los productos para la app', r.ok && Array.isArray(r.data.productos));
const lista = r.data.deshacer;

sec('Deshacer');
// El café se vendió después de la carga: no se borra, se desactiva
await api('venta', { items: [{ productoId: caf.id, cantidad: 1, precio: 45 }], metodo: 'Efectivo', recibido: 45, clave: 'imp1' }, TOK);
r = await api('importarDeshacer', { lista }, TOK);
ok('deshacer ok', r.ok, r.error);
ok('refresco (sin movimientos) se borra', !db.T.Productos.some(p => p.nombre === 'Refesco medio litro'));
ok('café (ya vendido) se desactiva', db.T.Productos.find(p => p.id === caf.id).activo === false);
ar = db.T.Productos.find(p => p.id === arroz.id);
ok('arroz vuelve a precio 18, costo 14 y existencia 50', ar.precio === 18 && ar.costo === 14 && Number(ar.stock) === 50, ar);
r = TCAJ ? await api('importarDeshacer', { lista }, TCAJ) : { ok: false };
ok('el cajero no puede deshacer', !r.ok);

sec('Volver a cargar reactiva');
r = await api('importarProductos', { filas: [filas[1]], catDefecto: 'Varios' }, TOK);
ok('el café desactivado vuelve a quedar activo', r.ok && db.T.Productos.find(p => p.id === caf.id).activo === true, db.T.Productos.find(p => p.id === caf.id));

sec('Panel Molina sigue igual');
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel' } });
const PT = (await api('panelLogin', { clave: 'clave-panel' })).data.token;
const neg = db.T.Licencias[0].id;
r = await api('panelImportar', { negocio: neg, filas: [{ _fila: 2, nombre: 'Jabón', categoria: 'Limpieza', precio: 25, existencia: 6 }] }, undefined, { panel: PT });
ok('panelImportar carga y no devuelve lista de deshacer ni productos', r.ok && r.data.cargados === 1 && r.data.deshacer === undefined && r.data.productos === undefined, r.data || r.error);

console.log(`\n== ${pasadas} pasadas · ${fallidas} fallidas ==`);
if (fallidas) { fallos.forEach(f => console.log('  ✗ ' + f)); process.exit(1); }
