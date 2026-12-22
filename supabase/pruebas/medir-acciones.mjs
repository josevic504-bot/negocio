// Mide qué tablas lee cada acción frecuente (primera lectura + lecturas extra por «Falta»)
import { api, db } from './prueba.mjs';
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel' } });
const PT = (await api('panelLogin', { clave: 'clave-panel' })).data.token;
const reg = await api('registrar', { ciudad: 'SPS', negocio: 'Tienda Medir', nombre: 'Vic', giro: 'tienda', whatsapp: '33445577', pin: '1234' });
const TOK = reg.data.token, NEG = (await api('bootstrap', {}, TOK)).data.negocioId;
await api('cargarEjemplos', {}, TOK);
await api('guardar', { entidad: 'Config', registro: { tienda: 'si' } }, TOK);
const orig = db.cargar.bind(db); let reg2 = [];
db.cargar = async p => { reg2.push({ m: p.m || [], n: (p.sesion ? (p.nSesion || []) : []).concat(Object.values(p.n || {}).flat()), extra: !p.props }); return orig(p); };
const casos = [
  ['info', {}, null], ['visita', { pagina: 'inicio' }, null], ['tiendaInfo', { negocio: NEG }, null], ['tiendaInfo', { negocio: NEG, res: 1 }, null],
  ['pendientes', {}, TOK], ['bootstrap', {}, TOK], ['bootstrap', { inicio: 1 }, TOK], ['inicio', {}, TOK], ['pedidos', {}, TOK], ['cuentaCliente', {}, TOK],
  ['ventas', {}, TOK], ['guardar', { entidad: 'Config', registro: { eslogan: 'x' } }, TOK],
  ['panelResumen', {}, null, { panel: PT }], ['panelVisitas', {}, null, { panel: PT }], ['panelEspacio', {}, null, { panel: PT }], ['panelSolicitudes', {}, null, { panel: PT }]
];
const out = {};
for (let vuelta = 0; vuelta < 2; vuelta++) for (const [a, d, t, x] of casos) {
  reg2 = []; db.lecM = {}; const r = await api(a, d, t || undefined, x); const k = vuelta + ':' + a + (d.res ? '(res)' : d.inicio ? '(inicio)' : '');
  out[k] = { lecM: JSON.stringify(db.lecM), ok: r.ok, err: r.error, lecturas: reg2.length, m: [...new Set(reg2.flatMap(z => z.m))], n: [...new Set(reg2.flatMap(z => z.n))] };
}
for (const k in out) console.log(k.padEnd(18), out[k].ok ? 'ok' : 'ERR '+out[k].err, 'lect=' + out[k].lecturas, '| m:', out[k].m.join(','), '| n:', out[k].n.join(','), out[k].lecM);
