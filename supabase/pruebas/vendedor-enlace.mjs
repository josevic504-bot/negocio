// Cambiar el enlace de un vendedor (v-gerson → v-jerson): lo viejo sigue contando para él (servidor simulado)
import fs from 'node:fs'; import { createHash } from 'node:crypto';
import { crearServidor } from '../functions/api/servidor.js';
import { dbFalsa } from './db-falsa.mjs';
const SRC = fs.readFileSync(process.argv[2], 'utf8');
const grab = n => { const m = SRC.match(new RegExp('^const ' + n + ' = ([\\s\\S]*?);\\s*$', 'm')); return eval('(' + m[1] + ')'); };
const db = dbFalsa(grab('SCHEMA'), grab('SCHEMA_M'), grab('NUMS'), grab('BOOLS'));
db.push = async q => q.lista ? [] : true;
const srv = crearServidor(SRC, db, { sha256: b => createHash('sha256').update(b).digest(), log: () => {}, urlArchivo: r => 'https://x/archivos/' + r, rutaDeUrl: u => (u.split('/archivos/')[1] || null) });
const api = (action, data, token, extra) => srv.atender(Object.assign({ action, token, data: data || {} }, extra || {}));
let f = 0; const ok = (n, r) => { if (!r.ok) f++; console.log((r.ok ? '✓ ' : '✗ ') + n + (r.ok ? '' : ': ' + r.error)); return r.data; };
const falla = (n, r, txt) => { const x = !r.ok && String(r.error).includes(txt); if (!x) f++; console.log((x ? '✓ ' : '✗ ') + n + ': ' + (r.ok ? 'no falló' : r.error)); };
const igual = (n, a, b) => { const x = JSON.stringify(a) === JSON.stringify(b); if (!x) f++; console.log((x ? '✓ ' : '✗ ') + n + ': ' + JSON.stringify(a) + (x ? '' : ' (esperado ' + JSON.stringify(b) + ')')); };
await db.aplicar({ props: { PANEL_CLAVE: 'c', TAREAS_CLAVE: 'tt', RT_SECRETO: 's', VAPID_PUBLICA: 'a', VAPID_PRIVADA: 'b' } });
const pt = (await api('panelLogin', { clave: 'c' })).data.token;
const P = (a, d) => srv.atender({ action: a, panel: pt, data: d || {} });
const dia = n => new Date(Date.now() - 6 * 3600000 + n * 86400000).toISOString().slice(0, 10);
// Vendedor creado con el nombre mal escrito
const g = ok('crear vendedor «Gerson Salvador»', await P('panelVendedorGuardar', { nombre: 'Gerson Salvador', whatsapp: '92985756' }));
igual('su enlace', g.codigo, 'v-gerson');
ok('otro vendedor «Juan Pérez»', await P('panelVendedorGuardar', { nombre: 'Juan Pérez', whatsapp: '99998888' }));
// Lo que trajo con el enlace viejo: 2 visitas, un registro, una publicidad, acceso, nota y contrato firmado
ok('visita 1 con v-gerson', await api('visita', { p: 'negocio', o: 'v-gerson', d: 'cel', v: 'VID1' }));
ok('visita 2 con v-gerson', await api('visita', { p: 'negocio', o: 'v-gerson', d: 'cel', v: 'VID2' }));
ok('registro por su enlace', await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Variedades Uno', nombre: 'Ana', giro: 'tienda', whatsapp: '31111111', pin: '1111', origen: { o: 'v-gerson', v: 'VID1' } }));
ok('publicidad ligada a él', await P('panelGastoGuardar', { tipo: 'publicidad', plataforma: 'TikTok', nombre: 'Pub Gerson', moneda: 'HNL', montoOrig: 200, fecha: dia(-1), desde: dia(-1), vendedores: ['v-gerson'] }));
const kt = ok('texto del contrato', await P('panelVendContratoTexto', {}));
ok('cuenta del contrato', await P('panelVendContratoTexto', { guardar: true, cuenta: 'Banco X 123', texto: kt.texto }));
ok('acceso al panel de vendedor', await P('panelVendedorAcceso', { codigo: 'v-gerson', activo: true, pin: '4321' }));
const lg = ok('vendedor entra', await api('vendLogin', { whatsapp: '92985756', pin: '4321' })); const vt = lg.token;
const V = (a, d) => srv.atender({ action: a, data: Object.assign({ vt }, d || {}) });
const firma = 'data:image/png;base64,' + 'A'.repeat(400);
ok('firma el contrato', await V('vendFirmar', { nombre: 'Jerson Salvador', identidad: '0501199012345', acepto: true, firma }));
const r0 = ok('su resumen', await V('vendResumen'));
const neg = r0.lista[0];
ok('deja una nota', await V('vendNota', { id: neg.id, texto: 'Llamar mañana' }));
let pv = ok('panel: vendedores antes', await P('panelVendedores'));
let gv = pv.vendedores.find(x => x.nombre === 'Gerson Salvador');
igual('antes [visitas, registros, publicidad]', [gv.visitas, gv.registros, gv.publicidad.length], [2, 1, 1]);
// Validaciones
falla('enlace muy corto', await P('panelVendedorGuardar', { codigo: 'v-gerson', nombre: 'Jerson Salvador', whatsapp: '92985756', enlace: 'v-j' }), '2 a 18');
falla('enlace con espacios raros', await P('panelVendedorGuardar', { codigo: 'v-gerson', nombre: 'Jerson Salvador', whatsapp: '92985756', enlace: 'v-jer$on!' }), '2 a 18');
falla('enlace de otro vendedor', await P('panelVendedorGuardar', { codigo: 'v-gerson', nombre: 'Jerson Salvador', whatsapp: '92985756', enlace: 'v-juan' }), 'otro vendedor');
// El cambio
const c = ok('cambiar a v-jerson', await P('panelVendedorGuardar', { codigo: 'v-gerson', nombre: 'Jerson Salvador', whatsapp: '92985756', enlace: 'v-jerson' }));
igual('enlace nuevo y anterior', [c.codigo, c.antes], ['v-jerson', ['v-gerson']]);
falla('Juan no puede tomar v-gerson', await P('panelVendedorGuardar', { codigo: 'v-juan', nombre: 'Juan Pérez', whatsapp: '99998888', enlace: 'v-gerson' }), 'otro vendedor');
ok('visita 3 con el enlace viejo', await api('visita', { p: 'negocio', o: 'v-gerson', d: 'cel', v: 'VID3' }));
ok('visita 4 con el enlace nuevo', await api('visita', { p: 'negocio', o: 'v-jerson', d: 'cel', v: 'VID4' }));
ok('registro con el enlace viejo (después del cambio)', await api('registrar', { ciudad: 'Tela', negocio: 'Pulpería Dos', nombre: 'Beto', giro: 'tienda', whatsapp: '32222222', pin: '2222', origen: { o: 'v-gerson', v: 'VID3' } }));
pv = ok('panel: vendedores después', await P('panelVendedores'));
gv = pv.vendedores.find(x => x.codigo === 'v-jerson');
igual('después [visitas, registros, publicidad, antes]', [gv.visitas, gv.registros, gv.publicidad.length, gv.antes], [4, 2, 1, ['v-gerson']]);
igual('no queda un vendedor «v-gerson» aparte', pv.vendedores.some(x => x.codigo === 'v-gerson'), false);
igual('publicidad ahora con v-jerson', pv.campanas.find(x => x.nombre === 'Pub Gerson').vendedores, ['v-jerson']);
const reg = ok('panel: lo que hizo', await P('panelVendedorRegistro', { codigo: 'v-jerson' }));
igual('su historial sigue (nota y firma de acciones)', reg.some(x => x.tipo === 'nota'), true);
// Su sesión abierta sigue sirviendo y ve sus 2 negocios
const r1 = ok('sesión abierta sigue valiendo', await V('vendResumen'));
igual('ve sus 2 negocios', r1.lista.length, 2);
igual('su enlace en su panel', (await V('vendContrato')).ok, true);
const k = ok('panel: contrato firmado se sigue viendo', await P('panelVendedorContrato', { codigo: 'v-jerson' }));
igual('contrato al día (no firma de nuevo)', k.alDia, true);
const yo = (await api('vendLogin', { whatsapp: '92985756', pin: '4321' })).data.vendedor;
igual('al entrar de nuevo: enlace v-jerson', yo.enlace, 'v-jerson');
// Visitas del Panel: lo viejo sale junto con lo nuevo
const vis = ok('panel: resumen', await P('panelResumen'));
igual('Marketing junta v-gerson con v-jerson', (vis.visitas.origen || []).filter(x => /^v-/.test(x.k)).map(x => x.k + ':' + x.n), ['v-jerson:4']);
// Volver al enlace anterior
const b = ok('volver a v-gerson', await P('panelVendedorGuardar', { codigo: 'v-jerson', nombre: 'Jerson Salvador', whatsapp: '92985756', enlace: 'v-gerson' }));
igual('vuelve sin perder nada', [b.codigo, b.antes], ['v-gerson', ['v-jerson']]);
pv = await P('panelVendedores'); gv = pv.data.vendedores.find(x => x.codigo === 'v-gerson');
igual('sigue todo [visitas, registros]', [gv.visitas, gv.registros], [4, 2]);
const s2 = ok('guardar sin cambiar enlace', await P('panelVendedorGuardar', { codigo: 'v-gerson', nombre: 'Jerson Salvador', whatsapp: '92985756' }));
igual('sin «enlace» no cambia', s2.codigo, 'v-gerson');
console.log(f ? '\n' + f + ' FALLAS' : '\nTodo bien'); process.exit(f ? 1 : 0);
