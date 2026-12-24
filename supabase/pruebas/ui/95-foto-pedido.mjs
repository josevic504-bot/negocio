// Miniatura del producto en el detalle del pedido
import { api, db, nuevaPagina, ok, cerrar, fallas } from './base.mjs';
const foto = n => 'muestra/' + { a: 'arroz-1-lb', b: 'refresco-2-l' }[n] + '.webp';
const tok = (await api('registrar', { ciudad: 'San Pedro Sula', negocio: 'Boutique Valentina', nombre: 'Valentina Mejía', giro: 'boutique', whatsapp: '99990000', pin: '1234' })).data.token, neg = (await api('bootstrap', {}, tok)).data.negocioId;
await db.aplicar({ ops: [{ t: 'Licencias', op: 'upd', k: { id: neg }, row: { plus: 'si', estado: 'Activa' } }] });
await api('guardar', { entidad: 'Config', registro: { tienda: 'si', tiendaPagos: 'Efectivo', tiendaAbre: '00:00', tiendaCierra: '23:59', tiendaDias: '0,1,2,3,4,5,6' } }, tok);
const P = {}, cr = async (k, r) => { const x = await api('guardar', { entidad: 'Productos', registro: Object.assign({ tipo: 'producto', activo: true, tienda: true, stockMin: 1, costo: 50, stock: 6, categoria: 'Blusas' }, r) }, tok); P[k] = x.data.id; };
await cr('a', { nombre: 'Blusa corta' , precio: 320 }); await cr('b', { nombre: 'Blusa solo una manga', precio: 105 }); await cr('c', { nombre: 'Falda plisada', precio: 280 });
db.T.Productos.find(x => x.id === P.a).foto = foto('a'); db.T.Productos.find(x => x.id === P.b).foto = foto('b');
const r = await api('pedir', { negocio: neg, nombre: 'María López', telefono: '99110001', entrega: 'recoger', pago: 'Efectivo', items: ['a', 'b', 'c'].map(k => ({ id: P[k], cantidad: 1 })) }); const id = r.data.id;
await api('estadoPedido', { id, estado: 'confirmado' }, tok);
const pg = await nuevaPagina({ token: tok }), w = ms => pg.waitForTimeout(ms); await pg.goto('http://localhost:8765/'); await w(2500); await pg.evaluate(() => cerrarHojas()); await pg.ir('pedidos'); await w(500);
const abre = async () => { await pg.evaluate(i => ACC.verPedido({ dataset: { id: i } }), id); await w(900); };
await abre(); await pg.cap('despues');
const d = await pg.evaluate(() => ({ n: document.querySelectorAll('.sheet .tk-ft').length, im: [...document.querySelectorAll('.sheet .tk-ft img')].map(i => i.naturalWidth), desborda: document.documentElement.scrollWidth > innerWidth, alto: [...document.querySelectorAll('.sheet .tk')].map(e => Math.round(e.getBoundingClientRect().height)) }));
ok('3 renglones con miniatura, 2 con foto', d.n === 3 && d.im.length === 2 && d.im.every(x => x > 0), JSON.stringify(d)); ok('nada se sale de la pantalla', !d.desborda); console.log(JSON.stringify(d));
await pg.evaluate(() => document.querySelector('.tk-ftb').click()); await w(700); ok('al tocar se ve la foto grande', /Blusa corta/.test(await pg.hojaTxt())); await pg.cap('grande');
// Producto borrado y foto que falla
await pg.evaluate(async P => { cerrarHojas(); S.productos = S.productos.filter(x => x.id !== P.c); S.productos.find(x => x.id === P.b).foto = 'https://localhost:1/x.jpg'; }, P); await w(500); await abre(); await w(600);
ok('producto borrado: renglón sin foto; foto dañada: dibujo', await pg.evaluate(() => document.querySelectorAll('.sheet .tk').length === 3 && document.querySelectorAll('.sheet .tk-ft').length === 2 && document.querySelectorAll('.sheet .tk-ft img').length === 1)); await pg.cap('casos');
await cerrar(); process.exit(0);
