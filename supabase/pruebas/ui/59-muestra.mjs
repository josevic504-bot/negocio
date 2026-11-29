// Cuenta de muestra (0000-0000 + clave): entrar, elegir giro, negocio de ejemplo con fotos y ventas, cambiar de giro, salir
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas node ui/59-muestra.mjs [giro ...]   (sin giros: prueba todos)
import { nuevaPagina, cerrar, ok, api, db } from './base.mjs';
import { btn } from './lib.mjs';
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel', MUESTRA_CLAVE: 'Muestra2026' } });
const lic0 = (db.T.Licencias || []).length;
const pg = await nuevaPagina({});
pg.setDefaultTimeout(60000);
await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(2000);
// a la pantalla de ingreso
await pg.evaluate(() => { S.lmodo = 'ing'; pintarLogin(); }); await pg.waitForTimeout(400);
await pg.fill('#l-user', '0000-0000'); await pg.waitForTimeout(200);
ok('Al escribir 0000-0000 pide «Clave de muestra»', await pg.evaluate(() => document.querySelector('#l-pass').closest('.fld').querySelector('span').textContent === 'Clave de muestra' && /muestra/.test(document.querySelector('#f-log button[type=submit]').textContent)));
await pg.fill('#l-pass', 'equivocada'); await btn(pg, /Entrar a la muestra/, 1500);
ok('Clave equivocada: no entra', /incorrecta/.test(await pg.evaluate(() => document.querySelector('#l-err').textContent)));
await pg.cap('muestra-login');
await pg.fill('#l-pass', 'Muestra2026'); await btn(pg, /Entrar a la muestra/, 3500);
ok('Clave correcta: lista de giros', await pg.evaluate(() => document.querySelectorAll('.mu-i').length) === 21);
await pg.cap('muestra-giros');
const giros = process.argv.slice(2).length ? process.argv.slice(2) : await pg.evaluate(() => MUESTRA_GIROS);
for (const g of giros) {
  const t0 = Date.now();
  if (!(await pg.evaluate(() => !!document.querySelector('.mu-i')))) { await pg.tocar('[data-a="muestraCambiar"]', 800); }
  await pg.tocar(`.mu-i[data-g="${g}"]`, 500);
  await pg.waitForFunction(() => !document.querySelector('#login') || document.querySelector('#login').hidden, null, { timeout: 90000 }).catch(() => {});
  await pg.waitForTimeout(1500);
  const info = await pg.evaluate(() => ({ prods: S.productos.filter(p => p.activo).length, fotos: S.productos.filter(p => p.activo && p.foto).length, nombre: S.config.nombre, bar: !!document.querySelector('#mu-bar'), giro: S.config.giro }));
  const ventas = await pg.evaluate(async () => { try { const r = await api('ventas', {}, true); return (Array.isArray(r) ? r : r.lista || r.ventas || []).length; } catch (e) { return -1; } });
  ok(`${g}: negocio «${info.nombre}» con ${info.prods} productos (${info.fotos} con foto), ${ventas} ventas, barra de muestra · ${Math.round((Date.now() - t0) / 1000)} s`, info.giro === g && info.prods >= 3 && ventas > 20 && info.bar, JSON.stringify(info) + ' ventas ' + ventas);
  if (['carwash', 'comida', 'boutique', 'veterinaria'].includes(g) || giros.length < 4) { await pg.ir('productos'); await pg.waitForTimeout(800); await pg.cap('muestra-' + g + '-productos'); await pg.ir('inicio'); await pg.waitForTimeout(800); await pg.cap('muestra-' + g + '-inicio'); }
  await pg.tocar('[data-a="muestraCambiar"]', 1000);
}
ok('No se creó ninguna cuenta en el servidor', (db.T.Licencias || []).length === lic0);
await pg.tocar('[data-a="muestraSalir"]', 2500);
ok('Salir: vuelve a la pantalla normal', await pg.evaluate(() => !muestraOn() && !DEMO.on));
await cerrar(); process.exit(0);
