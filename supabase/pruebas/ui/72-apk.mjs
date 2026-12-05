// 1.9.119: la APK se ofrece también en tablets Android con Chrome en «modo escritorio» (dicen «Linux», con pantalla táctil),
// y Ajustes tiene siempre la sección «App para Android» para descargarla aunque se haya cerrado el aviso.
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas TZ=America/Tegucigalpa node ui/72-apk.mjs
import { nuevaPagina, ok, cerrar, esperar, api, OUT } from './base.mjs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Tablet Express', nombre: 'Rosa', giro: 'variedades', whatsapp: '99887766', pin: '1234' });
const tok = r.data.token;
const UA = {
  telefono: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  tabletEscritorio: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
};
const barra = async (ua, toque, tablet) => { const pg = await nuevaPagina({ token: tok, ua, toque, tablet }); await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(3500); const b = !!(await pg.$('#apk-bar')); return { pg, b }; };

let { pg, b } = await barra(UA.telefono, true); ok('Teléfono Android: sale el aviso «Descarga la app para Android»', b); await pg.close();
({ pg, b } = await barra(UA.tabletEscritorio, true, true)); ok('Tablet Android en modo escritorio (Linux con pantalla táctil): sale el aviso', b); await pg.cap('tablet-aviso');
// Ajustes: sección «App para Android»
await pg.ir('ajustes'); await pg.waitForTimeout(500);
const sec = await pg.evaluate(() => { const s = document.querySelector('#aj-apk'); return s ? s.innerText.replace(/\s+/g, ' ') : ''; });
ok('Ajustes: sección «App para Android» con «Descargar APK»', /App para Android/.test(sec) && /Descargar APK/.test(sec), sec);
await pg.evaluate(() => document.querySelector('#aj-apk').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(900); await pg.locator('#aj-apk').screenshot({ path: OUT + '/ajustes-apk.png' });
await pg.tocar('#aj-apk [data-a="apkVer"]', 600);
const href = await pg.evaluate(() => { const a = document.querySelector('.apk-hoja a.apk-dl'); return a ? a.href : ''; });
ok('Ajustes › Descargar APK: abre los pasos con el enlace al archivo', /\/app\/gestion-de-negocio-vm\.apk$/.test(href), href);
const resp = await pg.evaluate(async h => { const r = await fetch(h, { method: 'HEAD' }); return r.status; }, href);
ok('El archivo de la APK responde', resp === 200, resp); await pg.close();
// Ajustes en la computadora: también sale (para copiar el enlace y mandarlo a la tablet)
({ pg, b } = await barra(UA.windows, false)); ok('Computadora Windows: no sale el aviso flotante', !b);
await pg.ir('ajustes'); await pg.waitForTimeout(500);
const secPc = await pg.evaluate(() => { const s = document.querySelector('#aj-apk'); return s ? s.innerText.replace(/\s+/g, ' ') : ''; });
ok('Computadora: Ajustes muestra «App para Android» con «Copiar enlace»', /App para Android/.test(secPc) && /Copiar enlace/.test(secPc), secPc);
await pg.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__copiado = t; } } }));
await pg.tocar('#aj-apk [data-a="apkCopiar"]', 500);
const cop = await pg.evaluate(() => window.__copiado || '');
ok('«Copiar enlace» copia la dirección completa de la APK', /^http:\/\/localhost:8765\/app\/gestion-de-negocio-vm\.apk$/.test(cop), cop); await pg.close();
// iPhone: no se ofrece (no instala APK)
({ pg, b } = await barra(UA.iphone, true)); ok('iPhone: no sale el aviso', !b);
await pg.ir('ajustes'); await pg.waitForTimeout(500);
ok('iPhone: Ajustes no muestra «App para Android»', !(await pg.$('#aj-apk'))); await pg.close();
await cerrar();
