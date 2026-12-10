// Equipos a la vez (2026-12-10): el teléfono que se cerró solo ve el aviso en «Ingresar», vuelve a entrar con su PIN, y el
// Panel cambia el límite desde la ficha › «Dónde lo usa». Ejecutar: cd supabase/pruebas && node ui/77-equipos.mjs
import { nuevaPagina, ok, cerrar, esperar, api, db } from './base.mjs';
await db.aplicar({ props: { PANEL_CLAVE: 'clave123' } });
const reg = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería La Bendición', nombre: 'Rosa', giro: 'tienda', whatsapp: '33112299', pin: '1234' }, undefined, { dev: 'telrosa' });
const NEG = db.T.Licencias[0].id, ses = () => JSON.parse(db.T.Licencias[0].sesiones || '{}');
const sinCache = () => Object.keys(db.cache).forEach(k => { if (k.indexOf('L_') === 0) delete db.cache[k]; });

// El teléfono de Rosa (equipo «telrosa») con la sesión abierta
const pg = await nuevaPagina({ token: reg.data.token });
await pg.addInitScript(() => localStorage.setItem('gnvm@/|dev', 'telrosa'));
await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2500); await esperar(pg);
ok('el teléfono de Rosa abre el programa', await pg.evaluate(() => !!S.user));
sinCache();
ok('queda anotado como abierto', !!(ses().e || {}).telrosa, db.T.Licencias[0].sesiones);

// Rosa entra desde otros dos equipos: el suyo era el más viejo y se cierra solo
for (const dev of ['pctienda', 'telnuevo']) { await new Promise(r => setTimeout(r, 10)); const l = await api('login', { whatsapp: '33112299', pin: '1234' }, undefined, { dev }); await api('bootstrap', { ins: dev === 'pctienda' ? 'pc' : 'apk', so: dev === 'pctienda' ? 'Windows' : 'Android 13' }, l.data.token, { dev }); }
sinCache();
ok('en el servidor se cerró el teléfono de Rosa', !!(ses().x || {}).telrosa && !(ses().e || {}).telrosa);
await pg.evaluate(() => ir('clientes')); await pg.waitForTimeout(1500);
await pg.evaluate(() => { try { recargar(true).catch(() => {}); } catch (e) {} }); await pg.waitForTimeout(1500);
const t1 = await pg.locator('#login').innerText().catch(() => '');
ok('el teléfono muestra «Ingresar» con el aviso de equipo cerrado', /Se cerró la sesión en este equipo/.test(t1) && /2 equipos a la vez/.test(t1), t1.slice(0, 200));
await pg.cap('equipo-cerrado');
// Vuelve a entrar con su PIN: entra, el aviso se va y se cierra otro equipo
await pg.fill('#l-user', '3311-2299'); await pg.fill('#l-pass', '1234'); await pg.click('#f-log button[type=submit]');
await pg.waitForTimeout(2500); await esperar(pg);
ok('vuelve a entrar con su PIN', await pg.evaluate(() => !!S.user && document.getElementById('login').hidden));
sinCache();
ok('ahora se cerró la computadora (la más vieja)', !!(ses().x || {}).pctienda && !!(ses().e || {}).telrosa, db.T.Licencias[0].sesiones);
ok('el aviso ya no queda guardado', await pg.evaluate(() => !LS.get('avisoEquipo', '')));

// Panel: ficha › «Dónde lo usa» › Equipos a la vez
const pp = await nuevaPagina();
await pp.goto('http://localhost:8765/?panel'); await pp.waitForTimeout(1500);
const inp = pp.locator('input[type=password]').first(); await inp.fill('clave123'); await inp.press('Enter'); await pp.waitForTimeout(2500);
await pp.evaluate(id => panelFicha(id), NEG); await pp.waitForTimeout(2000);
const tf = await pp.evaluate(() => { const h = [...document.querySelectorAll('.sec-t h3')].find(x => /Dónde lo usa/.test(x.textContent)); if (!h) return ''; h.scrollIntoView({ block: 'start' }); return h.closest('.sec-t').nextElementSibling.innerText; });
ok('la ficha muestra «Equipos a la vez» con 2', /Equipos a la vez/.test(tf) && /Abiertos ahora: 2 de 2/.test(tf), tf.slice(0, 200));
ok('marca los abiertos y el que se cerró solo', /Abierto/.test(tf) && /Se cerró solo/.test(tf), tf.slice(0, 300));
await pp.addStyleTag({ content: '#toasts{display:none!important}' });
await pp.cap('panel-equipos');
await pp.evaluate(() => document.querySelector('[data-a="pMaxEq"][data-d="1"]').click()); await pp.waitForTimeout(1500);
sinCache();
ok('el + sube el límite a 3', Number(db.T.Licencias[0].maxEquipos) === 3 && /^3$/.test(await pp.locator('#pme-' + NEG).innerText()));
await pp.evaluate(() => document.querySelector('[data-a="pMaxEq"][data-d="-1"]').click()); await pp.waitForTimeout(1200);
await pp.evaluate(() => document.querySelector('[data-a="pMaxEq"][data-d="-1"]').click()); await pp.waitForTimeout(1200);
ok('el − baja hasta 1', Number(db.T.Licencias[0].maxEquipos) === 1);
await pp.evaluate(() => document.querySelector('[data-a="pMaxEq"][data-d="-1"]').click()); await pp.waitForTimeout(1200);
ok('no baja de 1', Number(db.T.Licencias[0].maxEquipos) === 1);
await cerrar();
