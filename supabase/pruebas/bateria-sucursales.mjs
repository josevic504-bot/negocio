// Batería: sucursales (función en prueba «sucursales»)
// Ejecutar: cd supabase/pruebas && node bateria-sucursales.mjs
import { api, db } from './prueba.mjs';
let pasadas = 0, fallidas = 0;
const ok = (n, c, d) => { if (c) { pasadas++; console.log('✓ ' + n); } else { fallidas++; console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } return !!c; };

// ---------- Tarea 1: locales y usuarios asignados ----------
const r0 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Moto Repuestos Javi', nombre: 'Javier', giro: 'repuestos', whatsapp: '43000088', pin: '1234' });
const TOK = r0.data.token;
await api('cargarEjemplos', {}, TOK);
const NID = (await api('bootstrap', {}, TOK)).data.negocioId;
const lic = () => db.T.Licencias.find(l => l.id === NID);
const filas = t => (db.T[t] || []).filter(x => x.negocio_id === NID);

let r = await api('guardarSucursales', { lista: [{ nombre: 'Centro', activa: true }] }, TOK);
ok('sin la función: guardarSucursales se rechaza', !r.ok, r);
ok('sin la función: bootstrap no trae sucursales', !((await api('bootstrap', {}, TOK)).data.sucursales || []).length);

lic().beta = 'sucursales';
r = await api('guardarSucursales', { lista: [{ nombre: 'Sucursal Centro', activa: true }] }, TOK);
ok('crea S1', r.ok && r.data[0].id === 'P' && r.data[1].id === 'S1' && r.data[1].nombre === 'Sucursal Centro', r);
r = await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: true }, { nombre: 'Sucursal Norte', activa: true }], nomPrincipal: 'Casa matriz' }, TOK);
ok('agrega S2 y renombra la principal', r.ok && r.data.length === 3 && r.data[2].id === 'S2' && r.data[0].nombre === 'Casa matriz', r);
r = await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: true }, { id: 'S2', nombre: 'Sucursal Norte', activa: false }], nomPrincipal: 'Principal' }, TOK);
ok('desactivar S2 la saca de la lista', r.ok && r.data.length === 2, r);
r = await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: true }, { nombre: 'Otra', activa: true }] }, TOK);
ok('una nueva no reusa el id S2', r.ok && r.data[2] && r.data[2].id === 'S3', r);
await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'Sucursal Centro', activa: true }, { id: 'S3', nombre: 'Otra', activa: false }] }, TOK);
const b0 = (await api('bootstrap', {}, TOK)).data;
ok('bootstrap trae P y S1', (b0.sucursales || []).map(s => s.id).join(',') === 'P,S1', b0.sucursales);

r = await api('guardarUsuario', { registro: { nombre: 'Kevin', usuario: '99001122', rol: 'cajero', tienda: 'S1' }, clave: '5555' }, TOK);
ok('crea a Kevin', r.ok, r);
const kev = filas('Usuarios').find(u => u.nombre === 'Kevin');
ok('Kevin queda en S1', kev && kev.sucursal === 'S1', kev && kev.sucursal);
r = await api('guardarUsuario', { registro: { nombre: 'Ana', usuario: '99001133', rol: 'cajero', tienda: 'P' }, clave: '5555' }, TOK);
ok('Ana queda fija en la principal', r.ok && filas('Usuarios').find(u => u.nombre === 'Ana').sucursal === 'P', r);
const TK = (await api('login', { whatsapp: '99001122', pin: '5555' })).data.token;
r = await api('tiendas', {}, TK);
ok('Kevin solo ve su local', r.ok && r.data.tiendas.length === 1 && r.data.tiendas[0].id === 'S1' && r.data.tiendas[0].nombre === 'Sucursal Centro', r.data);
r = await api('tiendas', {}, TOK);
ok('el dueño ve P y S1', r.ok && r.data.tiendas.map(t => t.id).join(',') === 'P,S1', r.data);
await api('guardarUsuario', { registro: { nombre: 'Rosa', usuario: '99001144', rol: 'cajero' }, clave: '5555' }, TOK);
const TR = (await api('login', { whatsapp: '99001144', pin: '5555' })).data.token;
r = await api('tiendas', {}, TR);
ok('un cajero sin local asignado trabaja en la principal', r.ok && r.data.tiendas.length === 1 && r.data.tiendas[0].id === 'P', r.data);
r = await api('guardarSucursales', { lista: [{ id: 'S1', nombre: 'X', activa: true }] }, TK);
ok('Kevin no puede guardar sucursales', !r.ok);

// Con 2 giros no hay sucursales
const r2 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Dos Giros', nombre: 'Luis', giro: 'boutique', whatsapp: '43000099', pin: '1234' });
const T2 = r2.data.token, N2 = (await api('bootstrap', {}, T2)).data.negocioId;
db.T.Licencias.find(l => l.id === N2).giros = 'streaming'; db.T.Licencias.find(l => l.id === N2).beta = 'sucursales';
r = await api('guardarSucursales', { lista: [{ nombre: 'Centro', activa: true }] }, T2);
ok('con 2 giros no hay sucursales', !r.ok, r);

console.log(`\n${pasadas} pasadas, ${fallidas} fallidas`);
process.exit(fallidas ? 1 : 0);
