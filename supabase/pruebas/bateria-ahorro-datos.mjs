// Ahorro de datos (2026-12-20): miniaturas «…_m.jpg» al subir fotos y tienda con huella («igual» si nada cambió)
// Ejecutar: cd supabase/pruebas && node bateria-ahorro-datos.mjs
import { api, db } from './prueba.mjs';
let pas = 0, fal = 0; const ok = (n, c, d) => { if (c) { pas++; console.log('✓', n); } else { fal++; console.log('✗', n, d === undefined ? '' : JSON.stringify(d).slice(0, 300)); } };
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel' } });
const PT = (await api('panelLogin', { clave: 'clave-panel' })).data.token;
const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Boutique Ahorro', nombre: 'Vic', giro: 'tienda', whatsapp: '33445566', pin: '1234' });
const TOK = reg.data.token, NEG = (await api('bootstrap', {}, TOK)).data.negocioId;
await api('cargarEjemplos', {}, TOK);
await api('guardar', { entidad: 'Config', registro: { tienda: 'si' } }, TOK);
const GRANDE = 'data:image/jpeg;base64,' + 'G'.repeat(4000), MINI = 'data:image/jpeg;base64,' + 'M'.repeat(800);
const subidas = () => (db.efectos || []).filter(e => e.subir), borrados = () => (db.efectos || []).filter(e => e.borrar);

// 1) Foto con miniatura
db.efectos = [];
let r = await api('subirFoto', { data: GRANDE, mini: MINI }, TOK);
ok('subirFoto con miniatura responde', r.ok, r.error);
const s = subidas();
ok('se suben 2 archivos: la foto y su miniatura', s.length === 2, s.map(x => x.subir.ruta));
ok('la miniatura queda al lado como «…_m.jpg»', s.length === 2 && s[1].subir.ruta === s[0].subir.ruta.replace(/\.jpg$/, '_m.jpg'), s.map(x => x.subir.ruta));
ok('la miniatura lleva sus propios datos', s.length === 2 && s[1].subir.b64 === 'M'.repeat(800) && s[1].subir.mime === 'image/jpeg');
ok('la dirección devuelta es la de la foto grande', r.ok && /\/archivos\/.+\.jpg$/.test(r.data.foto) && !/_m\.jpg$/.test(r.data.foto), r.data);
const FOTO = r.data.foto;

// 2) Sin miniatura (app vieja) o miniatura inválida: solo la foto
db.efectos = [];
r = await api('subirFoto', { data: GRANDE }, TOK);
ok('app vieja (sin miniatura): solo 1 archivo', r.ok && subidas().length === 1, subidas().map(x => x.subir.ruta));
db.efectos = [];
r = await api('subirFoto', { data: GRANDE, mini: 'data:image/png;base64,AAAA' }, TOK);
ok('miniatura que no es JPEG se ignora', r.ok && subidas().length === 1);
db.efectos = [];
r = await api('subirFoto', { data: GRANDE, mini: 'data:image/jpeg;base64,' + 'M'.repeat(130000) }, TOK);
ok('miniatura demasiado pesada se ignora (la foto sí se guarda)', r.ok && subidas().length === 1);
db.efectos = [];
r = await api('subirFoto', { data: GRANDE, mini: 'data:image/jpeg;base64,AB"C' }, TOK);
ok('miniatura con caracteres raros se ignora', r.ok && subidas().length === 1);

// 3) Al quitar la foto del producto se borran la foto y su miniatura
const prods = (await api('bootstrap', {}, TOK)).data.productos, P = prods[0];
r = await api('guardar', { entidad: 'Productos', registro: { id: P.id, foto: FOTO } }, TOK);
ok('producto guarda la foto', r.ok, r.error);
db.efectos = [];
r = await api('guardar', { entidad: 'Productos', registro: { id: P.id, foto: '' } }, TOK);
const b = borrados().map(x => x.borrar), ruta = FOTO.split('/archivos/')[1];
ok('al quitarla se borra la foto', b.includes(ruta), b);
ok('…y también su miniatura', b.includes(ruta.replace(/\.jpg$/, '_m.jpg')), b);

// 4) Panel: producto rápido con miniatura
db.efectos = [];
r = await api('panelProductoUno', { negocio: NEG, nombre: 'Camisa azul', categoria: 'Ropa', precio: 250, foto: GRANDE, mini: MINI }, undefined, { panel: PT });
ok('Panel: producto rápido con foto y miniatura', r.ok && r.data.foto && subidas().length === 2 && /_m\.jpg$/.test(subidas()[1].subir.ruta), r.error || subidas().map(x => x.subir.ruta));

// 5) Tienda: huella
let t1 = await api('tiendaInfo', { negocio: NEG });
ok('tiendaInfo trae su huella «ver»', t1.ok && /^[0-9a-f]{24}$/.test(t1.data.ver), t1.data && t1.data.ver);
const kbLlena = JSON.stringify(t1.data).length;
let t2 = await api('tiendaInfo', { negocio: NEG, ver: t1.data.ver });
ok('misma huella y nada cambió → «igual»', t2.ok && t2.data.igual === 1 && t2.data.ver === t1.data.ver && !t2.data.productos, t2.data);
ok('«igual» trae la fecha de hoy', t2.ok && t2.data.hoy === t1.data.hoy);
const kbIgual = JSON.stringify(t2.data).length;
ok('«igual» pesa menos de 1 KB', kbIgual < 1024, kbIgual);
console.log(`   tamaño: tienda completa ${kbLlena} bytes · «igual» ${kbIgual} bytes`);
let t3 = await api('tiendaInfo', { negocio: NEG, ver: 'otrahuella' });
ok('huella distinta → tienda completa', t3.ok && Array.isArray(t3.data.productos) && t3.data.ver === t1.data.ver);
ok('sin huella (página vieja) → tienda completa como antes', (await api('tiendaInfo', { negocio: NEG })).data.productos.length === t1.data.productos.length);
// Cambia un precio → huella nueva y tienda completa
await api('guardar', { entidad: 'Productos', registro: { id: P.id, precio: Number(P.precio) + 5 } }, TOK);
let t4 = await api('tiendaInfo', { negocio: NEG, ver: t1.data.ver });
ok('cambió un precio → tienda completa con huella nueva', t4.ok && !t4.data.igual && t4.data.ver !== t1.data.ver && t4.data.productos.find(p => p.id === P.id).precio == Number(P.precio) + 5, t4.data && t4.data.ver);
// Una venta cambia la existencia → huella nueva
const V = t4.data.productos.find(p => p.max > 0);
await api('venta', { items: [{ productoId: V.id, cantidad: 1, precio: V.precio }], metodo: 'Efectivo', recibido: V.precio, clave: 'v1' }, TOK);
let t5 = await api('tiendaInfo', { negocio: NEG, ver: t4.data.ver });
ok('una venta cambió la existencia → tienda completa', t5.ok && !t5.data.igual && t5.data.ver !== t4.data.ver);
// Cambia el logo → huella nueva
await api('guardar', { entidad: 'Config', registro: { logo: 'data:image/jpeg;base64,' + 'L'.repeat(300) } }, TOK);
let t6 = await api('tiendaInfo', { negocio: NEG, ver: t5.data.ver });
ok('cambió el logo → tienda completa', t6.ok && !t6.data.igual && /^data:image/.test(t6.data.negocio.logo));
// Tienda cerrada sigue avisando aunque mande huella
await api('guardar', { entidad: 'Config', registro: { tienda: 'no' } }, TOK);
let t7 = await api('tiendaInfo', { negocio: NEG, ver: t6.data.ver });
ok('tienda apagada → sigue saliendo TIENDA_CERRADA', !t7.ok && /^TIENDA_CERRADA\|/.test(t7.error), t7.error);
console.log(`\n${pas} pasadas, ${fal} fallidas`); process.exit(fal ? 1 : 0);
