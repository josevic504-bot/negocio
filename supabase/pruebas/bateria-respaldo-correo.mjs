// Batería: respaldo por correo quincenal (activar con código, tarea respaldoCorreoDia, resumen, adjunto, no repetir, apagar)
// Ejecutar: cd supabase/pruebas && node bateria-respaldo-correo.mjs
import { api, db, srv } from './prueba.mjs';
let pasadas = 0, fallidas = 0;
const ok = (n, c, d) => { if (c) { pasadas++; console.log('✓ ' + n); } else { fallidas++; console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } return !!c; };
const r0 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería Correo', nombre: 'Rosa', giro: 'tienda', whatsapp: '43000088', pin: '1234' });
const TOK = r0.data.token;
await api('guardar', { entidad: 'Clientes', registro: { nombre: 'Don Pedro', telefono: '99887766' } }, TOK);
const NID = db.T.Productos[0] ? db.T.Productos[0].negocio_id : db.T.Clientes[0].negocio_id;
const cli = db.T.Clientes.find(c => c.nombre === 'Don Pedro').id;
const ayer = new Date(Date.now() - 6 * 3600000 - 86400000).toISOString().slice(0, 10);
const con = l => l.map(x => Object.assign({ negocio_id: NID }, x));
db.T.Ventas = (db.T.Ventas || []).concat(con([
  { id: 'V1', numero: 'V-1', fecha: ayer + 'T09:00', total: 1000, isv: 100, costo: 600, saldo: 400, anulada: false, clienteId: cli, metodo: 'Crédito' },
  { id: 'V2', numero: 'V-2', fecha: ayer + 'T10:00', total: 500, isv: 0, costo: 300, saldo: 0, anulada: false, clienteId: cli, metodo: 'Efectivo' },
  { id: 'V3', numero: 'V-X', fecha: ayer + 'T11:00', total: 9999, saldo: 0, anulada: true, clienteId: cli }]));
db.T.Gastos = (db.T.Gastos || []).concat(con([{ id: 'G1', fechaGasto: ayer, monto: 250, categoria: 'Luz', anulado: false }]));
db.props.TAREAS_CLAVE = 'tt';
const lic = () => db.T.Licencias.find(l => l.id === NID);
const correos = () => (db.efectos || []).filter(e => e.correo);
const tarea = () => srv.atender({ tarea: 'respaldoCorreoDia', clave: 'tt' });

{ const x = await api('respCorreoPedir', { correo: 'a@b.co', pin: '1234' }, TOK); ok('sin la función en prueba se rechaza', !x.ok && /todavía no está disponible/.test(x.error || ''), x); }
lic().beta = 'respcorreo';
let r = await api('respCorreoEstado', {}, TOK); ok('estado inicial: apagado', r.ok && r.data.correo === '', r);
r = await api('respCorreoPedir', { correo: 'no-es-correo', pin: '1234' }, TOK); ok('correo inválido se rechaza', !r.ok);
r = await api('respCorreoPedir', { correo: 'rosa@ejemplo.com', pin: '0000' }, TOK); ok('PIN malo se rechaza', !r.ok);
db.efectos = [];
r = await api('respCorreoPedir', { correo: 'Rosa@Ejemplo.com', pin: '1234' }, TOK); ok('pide código', r.ok, r.error);
const mc = correos()[0] && correos()[0].correo, cod = mc && (mc.body.match(/\d{6}/) || [])[0];
ok('el código llega al correo pedido', mc && mc.to === 'rosa@ejemplo.com' && cod, mc);
r = await api('respCorreoConfirmar', { codigo: '000000' }, TOK); ok('código malo se rechaza', !r.ok);
r = await api('respCorreoConfirmar', { codigo: cod }, null); ok('sin sesión se rechaza', !r.ok);
r = await api('respCorreoConfirmar', { codigo: cod }, TOK); ok('código bueno activa', r.ok && r.data.correo === 'rosa@ejemplo.com', r);
ok('Licencias guarda el correo', lic().respCorreo === 'rosa@ejemplo.com', lic());
r = await api('respCorreoEstado', {}, TOK); ok('estado: encendido', r.data.correo === 'rosa@ejemplo.com');
r = await api('respaldo', { pin: '1234' }, TOK); ok('descarga normal no trae cobrar/pagar crudos', r.ok && !('cobrar' in r.data) && !('pagar' in r.data));

db.efectos = [];
let t = await tarea(); ok('esta quincena no envía (se acaba de activar)', t.ok && t.data === 0 && !correos().length, t);
t = await srv.atender({ tarea: 'respaldoCorreoDia', clave: 'mala' }); ok('clave mala se rechaza', !t.ok);
lic().respUltimo = '2000-01-01'; // como si hubiera quedado pendiente la quincena anterior
t = await tarea(); ok('con quincena pendiente envía 1 correo', t.ok && t.data === 1 && correos().length === 1, t);
const e = (correos()[0] || {}).correo || {};
ok('va al correo confirmado', e.to === 'rosa@ejemplo.com');
ok('trae las hojas para el Excel', Array.isArray(e.hojas) && e.hojas.length > 3 && /\.xlsx$/.test(e.archivo || ''));
ok('resumen: ventas 1,500.00 sin la anulada', /1,500\.00/.test(e.htmlBody) && !/9,999/.test(e.htmlBody), e.htmlBody && e.htmlBody.slice(0, 200));
ok('resumen: ganancia bruta 500.00 (1500 − ISV 100 − costo 900)', /500\.00/.test(e.htmlBody));
ok('resumen: gastos 250.00 y 2 ventas', /250\.00/.test(e.htmlBody) && />2</.test(e.htmlBody));
ok('resumen: por cobrar 400.00 con Don Pedro', /400\.00/.test(e.htmlBody) && /Don Pedro/.test(e.htmlBody));
ok('montos sin saltos de línea (&nbsp; y nowrap)', /L&nbsp;1,500\.00/.test(e.htmlBody) && /white-space:nowrap/.test(e.htmlBody));
ok('sin claves ni PIN en el correo', !/pin|hash|salt/i.test(JSON.stringify((e.hojas || []).map(h => h.n))));
ok('marca la quincena como enviada', /^\d{4}-\d\d-(01|15)$/.test(lic().respUltimo) && lic().respUltimo > '2000-01-01', lic());
db.efectos = [];
t = await tarea(); ok('segunda corrida el mismo día no repite', t.ok && t.data === 0 && !correos().length, t);

// Sin movimiento: no se envía pero se marca
lic().respUltimo = '2000-01-01'; db.T.Ventas = []; db.T.Gastos = []; db.efectos = [];
t = await tarea(); ok('sin movimiento no envía', t.ok && t.data === 0 && !correos().length, t);
ok('sin movimiento igual se marca', lic().respUltimo > '2000-01-01');

// Apagar
r = await api('respCorreoApagar', {}, TOK); ok('apagar', r.ok && lic().respCorreo === '' && lic().respUltimo === '', r);
lic().respUltimo = ''; t = await tarea(); ok('apagado no envía', t.ok && t.data === 0);
// Límite de códigos por día
let tope = false; for (let i = 0; i < 6; i++) { const x = await api('respCorreoPedir', { correo: 'rosa@ejemplo.com', pin: '1234' }, TOK); if (!x.ok) tope = true; }
ok('tope diario de códigos', tope);
// Cajero no puede
const cj = await api('guardar', { entidad: 'Usuarios', registro: { nombre: 'Caja', usuario: 'caja', rol: 'cajero', pin: '5555', activo: true } }, TOK);
console.log(fallidas ? `\n${fallidas} fallaron, ${pasadas} bien` : `\nTodo bien: ${pasadas} pruebas`);
process.exit(fallidas ? 1 : 0);
