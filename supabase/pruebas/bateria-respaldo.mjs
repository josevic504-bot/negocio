// Batería: respaldo descargable (Ajustes › Mi cuenta › Descargar respaldo): sin fotos ni claves, 12 meses, movimientos por cliente, PIN, tope diario
// Ejecutar: cd supabase/pruebas && node bateria-respaldo.mjs
import { api, db } from './prueba.mjs';
let pasadas = 0, fallidas = 0;
const ok = (n, c, d) => { if (c) { pasadas++; console.log('✓ ' + n); } else { fallidas++; console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } return !!c; };
const r0 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería Respaldo', nombre: 'Rosa', giro: 'tienda', whatsapp: '43000077', pin: '1234' });
const TOK = r0.data.token, G = (e, reg) => api('guardar', { entidad: e, registro: reg }, TOK);
await G('Productos', { nombre: 'Arroz 1 lb', categoria: 'Granos', precio: 18, costo: 14, stock: 50, tipo: 'producto' });
await G('Clientes', { nombre: 'Don Pedro', telefono: '99887766' });
db.T.Productos.forEach(p => { p.foto = 'https://x/foto-secreta.jpg'; });
const NID = db.T.Productos[0].negocio_id;
const cli = db.T.Clientes.find(c => c.nombre === 'Don Pedro').id;
const hoy = new Date().toISOString().slice(0, 10);
const con = l => l.map(x => Object.assign({ negocio_id: NID }, x));
const cli2 = 'CL2';
db.T.Clientes = db.T.Clientes.concat(con([{ id: cli2, nombre: 'Doña Marta', telefono: '99001122', activo: true }]));
db.T.Ventas = (db.T.Ventas || []).concat(con([
  { id: 'VV1', numero: 'V-OLD1', fecha: '2024-01-10T10:00', total: 100, saldo: 0, anulada: false, clienteId: cli, metodo: 'Crédito', usuarioId: '' },
  { id: 'VV2', numero: 'V-OLD2', fecha: '2024-02-10T10:00', total: 500, saldo: 450, anulada: false, clienteId: cli, metodo: 'Crédito' },
  { id: 'VV3', numero: 'V-NEW', fecha: hoy + 'T09:00', total: 300, saldo: 100, anulada: false, clienteId: cli, metodo: 'Crédito', recibido: 100 },
  { id: 'VV4', numero: 'V-ANU', fecha: hoy + 'T09:30', total: 999, saldo: 0, anulada: true, clienteId: cli },
  { id: 'VV5', numero: 'V-CONTADO', fecha: hoy + 'T10:00', total: 80, saldo: 0, anulada: false, clienteId: cli2, metodo: 'Efectivo', recibido: 80 },
  { id: 'VV6', numero: 'V-MORA', fecha: hoy + 'T10:30', total: 1000, saldo: 1060, anulada: false, clienteId: cli2, metodo: 'Crédito' }]));
// Abono viejo (hace 2 años) de 50 aplicado a la venta vieja que sigue con saldo; abono nuevo de 100 aplicado a V-NEW; un anticipo sin aplicar
db.T.Abonos = (db.T.Abonos || []).concat(con([
  { id: 'AB0', fecha: '2024-03-01T11:00', clienteId: cli, monto: 50, metodo: 'Efectivo', aplicado: JSON.stringify([{ id: 'VV2', numero: 'V-OLD2', monto: 50 }]), anulado: false },
  { id: 'AB1', fecha: hoy + 'T11:00', clienteId: cli, monto: 100, metodo: 'Efectivo', aplicado: JSON.stringify([{ id: 'VV3', numero: 'V-NEW', monto: 100 }]), anulado: false },
  { id: 'AB2', fecha: hoy + 'T12:00', clienteId: cli, monto: 700, metodo: 'Efectivo', aplicado: '[]', anulado: false, ref: 'COT1' }]));
db.T.Cuentas = (db.T.Cuentas || []).concat(con([{ id: 'C1', plataforma: 'Netflix', nombre: 'c1', correo: 'a@b.c', clave: 'SUPERSECRETA', perfiles: 5 }]));

db.T.Productos = db.T.Productos.concat(con([{ id: 'PX1', nombre: 'Producto ELIMINADO', categoria: 'X', precio: 1, costo: 1, stock: 0, tipo: 'producto', activo: false }]));
db.T.Clientes = db.T.Clientes.concat(con([{ id: 'CX1', nombre: 'Cliente ELIMINADO', activo: false }, { id: 'CX2', nombre: 'Cliente inactivo con saldo', activo: false }]));
db.T.Ventas = db.T.Ventas.concat(con([{ id: 'VX2', numero: 'V-CX2', fecha: hoy + 'T08:00', total: 50, saldo: 50, anulada: false, clienteId: 'CX2', metodo: 'Crédito' }]));
let r = await api('respaldo', { pin: '0000' }, TOK);
ok('PIN malo: se rechaza', !r.ok, r.error);
r = await api('respaldo', { pin: '1234' });
ok('sin sesión: se rechaza', !r.ok);
r = await api('respaldo', { pin: '1234' }, TOK);
ok('PIN bueno: entrega hojas', r.ok && Array.isArray(r.data.hojas) && r.data.hojas.length > 0, r.error);
const H = n => (r.data.hojas.find(h => h.n === n) || { filas: [] }).filas;
const todo = JSON.stringify(r.data);
ok('productos eliminados no salen', !H('Productos').some(p => p.nombre === 'Producto ELIMINADO'));
ok('clientes eliminados sin saldo no salen', !H('Clientes').some(c => c.nombre === 'Cliente ELIMINADO'));
ok('cliente inactivo con saldo sí sale', H('Clientes').some(c => c.nombre === 'Cliente inactivo con saldo'));
ok('Productos con nombre', H('Productos').some(p => p.nombre === 'Arroz 1 lb'));
ok('sin fotos', !/foto-secreta/.test(todo) && H('Productos').every(p => !('foto' in p)));
ok('la cuenta de streaming sale, sin su clave', H('Cuentas').some(c => c.plataforma === 'Netflix') && !/SUPERSECRETA/.test(todo) && H('Cuentas').every(c => !('clave' in c)));
ok('sin PIN, hash ni sal de usuarios', !/"hash"|"salt"/.test(todo));
const nums = H('Ventas').map(v => v.numero);
ok('venta reciente incluida', nums.includes('V-NEW'), nums);
ok('venta vieja pagada fuera (más de 12 meses)', !nums.includes('V-OLD1'), nums);
ok('venta vieja con saldo se conserva', nums.includes('V-OLD2'), nums);
ok('nums incluye contado y mora', nums.includes('V-CONTADO') && nums.includes('V-MORA'), nums);
ok('desde = hace 12 meses', /^\d{4}-\d{2}-01$/.test(r.data.desde), r.data.desde);
ok('Config sin claves internas', !(r.data.hojas.find(h => h.n === 'Config') || { filas: [] }).filas.some(x => /^sys|clave|pin/i.test(x.clave)));
const mv = H('Movimientos clientes');
ok('hoja de movimientos por cliente existe', mv.length > 0, r.data.hojas.map(h => h.n));
const deP = mv.filter(m => m.Cliente === 'Don Pedro'), deM = mv.filter(m => m.Cliente === 'Doña Marta');
ok('movimientos de Don Pedro: la venta anulada no aparece', !mv.some(m => /V-ANU/.test(m.Documento)));
ok('saldo final de Don Pedro = lo que debe en Por cobrar (450 de la vieja + 100 de V-NEW = 550)', deP.length && deP[deP.length - 1].Saldo === 550, deP.map(m => [m.Documento, m.Cargo, m.Abono, m.Saldo]));
const fin = {}; mv.forEach(m => { fin[m.Cliente] = m.Saldo; });
ok('INVARIANTE: el saldo final de cada cliente = su Total en Por cobrar', H('Por cobrar').every(x => fin[x.Nombre] === x.Total) && Object.keys(fin).every(k => (H('Por cobrar').find(x => x.Nombre === k) || { Total: 0 }).Total === fin[k]), { fin, pc: H('Por cobrar').map(x => [x.Nombre, x.Total]) });
ok('Por cobrar de Don Pedro dice lo mismo', (H('Por cobrar').find(x => x.Nombre === 'Don Pedro') || {}).Total === 550, H('Por cobrar'));
ok('el abono viejo (fuera de los 12 meses) sí aparece para cuadrar la venta vieja', deP.some(m => m.Documento === 'Abono' && m.Abono === 50), deP);
ok('lo pagado al vender aparece como abono (100 de V-NEW)', deP.some(m => m.Documento === 'Pagado al vender' && m.Abono === 100), deP);
ok('el anticipo sin aplicar no mueve el saldo del estado de cuenta', !deP.some(m => m.Abono === 700), deP);
ok('venta de contado: entra y sale, el saldo queda en 1060 con la mora', deM.some(m => /V-CONTADO/.test(m.Documento)) && deM[deM.length - 1].Saldo === 1060, deM.map(m => [m.Documento, m.Cargo, m.Abono, m.Saldo]));
ok('la mora/ajuste se muestra como cargo', deM.some(m => m.Documento === 'Mora y ajustes' && m.Cargo === 60), deM);
ok('Ventas trae el nombre del cliente', H('Ventas').some(v => v.numero === 'V-NEW' && v.Cliente === 'Don Pedro'), H('Ventas')[0]);
ok('Abonos trae el nombre del cliente', H('Abonos').every(a => a.Cliente === 'Don Pedro'), H('Abonos')[0]);
ok('Clientes trae su saldo por cobrar', (H('Clientes').find(c => c.nombre === 'Don Pedro') || {})['Saldo por cobrar'] === 550, H('Clientes'));
ok('Inventario actual con total', (H('Inventario actual').slice(-1)[0] || {}).Producto === 'TOTAL', H('Inventario actual'));
ok('Inventario trae el nombre del producto', H('Inventario').every(i => i.Producto === 'Arroz 1 lb'), H('Inventario')[0]);
ok('hoja Usuarios: nombres y roles, sin PIN ni sal', H('Usuarios').length >= 1 && H('Usuarios').every(x => !('hash' in x) && !('salt' in x)), H('Usuarios'));
ok('cuenta los respaldos que quedan hoy', r.data.quedan === 2, r.data.quedan);
r = await api('respaldo', { pin: '1234' }, TOK); r = await api('respaldo', { pin: '1234' }, TOK);
ok('el 3.º del día todavía pasa', r.ok, r.error);
r = await api('respaldo', { pin: '1234' }, TOK);
ok('el 4.º del día se frena', !r.ok && /3 respaldos hoy/.test(r.error), r.error);
await api('guardarUsuario', { registro: { nombre: 'Cajero', usuario: '9911-4400', rol: 'cajero' }, clave: '5555' }, TOK);
const lg = await api('login', { whatsapp: '99114400', pin: '5555' });
r = await api('respaldo', { pin: '5555' }, lg.data && lg.data.token);
ok('el cajero no puede', !r.ok, r.error);
console.log(`\n==== RESULTADO: ${pasadas} pasadas · ${fallidas} fallidas ====`);
process.exit(fallidas ? 1 : 0);
