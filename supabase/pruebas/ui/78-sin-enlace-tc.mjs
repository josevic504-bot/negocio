// Quitar el enlace «Descubre más tiendas hondureñas» del pie de la tienda de un solo cliente (2026-12-10, pedido para Cripto
// Streaming). Se marca en Panel › Revisar Tiendas Catrachas. Ejecutar: cd supabase/pruebas && node ui/78-sin-enlace-tc.mjs
import { nuevaPagina, ok, cerrar, api, db } from './base.mjs';
await db.aplicar({ props: { PANEL_CLAVE: 'clave123' } });
const nuevo = async (negocio, wa) => {
  const r = await api('registrar', { ciudad: 'La Ceiba', negocio, nombre: 'Carlos', giro: 'tienda', whatsapp: wa, pin: '1234' });
  const nid = (await api('bootstrap', {}, r.data.token)).data.negocioId;
  await api('guardar', { entidad: 'Productos', registro: { nombre: 'Palazo talla única', precio: 180, costo: 90, stock: 4, tipo: 'producto', activo: true, tienda: true, categoria: 'Ropa', foto: 'https://example.com/p.jpg' } }, r.data.token);
  return nid;
};
const CRIPTO = await nuevo('Cripto Prueba', '33110001'), OTRA = await nuevo('Boutique Otra', '33110002');
const PT = (await api('panelLogin', { clave: 'clave123' })).data.token;
const pie = async nid => { const t = await nuevaPagina(); await t.goto('http://localhost:8765/?tienda=' + nid); await t.waitForTimeout(2500); return t; };

let t = await pie(CRIPTO);
ok('antes: la tienda muestra «Descubre más tiendas hondureñas»', await t.locator('.tc-link').count() === 1);
let r = await api('panelTCMarcar', { id: CRIPTO, s: true }, undefined, { panel: PT });
ok('el Panel marca la tienda sin enlace', r.ok && r.data.sinEnlace === true, r.error);
t = await pie(CRIPTO);
ok('después: su tienda ya no muestra el enlace', await t.locator('.tc-link').count() === 0);
ok('… y el pie sigue con su nombre y teléfono', /Cripto Prueba/.test(await t.locator('#t-contacto').innerText()));
await t.evaluate(() => document.getElementById('t-contacto').scrollIntoView({ block: 'center' })); await t.waitForTimeout(300);
await t.cap('tienda-sin-enlace');
const o = await pie(OTRA);
ok('otra tienda sigue mostrando el enlace', await o.locator('.tc-link').count() === 1);
const c = JSON.parse(db.T.Licencias.find(l => l.id === CRIPTO).catrachas || '{}');
ok('no la oculta ni la destaca en el directorio', c.s === 1 && !c.o && !c.d, JSON.stringify(c));

// Panel › Revisar Tiendas Catrachas: marca y botón
await db.aplicar({ ops: [CRIPTO, OTRA].map(id => ({ t: 'Licencias', op: 'upd', k: { id }, row: { plus: 'si', estado: 'Activa' } })) });
const pp = await nuevaPagina();
await pp.goto('http://localhost:8765/?panel'); await pp.waitForTimeout(1500);
const inp = pp.locator('input[type=password]').first(); await inp.fill('clave123'); await inp.press('Enter'); await pp.waitForTimeout(2500);
await pp.evaluate(() => ACC.panelTCRevisar()); await pp.waitForTimeout(2500);
const txt = await pp.evaluate(() => document.body.innerText);
ok('Revisar muestra «Sin enlace en su tienda» en Cripto', /Sin enlace en su tienda/.test(txt), txt.slice(0, 300));
ok('y el botón para volver a ponerlo', /Poner enlace en su tienda/.test(txt) && /Quitar enlace de su tienda/.test(txt));
await pp.addStyleTag({ content: '#toasts{display:none!important}' });
await pp.cap('panel-revisar');
await pp.evaluate(id => document.querySelector(`[data-s="${id}"]`).click(), CRIPTO); await pp.waitForTimeout(1500);
ok('el botón vuelve a poner el enlace', JSON.parse(db.T.Licencias.find(l => l.id === CRIPTO).catrachas || '{}').s === undefined);
await cerrar();
