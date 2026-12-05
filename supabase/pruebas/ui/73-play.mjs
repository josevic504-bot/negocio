// 1.9.120: la app de Google Play abre con ?app=play y ahí no se ofrece comprar ni pagar la licencia (política de pagos de Play).
// En el navegador (y en la APK sin ?app=play) todo sigue igual.
// Ejecutar: cd supabase/pruebas && OUT=/ruta/capturas TZ=America/Tegucigalpa node ui/73-play.mjs
import { nuevaPagina, ok, cerrar, esperar, api, OUT } from './base.mjs';
const r = await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Pulpería Play', nombre: 'Marta', giro: 'tienda', whatsapp: '99881122', pin: '1234' });
const tok = r.data.token;
const visible = (pg, sel, txt) => pg.evaluate(([s, t]) => [...document.querySelectorAll(s)].some(e => e.getBoundingClientRect().width > 0 && (!t || e.textContent.includes(t))), [sel, txt]);
const revisar = async (pg, play) => {
  const q = play ? ' (app de Play)' : ' (navegador)';
  await pg.ir('ajustes'); await pg.waitForTimeout(500);
  await pg.evaluate(() => scrollTo(0, 0)); await pg.cap('ajustes' + (play ? '-play' : ''));
  const activar = await visible(pg, '#banner a', 'Activar');
  ok('Ajustes: botón «Activar» de la prueba ' + (play ? 'oculto' : 'visible') + q, play ? !activar : activar);
  await pg.evaluate(() => ACC.plusInfo()); await pg.waitForTimeout(400);
  await pg.cap('plus' + (play ? '-play' : ''));
  const plus = await visible(pg, '.plus-card a', 'Solicitar Plus');
  ok('Plan Plus: «Solicitar Plus» ' + (play ? 'oculto' : 'visible') + q, play ? !plus : plus);
  ok('Plan Plus: «Tengo la contraseña» sigue' + q, await visible(pg, '.plus-card [data-a="activarPlus"]'));
  await pg.evaluate(() => cerrarHojas());
  const cobro = await pg.evaluate(() => { S.cobroVM = { vencidas: [{ id: 'c1', c: 'Cuota 1', m: 500, f: hoy() }], total: 500, atraso: 0, pausaEl: hoy() }; S.cobroVisto = false; return { banner: bannerCobro(), avisa: debeAvisarCobro() }; });
  ok('Recordatorio de pago ' + (play ? 'no sale' : 'sale') + q, play ? (!cobro.banner && !cobro.avisa) : (!!cobro.banner && cobro.avisa));
  await pg.evaluate(() => { S.cobroVM = null; mostrarVencida({ tipo: 'prueba', nombre: 'Pulpería Play' }); }); await pg.waitForTimeout(300);
  const wa = await visible(pg, '#login a.btn', 'Activar por WhatsApp'), txt = await pg.evaluate(() => document.querySelector('#login').innerText);
  ok('Prueba terminada: «Activar por WhatsApp» ' + (play ? 'oculto' : 'visible') + q, play ? (!wa && !/al activarlo/.test(txt) && /información está guardada/.test(txt)) : (wa && /al activarlo/.test(txt)), txt.slice(0, 200));
  const sop = await visible(pg, '#login a.btn', 'Hablar con soporte'), sopHref = await pg.evaluate(() => { const a = [...document.querySelectorAll('#login a.btn')].find(e => e.textContent.includes('Hablar con soporte')); return a ? decodeURIComponent(a.href) : ''; });
  ok('Prueba terminada: «Hablar con soporte» ' + (play ? 'visible, con mensaje que no habla de activar ni pagar' : 'no sale') + q, play ? (sop && /necesito ayuda con la cuenta de Pulpería Play/.test(sopHref) && !/activ|pag/i.test(sopHref)) : !sop, sopHref);
  await pg.cap('vencida' + (play ? '-play' : ''));
  await pg.evaluate(() => mostrarVencida({ tipo: 'pago', nombre: 'Pulpería Play', total: 500, conceptos: ['Cuota 1'] })); await pg.waitForTimeout(300);
  const pago = await visible(pg, '#login a.btn', 'Ya pagué');
  ok('Programa en pausa: «Ya pagué · enviar comprobante» ' + (play ? 'oculto' : 'visible') + q, play ? !pago : pago);
  ok('Programa en pausa: «Hablar con soporte» ' + (play ? 'visible' : 'no sale') + q, play === (await visible(pg, '#login a.btn', 'Hablar con soporte')));
};
let pg = await nuevaPagina({ token: tok }); await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(1200);
ok('Navegador: no queda marcado como app de Play', !(await pg.evaluate(() => enPlay())));
await revisar(pg, false); await pg.close();
pg = await nuevaPagina({ token: tok }); await pg.goto('http://localhost:8765/?app=play'); await esperar(pg, 8000); await pg.waitForTimeout(1200);
ok('Con ?app=play queda marcado como app de Play', await pg.evaluate(() => enPlay() && document.documentElement.classList.contains('en-play')));
await pg.cap('play-inicio');
await revisar(pg, true);
await pg.goto('http://localhost:8765/'); await esperar(pg, 8000); await pg.waitForTimeout(800);
ok('Sigue como app de Play al recargar sin ?app=play (misma sesión)', await pg.evaluate(() => enPlay()));
await cerrar();
