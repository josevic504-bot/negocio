// 1.9.154 · Lista completa y «Rebajar todo de una vez» · node ui/92-ofertas-todo.mjs
import { api, db, nuevaPagina, ok, cerrar } from './base.mjs';
await db.aplicar({ props: { PANEL_CLAVE: 'clave-panel' } }); const PT = (await api('panelLogin', { clave: 'clave-panel' })).data.token;
const tok = (await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Boutique Amapola', nombre: 'Lucía Mejía', giro: 'boutique', whatsapp: '99990000', pin: '1234' })).data.token, neg = (await api('bootstrap', {}, tok)).data.negocioId;
await db.aplicar({ ops: [{ t: 'Licencias', op: 'upd', k: { id: neg }, row: { plus: 'si', estado: 'Activa' } }] });
await api('guardar', { entidad: 'Config', registro: { tienda: 'si', tema: 'fucsia', tiendaPagos: 'Efectivo', tiendaAbre: '00:00', tiendaCierra: '23:59', tiendaDias: '0,1,2,3,4,5,6' } }, tok);
await api('panelBeta', { clave: 'ofertas', id: neg, on: true }, undefined, { panel: PT });
for (const p of db.T.Productos) p.activo = false;
const dia = n => new Date(Date.now() - 216e5 + n * 864e5).toISOString().slice(0, 10), ids = [];
const cats = ['Blusas', 'Damas', 'Vestidos', 'Caballeros', 'Calzado', 'Accesorios'], nom = ['Blusa', 'Pantalón', 'Vestido', 'Camisa', 'Sandalia', 'Collar'], est = ['clásico', 'floral', 'negro', 'casual', 'elegante', 'de fiesta'];
const cr = async r => (await api('guardar', { entidad: 'Productos', registro: Object.assign({ tipo: 'producto', activo: true, tienda: true, stock: 5 }, r) }, tok)).data.id;
for (let i = 0; i < 176; i++) { const c = i % 6, precio = 150 + (i * 35) % 500; ids.push(await cr({ nombre: `${nom[c]} ${est[(i / 6 | 0) % 6]} ${i + 1}`, categoria: cats[c], precio, costo: i % 10 === 0 ? Math.round(precio * 0.85) : Math.round(precio * 0.55) })); }
const V = await cr({ nombre: 'Zapato con precio por talla', categoria: 'Calzado', precio: 400, stock: 0, costo: 200, opciones: 'Talla: S, M', variantes: JSON.stringify({ 'Talla: S': { s: 3 }, 'Talla: M': { s: 3, p: 500 } }) });
for (const id of ids.slice(0, 84)) await api('oferta', { op: 'guardar', id, pct: 7, desde: dia(0), hasta: dia(6) }, tok);
const cfg = () => JSON.parse(db.T.Config.find(x => x.clave === 'ofertas').valor).l;
const pg = await nuevaPagina({ token: tok }), w = ms => pg.waitForTimeout(ms); await pg.goto('http://localhost:8765/'); await w(2500); await pg.evaluate(() => cerrarHojas()); await pg.ir('ofertas');
// 1. lista completa
await pg.accion('ofertaNueva', 700); ok('empieza con 80 o 160, no todo de golpe', await pg.evaluate(() => document.querySelectorAll('#ea-l .li').length) < 177);
for (let i = 0; i < 6; i++) { await pg.evaluate(() => [...document.querySelectorAll('#ea-l .li')].pop().scrollIntoView()); await w(350); }
ok('bajando salen los 177, hasta el último', await pg.evaluate(() => { const l = [...document.querySelectorAll('#ea-l .li')]; return l.length === 177 && /Zapato con precio/.test(l.pop().innerText) && !document.querySelector('#ea-mas'); }), await pg.evaluate(() => document.querySelectorAll('#ea-l .li').length)); await pg.cap('lista-completa');
await pg.fill('#ea-q', 'collar'); await w(300); ok('buscar sigue igual', await pg.evaluate(() => [...document.querySelectorAll('#ea-l .li')].every(x => /Collar/.test(x.innerText)))); await pg.evaluate(() => cerrarHojas()); await w(400);
// 2. rebajar todo
await pg.evaluate(() => scrollTo(0, 0)); await w(300); await pg.cap('boton');
await pg.accion('ofertaVarios', 600); const pct = v => pg.evaluate(v => document.querySelector(`#ov-p [data-v="${v}"]`).click(), v), bot = () => pg.evaluate(() => [...document.querySelectorAll('.sheet-f .btn')].pop().click());
await pct(20); await w(200); let h = await pg.hojaTxt(); ok('177 − 84 con oferta − los que pierden', /No tocar los 84/.test(h) && /No incluir \d+ que se venderían con pérdida/.test(h), h); const pier = Number(/No incluir (\d+)/.exec(h)[1]), n = Number(/Rebajar (\d+) productos/.exec(h)[1]); console.log('   pierden', pier, 'van', n);
await pg.cap('hoja'); await pg.evaluate(() => { document.querySelector('.sheet-b').scrollTop = 9999; }); await w(200); await pg.cap('hoja-abajo');
const antes = JSON.stringify(ids.slice(0, 84).map(i => cfg()[i])); await bot(); await w(1200); let c = cfg();
ok('publica los que dijo', Object.keys(c).length === 84 + n, Object.keys(c).length); ok('no tocó los 84', JSON.stringify(ids.slice(0, 84).map(i => c[i])) === antes); ok('talla con precio propio entra con %', c[V] && c[V].p === 20);
ok('ninguno con pérdida', ids.slice(84).filter(i => c[i]).every(i => { const p = db.T.Productos.find(x => x.id === i); return p.precio * 0.8 / 1 >= p.costo; })); await pg.evaluate(() => scrollTo(0, 0)); await w(3000); await pg.cap('resultado');
// lempiras, una categoría, encima de lo anterior
await pg.accion('ofertaVarios', 600); await pg.evaluate(() => { [...document.querySelectorAll('#ov-c .chip')].find(b => /Calzado/.test(b.innerText)).click(); document.querySelector('#ov-m [data-m="m"]').click(); }); await pct(25); await pg.evaluate(() => { const y = document.querySelector('#ov-ya'); if (y.checked) y.click(); }); await w(200); h = await pg.hojaTxt(); ok('lempiras: el de talla con precio propio queda fuera', /1 queda fuera/.test(h), h); await pg.evaluate(() => { document.querySelector('.sheet-b').scrollTop = 0; }); await pg.cap('lempiras'); await bot(); await w(1000); c = cfg();
const calz = db.T.Productos.filter(p => p.activo && p.categoria === 'Calzado' && p.id !== V); ok('Calzado: precio − 25', calz.filter(p => c[p.id] && c[p.id].m === p.precio - 25).length >= calz.length - 3 && !Object.entries(c).some(([i, x]) => x.m && !calz.find(p => p.id === i)));
await pg.accion('ofertaVarios', 600); await pg.fill('#ov-o', '95'); await bot(); await w(400); ok('95 %: no deja', !/95/.test(JSON.stringify(Object.values(cfg()).map(x => x.p)))); await pg.evaluate(() => cerrarHojas()); await w(300);
// tienda y cobro
const t = await nuevaPagina({}); await t.goto('http://localhost:8765/?tienda=' + neg); await t.waitForTimeout(2500); ok('la tienda muestra la rebaja', await t.evaluate(() => document.querySelectorAll('.of-c').length) > 150); await t.cap('tienda');
// quitar todas
await pg.accion('ofertaQuitarTodas', 500); await pg.cap('quitar'); await bot(); await w(1000); ok('quitar todas', Object.keys(cfg()).length === 0 && /Crea tu primera oferta/.test(await pg.txt())); await pg.cap('vacia');
// servidor
const o = d => api('oferta', d, tok); ok('sin fechas: rechaza', !(await o({ op: 'varios', ids, pct: 10 })).ok); ok('sin rebaja: rechaza', !(await o({ op: 'varios', ids, hasta: dia(3) })).ok); ok('sin productos: rechaza', !(await o({ op: 'varios', ids: [], pct: 10, hasta: dia(3) })).ok); const z = await o({ op: 'varios', ids: ['nada', '__proto__', ids[0], ids[0]], pct: 10, hasta: dia(3) }); ok('ignora los que no existen y repetidos', z.ok && z.data.n === 1 && z.data.fuera === 2, z);
await api('guardarUsuario', { registro: { usuario: '99112233', nombre: 'Caja', rol: 'cajero', activo: true }, clave: '1111' }, tok); const tc = (await api('login', { whatsapp: '99112233', pin: '1111' })).data.token; ok('cajero no puede', !(await api('oferta', { op: 'varios', ids, pct: 10, hasta: dia(3) }, tc)).ok);
await cerrar(); process.exit(0);
