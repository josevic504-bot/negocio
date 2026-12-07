// Batería: apertura de caja (función en prueba «apertura»)
// Ejecutar: cd supabase/pruebas && node bateria-apertura-caja.mjs
import { api, db } from './prueba.mjs';
let pasadas = 0, fallidas = 0;
const ok = (n, c, d) => { if (c) { pasadas++; console.log('✓ ' + n); } else { fallidas++; console.log('✗ ' + n + (d !== undefined ? ' → ' + JSON.stringify(d).slice(0, 300) : '')); } return !!c; };
const espera = ms => new Promise(r => setTimeout(r, ms));
const r0 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería Apertura', nombre: 'Rosa', giro: 'tienda', whatsapp: '43000077', pin: '1234' });
const TOK = r0.data.token;
const NID = r0.data.negocio || (db.T.Licencias[db.T.Licencias.length - 1] || {}).id;
const lic = () => db.T.Licencias.find(l => l.id === NID);
r0.c = await api('guardar', { entidad: 'Config', registro: { fondoCaja: '500' } }, TOK); if (!r0.c.ok) console.log('config', r0.c.error);

let r = await api('caja', {}, TOK);
ok('sin la función en prueba: no trae apertura y el fondo es el de Ajustes', r.ok && !r.data.aperturaOn && r.data.fondo === 500, r.data && { f: r.data.fondo, on: r.data.aperturaOn });
r = await api('abrirCaja', { fondo: 450 }, TOK); ok('sin la función en prueba se rechaza', !r.ok && /todavía no está disponible/.test(r.error || ''), r);
let i = await api('inicio', {}, TOK); ok('Inicio sin la función: sin aviso', i.ok && !i.data.cajaSinAbrir, i.data && i.data.cajaSinAbrir);

lic().beta = 'apertura';
r = await api('caja', {}, TOK);
ok('con la función: caja sin abrir', r.ok && r.data.aperturaOn && r.data.apertura === null && r.data.fondoCfg === 500 && r.data.fondo === 500, r.data && { on: r.data.aperturaOn, ap: r.data.apertura, f: r.data.fondo });
i = await api('inicio', {}, TOK); ok('Inicio avisa que la caja no está abierta', i.ok && i.data.cajaSinAbrir === 1, i.data && i.data.cajaSinAbrir);
r = await api('abrirCaja', { fondo: -5 }, TOK); ok('monto negativo se rechaza', !r.ok);
r = await api('abrirCaja', {}, TOK); ok('sin monto se rechaza', !r.ok);
r = await api('abrirCaja', { fondo: 450, nota: 'Billetes de 20' }, TOK);
ok('abre la caja con L 450', r.ok && r.data.apertura && r.data.apertura.f === 450 && r.data.apertura.n === 'Rosa' && r.data.apertura.nota === 'Billetes de 20', r);
ok('el fondo de la caja pasa a ser el de la apertura', r.data.fondo === 450 && r.data.fondoCfg === 500);
r = await api('abrirCaja', { fondo: 300 }, TOK); ok('abrir otra vez se rechaza (ya está abierta)', !r.ok && /ya está abierta/.test(r.error || ''), r);
i = await api('inicio', {}, TOK); ok('Inicio ya no avisa y la caja usa el fondo de la apertura', i.data.cajaSinAbrir === 0 && i.data.caja === 450, { s: i.data.cajaSinAbrir, c: i.data.caja });
ok('no se manda al teléfono como parte de Ajustes', !('sysAperturaCaja' in ((await api('bootstrap', {}, TOK)).data.config || {})));
r = await api('guardar', { entidad: 'Config', registro: { sysAperturaCaja: '{}' } }, TOK);
ok('Ajustes no puede borrar la apertura', (await api('caja', {}, TOK)).data.apertura !== null);

await espera(3200); // el servidor pide unos segundos entre una marca y un cierre
r = await api('cerrarCaja', { contado: 450 }, TOK);
ok('el cierre sin fondo escrito usa el de la apertura', r.ok && r.data.cierre.fondo === 450 && r.data.cierre.esperado === 450 && r.data.cierre.diferencia === 0, r.data && r.data.cierre);
ok('después del cierre la caja vuelve a quedar sin abrir', r.data.caja.apertura === null && r.data.caja.fondo === 500, r.data && r.data.caja.apertura);
await espera(1100);
r = await api('abrirCaja', { fondo: 500 }, TOK); ok('el siguiente turno se puede abrir', r.ok && r.data.apertura.f === 500, r);

lic().beta = '';
r = await api('caja', {}, TOK); ok('si se apaga la función, la caja vuelve al fondo de Ajustes', r.ok && !r.data.aperturaOn && r.data.fondo === 500);

// ---------- Una caja por tienda: cada tienda abre la suya ----------
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel' } });
const PT = (await api('panelLogin', { clave: 'clave-panel' })).data.token;
const P = (a, d) => api(a, d, undefined, { panel: PT });
const r2 = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Variedades Dos Cajas', nombre: 'Ana', giro: 'tienda', whatsapp: '43000078', pin: '1234' });
const T2 = r2.data.token, N2 = db.T.Licencias[db.T.Licencias.length - 1].id;
db.T.Licencias.find(l => l.id === N2).beta = 'apertura';
await P('panelAccion', { id: N2, accion: 'activar', monto: 1000, metodo: 'Efectivo' }); const g = await P('panelAccion', { id: N2, accion: 'giros', giros: ['streaming'] }); ok('panel: segunda tienda (streaming)', g.ok, g.error);
await api('guardar', { entidad: 'Config', registro: { fondoCaja: '200' } }, T2);
let c = await api('caja', { caja: 'tienda' }, T2);
ok('dos cajas: la de tienda sin abrir', c.ok && c.data.tienda === 'tienda' && c.data.apertura === null && Array.isArray(c.data.cajas) && c.data.cajas.length === 2, c.data && { t: c.data.tienda, ap: c.data.apertura, n: (c.data.cajas || []).length });
i = await api('inicio', {}, T2); ok('Inicio avisa 2 cajas sin abrir', i.data.cajaSinAbrir === 2, i.data.cajaSinAbrir);
c = await api('abrirCaja', { fondo: 300, caja: 'streaming' }, T2);
ok('abre solo la caja de streaming', c.ok && c.data.tienda === 'streaming' && c.data.apertura.f === 300, c);
const cs = c.data.cajas || []; ok('en «todas» cada caja usa su fondo (streaming 300, tienda 200)', cs.find(x => x.id === 'streaming').esperado === 300 && cs.find(x => x.id === 'tienda').esperado === 200, cs);
c = await api('caja', { caja: 'tienda' }, T2); ok('la de tienda sigue sin abrir', c.data.apertura === null && c.data.fondo === 200);
i = await api('inicio', {}, T2); ok('Inicio avisa 1 caja sin abrir y suma 500', i.data.cajaSinAbrir === 1 && i.data.caja === 500, { s: i.data.cajaSinAbrir, c: i.data.caja });

console.log(`\n${pasadas} de ${pasadas + fallidas}`);
process.exit(fallidas ? 1 : 0);
