// Ficha del negocio sola (2026-12-22): Licencias, Accesos y Contratos llegan solo con las filas del negocio que llama;
// «visita» ya no lee la tabla Visitas. Si el código necesita la tabla completa, la pide sola (Falta) y el resultado es el mismo.
// Ejecutar: cd supabase/pruebas && node bateria-ficha-negocio.mjs
import { api, db, logs } from './prueba.mjs';
let pas = 0, fal = 0; const ok = (n, c, d) => { if (c) { pas++; console.log('✓', n); } else { fal++; console.log('✗', n, d === undefined ? '' : JSON.stringify(d).slice(0, 300)); } };
const err = r => r && (r.error || r);
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel' } });
const PT = (await api('panelLogin', { clave: 'clave-panel' })).data.token;
const panel = (a, d) => api(a, d, undefined, { panel: PT });

// Tres negocios: A (con tienda), B y C (relleno, para que las tablas completas tengan más filas)
const rA = await api('registrar', { ciudad: 'SPS', negocio: 'Ficha A', nombre: 'Ana', giro: 'tienda', whatsapp: '33440001', pin: '1234' });
const rB = await api('registrar', { ciudad: 'SPS', negocio: 'Ficha B', nombre: 'Beto', giro: 'tienda', whatsapp: '33440002', pin: '1234' });
const rC = await api('registrar', { ciudad: 'SPS', negocio: 'Ficha C', nombre: 'Caro', giro: 'tienda', whatsapp: '33440003', pin: '1234' });
const TA = rA.data.token, TB = rB.data.token;
const NA = (await api('bootstrap', {}, TA)).data.negocioId, NB = (await api('bootstrap', {}, TB)).data.negocioId;
await api('cargarEjemplos', {}, TA);
await api('guardar', { entidad: 'Config', registro: { tienda: 'si' } }, TA);
await api('activarPlus', {}, TA).catch(() => {});
ok('se registran 3 negocios', rA.ok && rB.ok && rC.ok && db.T.Licencias.length >= 3, [rA.error, rB.error, rC.error]);

// Registro de lecturas: qué tablas maestras llegan parciales (·neg) o completas
const orig = db.cargar.bind(db); let lect = [];
db.cargar = async p => { const r = await orig(p); lect.push({ p, r }); return r; };
const mide = async (a, d, t, x) => { lect = []; logs.length = 0; const r = await api(a, d, t, x); return { r, lect: lect.slice(), extra: logs.filter(l => /carga extra/.test(l)) }; };
const filasM = (L, t) => { const x = L.find(z => z.r.m && z.r.m[t]); return x ? x.r.m[t].length : -1; };
const parcialM = (L, t) => L.length > 0 && (L[0].r.mParcial || []).indexOf(t) >= 0;
const leyo = (L, t) => L.some(z => (z.p.m || []).indexOf(t) >= 0);

/* 1) info: nada de los negocios */
let m = await mide('info', {});
ok('info responde igual', m.r.ok && m.r.data.version && m.r.data.multi === true, err(m.r));
ok('info: Licencias y Accesos llegan vacías (no hay negocio)', parcialM(m.lect, 'Licencias') && filasM(m.lect, 'Licencias') === 0 && filasM(m.lect, 'Accesos') === 0, m.lect.map(z => z.r.mParcial));
ok('info: una sola lectura', m.lect.length === 1, m.lect.length);

/* 2) visita: no lee Visitas y sí agrega la fila */
const antesV = (db.T.Visitas || []).length;
m = await mide('visita', { p: 'inicio', o: 'directo', d: 'cel', v: 'abcdef123' });
ok('visita de una página responde true', m.r.ok && m.r.data === true, err(m.r));
ok('visita: no lee la tabla Visitas', !leyo(m.lect, 'Visitas'), m.lect.map(z => z.p.m));
ok('visita: la fila se agrega igual', (db.T.Visitas || []).length === antesV + 1);
m = await mide('visita', { p: 't-' + NA.toLowerCase(), o: 'directo', d: 'cel', v: 'abcdef124' });
ok('visita a la tienda de A: cuenta', m.r.ok && m.r.data === true && (db.T.Visitas || []).length === antesV + 2, err(m.r));
ok('visita a la tienda: solo la ficha de A y una lectura', parcialM(m.lect, 'Licencias') && filasM(m.lect, 'Licencias') === 1 && m.lect.length === 1, [filasM(m.lect, 'Licencias'), m.lect.length]);
m = await mide('visita', { p: 't-nzzzzzzz', o: 'directo', d: 'cel', v: 'abcdef125' });
ok('visita a una tienda que no existe: no cuenta', m.r.ok && m.r.data === false && (db.T.Visitas || []).length === antesV + 2, err(m.r));

/* 3) tienda en línea */
m = await mide('tiendaInfo', { negocio: NA });
ok('tiendaInfo de A responde con productos', m.r.ok && Array.isArray(m.r.data.productos) && m.r.data.productos.length > 0, err(m.r));
ok('tiendaInfo: Licencias con 1 fila y Accesos solo de A', parcialM(m.lect, 'Licencias') && filasM(m.lect, 'Licencias') === 1 && m.lect[0].r.m.Accesos.every(a => a.negocioId === NA), m.lect[0] && m.lect[0].r.m.Accesos);
ok('tiendaInfo: sin lecturas extra', m.extra.length === 0, m.extra);
const verA = m.r.data.ver;
m = await mide('tiendaInfo', { negocio: NA, ver: verA });
ok('tiendaInfo con huella → «igual» (sigue funcionando)', m.r.ok && m.r.data.igual === 1, m.r.data);
const enl = (await api('bootstrap', {}, TA)).data.enlace;
m = await mide('tiendaInfo', { negocio: enl });
ok('tiendaInfo por el enlace con nombre (' + enl + ')', m.r.ok && m.r.data.negocio && m.r.data.negocio.nid === NA, err(m.r));
m = await mide('tiendaInfo', { negocio: 'NZZZZZZZ' });
ok('tienda que no existe → mismo error de siempre', !m.r.ok && /no es válido/.test(m.r.error), err(m.r));
ok('…y para saberlo se leyó la tabla completa (Falta)', m.extra.some(l => /Licencias/.test(l)), m.extra);
m = await mide('tiendaInfo', { negocio: NB });
ok('tienda de B: responde con los datos de B (no los de A)', m.r.ok ? m.r.data.negocio.nid === NB : /TIENDA_CERRADA/.test(m.r.error), err(m.r));

/* 4) acciones del negocio con sesión */
for (const [a, d] of [['pendientes', {}], ['inicio', {}], ['ventas', {}], ['pedidos', {}], ['guardar', { entidad: 'Config', registro: { eslogan: 'Lo mejor' } }]]) {
  m = await mide(a, d, TA);
  ok(a + ': responde', m.r.ok, err(m.r));
  const extraM = m.extra.filter(l => /"m":/.test(l));
  ok(a + ': Licencias con solo la ficha de A, sin pedir tablas maestras completas', parcialM(m.lect, 'Licencias') && filasM(m.lect, 'Licencias') === 1 && extraM.length === 0, [filasM(m.lect, 'Licencias'), m.extra]);
}
ok('guardar Config sí se guardó', (db.T.Config || []).some(c => c.negocio_id === NA && c.clave === 'eslogan' && c.valor === 'Lo mejor'));
const fichaA = db.T.Licencias.find(l => l.id === NA);
m = await mide('bootstrap', { app: '9.9.9' }, TA);
ok('bootstrap: lee Licencias y Accesos completas («Cambiar de negocio»)', !parcialM(m.lect, 'Licencias') && filasM(m.lect, 'Licencias') === db.T.Licencias.length, filasM(m.lect, 'Licencias'));
ok('bootstrap: guarda la versión en la ficha del negocio', db.T.Licencias.find(l => l.id === NA).version === '9.9.9', fichaA.version);
ok('las fichas de B y C no se tocan', db.T.Licencias.filter(l => l.id !== NA).every(l => l.version !== '9.9.9'));

/* 5) cambios en la ficha con la tabla parcial: solo cambia la fila del negocio */
const otras = JSON.stringify(db.T.Licencias.filter(l => l.id !== NA)), accOtros = JSON.stringify(db.T.Accesos.filter(a => a.negocioId !== NA));
m = await mide('guardarUsuario', { registro: { nombre: 'Caja A', usuario: '99550001', rol: 'cajero' }, clave: '1111' }, TA);
ok('crear cajero en A', m.r.ok && m.r.data.rol === 'cajero', err(m.r));
ok('…para revisar que el WhatsApp no esté en otro negocio se pidió Accesos completa', m.extra.some(l => /Accesos/.test(l)), m.extra);
ok('el cajero queda en Accesos de A', db.T.Accesos.some(a => a.whatsapp === '50499550001' && a.negocioId === NA));
ok('Licencias.usuarios de A sube a 2', Number(db.T.Licencias.find(l => l.id === NA).usuarios) === 2);
ok('las fichas y accesos de los otros negocios quedan iguales', JSON.stringify(db.T.Licencias.filter(l => l.id !== NA)) === otras && JSON.stringify(db.T.Accesos.filter(a => a.negocioId !== NA && a.whatsapp !== '50499550001')) === accOtros);
m = await mide('guardarUsuario', { registro: { nombre: 'Ajeno', usuario: '33440002', rol: 'cajero' }, clave: '1111' }, TA);
ok('WhatsApp de otro negocio → rechazado como antes (revisa la tabla completa)', !m.r.ok && /otra cuenta/.test(m.r.error), err(m.r));
m = await mide('guardarUsuario', { registro: { nombre: 'Ajeno 2', usuario: '33440003', rol: 'cajero' }, clave: '1111' }, TA);
ok('ese equipo ya la lee completa desde el principio (sin lectura extra)', !m.r.ok && /otra cuenta/.test(m.r.error) && m.extra.length === 0 && !parcialM(m.lect, 'Accesos'), [m.extra, m.r.error]);

/* 6) Contratos: al abrir la app solo los del negocio */
let r = await panel('panelContrato', { id: NA, accion: 'crear', texto: 'Contrato de licencia entre {negocio} y Molina Soluciones Digitales. '.repeat(3), monto: 1200 });
ok('Panel: contrato para A', r.ok, err(r));
r = await panel('panelContrato', { id: NB, accion: 'crear', texto: 'Contrato de B con Molina Soluciones Digitales. '.repeat(3), monto: 900 });
ok('Panel: contrato para B', r.ok, err(r));
const KA = db.T.Contratos.find(c => c.negocioId === NA).id, KB = db.T.Contratos.find(c => c.negocioId === NB).id;
m = await mide('bootstrap', {}, TA);
ok('bootstrap de A trae su contrato pendiente', m.r.ok && m.r.data.contratoVM && m.r.data.contratoVM.pendiente && m.r.data.contratoVM.pendiente.id === KA, err(m.r));
ok('bootstrap: Contratos llega solo con los de A', parcialM(m.lect, 'Contratos') && m.lect[0].r.m.Contratos.length === 1 && m.lect[0].r.m.Contratos[0].negocioId === NA, m.lect[0] && (m.lect[0].r.m.Contratos || []).map(c => c.negocioId));
ok('bootstrap: sin lecturas extra por Contratos', !m.extra.some(l => /Contratos/.test(l)), m.extra);
m = await mide('bootstrap', {}, TB);
ok('bootstrap de B trae el suyo, no el de A', m.r.ok && m.r.data.contratoVM && m.r.data.contratoVM.pendiente.id === KB, err(m.r));
r = await api('contratoVer', { id: KA }, TA); ok('A ve su contrato', r.ok && r.data.contrato.monto === 1200, err(r));
r = await api('contratoVer', { id: KA }, TB); ok('B no ve el contrato de A', !r.ok && /no existe/.test(r.error), err(r));
r = await api('contratoFirmar', { id: KA, acepto: true, firma: 'data:image/png;base64,' + 'A'.repeat(400), nombre: 'Ana' }, TA);
ok('A firma su contrato', r.ok && r.data.contrato.estado === 'firmado' && r.data.resumen.firmados.length === 1, err(r));
ok('el contrato de B sigue pendiente', db.T.Contratos.find(c => c.id === KB).estado === 'pendiente');

/* 7) Panel: siempre las tablas completas */
m = await mide('panelResumen', {}, undefined, { panel: PT });
ok('panelResumen responde', m.r.ok, err(m.r));
ok('panelResumen: Licencias completas', !parcialM(m.lect, 'Licencias') && filasM(m.lect, 'Licencias') === db.T.Licencias.length, filasM(m.lect, 'Licencias'));

/* 8) Servidor anterior (sin mNeg): la base devuelve todo como antes */
const vieja = await orig({ m: ['Licencias', 'Accesos', 'Contratos'], props: true });
ok('sin mNeg todo llega completo y sin mParcial', vieja.m.Licencias.length === db.T.Licencias.length && vieja.m.Contratos.length === db.T.Contratos.length && !vieja.mParcial);

/* 9) Negocio eliminado: su tienda se cierra igual */
const otrasE = JSON.stringify(db.T.Licencias.filter(l => l.id !== NB));
m = await mide('eliminarCuenta', { confirmar: 'eliminar', pin: '1234', motivo: 'Prueba ficha' }, TB);
ok('B elimina su cuenta (con la ficha parcial)', m.r.ok && /^\d{4}-\d{2}-\d{2}$/.test(m.r.data.hasta), err(m.r));
ok('la ficha de B queda Eliminada', db.T.Licencias.find(l => l.id === NB).estado === 'Eliminada');
ok('las otras fichas no cambian', JSON.stringify(db.T.Licencias.filter(l => l.id !== NB)) === otrasE);
m = await mide('tiendaInfo', { negocio: NB }); ok('tienda de un negocio eliminado → no válida', !m.r.ok && /no es válido/.test(m.r.error), err(m.r));
m = await mide('pendientes', {}, TB); ok('la sesión de B ve el aviso de cuenta eliminada', !m.r.ok && /PRUEBA_VENCIDA/.test(m.r.error) && /eliminada/.test(m.r.error), err(m.r));

console.log('\n== ' + pas + ' pasadas · ' + fal + ' fallidas ==');
if (fal) process.exit(1);
