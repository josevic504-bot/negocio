// Equipos a la vez (2026-12-10): cada negocio puede tener abiertos hasta maxEquipos equipos (2 sin decidir); al abrir el
// programa en uno nuevo se cierra el que lo abrió hace más tiempo. Ejecutar: cd supabase/pruebas && node bateria-equipos.mjs
import { api, db, srv } from './prueba.mjs';
db.push = q => (q.lista ? [] : true);
let pasadas = 0, fallidas = 0; const fallos = [];
const ok = (nombre, cond, detalle) => { if (cond) { pasadas++; console.log('✓', nombre); } else { fallidas++; fallos.push(nombre); console.log('✗', nombre, detalle || ''); } return !!cond; };
const sec = t => console.log('\n── ' + t + ' ──');
const pausa = () => new Promise(r => setTimeout(r, 5));
await db.aplicar({ props: { PANEL_CLAVE: 'clave123' } });
const PT = (await srv.atender({ action: 'panelLogin', data: { clave: 'clave123' } })).data.token;
const P = (a, d) => srv.atender({ action: a, panel: PT, data: d || {} });

const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería Equipos', nombre: 'Rosa', giro: 'tienda', whatsapp: '33130265', pin: '1234' }, undefined, { dev: 'tel1' });
const NEG = db.T.Licencias[0].id;
const lic = () => db.T.Licencias.find(l => l.id === NEG);
const ses = () => JSON.parse(lic().sesiones || '{}');
const abre = async dev => { await pausa(); const r = await api('login', { whatsapp: '33130265', pin: '1234' }, undefined, { dev }); const t = r.data && r.data.token; const b = await api('bootstrap', { app: '1.9.135' }, t, { dev }); return { t, ok: b.ok, err: b.error }; };
const usa = (t, dev) => api('inicio', {}, t, { dev });
// el caché de la licencia vive 2 minutos: en la prueba se vence para ver el cambio de inmediato
const sinCache = () => Object.keys(db.cache).forEach(k => { if (k.indexOf('L_') === 0) delete db.cache[k]; });

sec('Dos equipos: los dos quedan abiertos');
const T1 = reg.data.token; await api('bootstrap', { app: '1.9.135' }, T1, { dev: 'tel1' });
const e2 = await abre('tel2');
ok('el segundo equipo entra', e2.ok, e2.err);
ok('quedan 2 abiertos (tel1 y tel2)', JSON.stringify(Object.keys(ses().e || {}).sort()) === '["tel1","tel2"]', lic().sesiones);
sinCache();
ok('tel1 sigue usando el programa', (await usa(T1, 'tel1')).ok);

sec('Tercer equipo: se cierra el que abrió hace más tiempo');
const e3 = await abre('tel3'); sinCache();
ok('el tercero entra', e3.ok, e3.err);
ok('abiertos: tel2 y tel3', JSON.stringify(Object.keys(ses().e || {}).sort()) === '["tel2","tel3"]', lic().sesiones);
ok('tel1 queda como «se cerró solo»', !!(ses().x || {}).tel1);
let r = await usa(T1, 'tel1');
ok('tel1 ya no puede usar el programa: SESION_EQUIPO|2', !r.ok && r.error === 'SESION_EQUIPO|2', r.error);
ok('tel2 y tel3 siguen bien', (await usa(e2.t, 'tel2')).ok && (await usa(e3.t, 'tel3')).ok);

sec('El equipo cerrado vuelve a entrar con su PIN: se cierra otro');
const e1b = await abre('tel1'); sinCache();
ok('tel1 entra de nuevo', e1b.ok, e1b.err);
ok('ahora se cerró tel2 (el más viejo)', !!(ses().x || {}).tel2 && !(ses().x || {}).tel1 && JSON.stringify(Object.keys(ses().e).sort()) === '["tel1","tel3"]', lic().sesiones);
r = await usa(e2.t, 'tel2'); ok('tel2 rechazado', !r.ok && /^SESION_EQUIPO\|/.test(r.error), r.error);
ok('la sesión nueva de tel1 funciona', (await usa(e1b.t, 'tel1')).ok);

sec('Volver a abrir el mismo equipo no cierra a nadie');
await pausa(); await api('bootstrap', { app: '1.9.135' }, e3.t, { dev: 'tel3' }); sinCache();
ok('sigue con 2 abiertos', Object.keys(ses().e).length === 2 && (await usa(e1b.t, 'tel1')).ok);

sec('Un cajero en otro teléfono también cuenta');
await api('guardarUsuario', { registro: { nombre: 'Carlos', usuario: '9911-4402', rol: 'cajero' }, clave: '5557' }, e1b.t, { dev: 'tel1' });
await pausa(); const lc = await api('login', { whatsapp: '99114402', pin: '5557' }, undefined, { dev: 'caja1' });
await api('bootstrap', {}, lc.data.token, { dev: 'caja1' }); sinCache();
ok('el cajero entra y se cierra el equipo más viejo del negocio', Object.keys(ses().e).length === 2 && !!ses().e.caja1, lic().sesiones);

sec('Panel: cambiar el límite');
r = await P('panelMaxEquipos', { id: NEG, n: 0 }); ok('0 no se acepta', !r.ok);
r = await P('panelMaxEquipos', { id: NEG, n: 21 }); ok('21 no se acepta', !r.ok);
r = await P('panelMaxEquipos', { id: NEG, n: 4 }); sinCache();
ok('sube a 4', r.ok && r.data.maxEquipos === 4 && Number(lic().maxEquipos) === 4, r.error);
const libre = await abre('tel5'); const libre2 = await abre('tel6'); sinCache();
ok('con 4 permitidos entran 2 más sin cerrar a nadie', Object.keys(ses().e).length === 4, lic().sesiones);
const e7 = await abre('tel7'); sinCache();
ok('el quinto cierra solo al más viejo', Object.keys(ses().e).length === 4 && !!ses().e.tel7);
r = await api('inicio', {}, e7.t, { dev: 'tel7' }); ok('el quinto trabaja', r.ok);
r = await P('panelNegocio', { id: NEG });
const ficha = r.ok && r.data;
ok('la ficha trae el límite y los abiertos', ficha && ficha.maxEquipos === 4 && Array.isArray(ficha.eqAbiertos) && ficha.eqAbiertos.length === 4 && Array.isArray(ficha.eqCerrados), JSON.stringify(ficha && { m: ficha.maxEquipos, a: ficha.eqAbiertos, c: ficha.eqCerrados }));

sec('Salir y cerrar sesiones liberan equipos');
await api('logout', {}, e7.t, { dev: 'tel7' }); sinCache();
ok('«Salir» en tel7 lo quita de los abiertos', !ses().e.tel7 && Object.keys(ses().e).length === 3, lic().sesiones);
r = await P('panelCerrarSesiones', { id: NEG }); sinCache();
ok('«Cerrar sesión en todos sus equipos» deja 0 abiertos', r.ok && Object.keys(ses().e || {}).length === 0, (r.error || '') + lic().sesiones);

sec('Lo que no cuenta');
await P('panelMaxEquipos', { id: NEG, n: 1 }); sinCache();
const solo = await abre('telA'); sinCache();
const ver = await P('panelVerApp', { id: NEG });
const TV = ver.ok && (ver.data.token || (ver.data.t));
if (TV) await api('bootstrap', {}, TV, { dev: 'vic-pc' }); sinCache();
ok('«Ver su app» de Vic no ocupa un equipo', !!TV && Object.keys(ses().e).length === 1 && !!ses().e.telA, (ver.error || '') + lic().sesiones);
ok('… ni cierra al cliente', (await usa(solo.t, 'telA')).ok);
const r2 = await api('registrar', { ciudad: 'Tela', negocio: 'Otro Negocio', nombre: 'Ana', giro: 'tienda', whatsapp: '31112222', pin: '1111' }, undefined, { dev: 'telB' });
await api('bootstrap', {}, r2.data.token, { dev: 'telB' }); sinCache();
ok('otro negocio no afecta a este', (await usa(solo.t, 'telA')).ok && !!JSON.parse(db.T.Licencias.find(l => l.negocio === 'Otro Negocio').sesiones || '{}').e.telB);
ok('sin decidir el límite es 2', JSON.stringify(Object.keys(JSON.parse(db.T.Licencias.find(l => l.negocio === 'Otro Negocio').sesiones).e)) === '["telB"]');

console.log(fallidas ? `\n${fallidas} fallaron, ${pasadas} bien:\n - ` + fallos.join('\n - ') : `\nTodo bien: ${pasadas} pruebas`);
process.exit(fallidas ? 1 : 0);
