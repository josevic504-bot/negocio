// GESTIÓN DE NEGOCIO VM · Servidor en Supabase (Edge Function «api»)
// Recibe lo mismo que el Apps Script (POST con {action, token, panel, data}) y responde igual ({ok, data | error}).
// El Codigo.gs se descarga del repositorio al arrancar: publicar en GitHub actualiza el servidor (ya no se pega en Apps Script).
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { htmlAPdf } from './pdf.js';
import { jsPDF } from 'npm:jspdf@2.5.1';
import * as XLSX from 'npm:xlsx@0.18.5';

const URL_SB = Deno.env.get('SUPABASE_URL')!;
const CLAVE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CODIGO_URL = Deno.env.get('CODIGO_URL') || 'https://raw.githubusercontent.com/josevic504-bot/negocio/main/Codigo.gs';
// El motor (servidor.js) también se toma de GitHub (rama supabase), igual que el Codigo.gs
const MOTOR_URL = Deno.env.get('MOTOR_URL') || 'https://raw.githubusercontent.com/josevic504-bot/negocio/supabase/supabase/functions/api/servidor.js';
const BUCKET = 'archivos';
const WEB_PERMITIDA = ['https://open.er-api.com/'];

// Vista previa de enlaces de compras en línea: foto y nombre que la página da para compartir (og:title / og:image).
// Solo tiendas conocidas y por https (cada redirección se revisa); se lee como mucho 600 KB de la página.
const TIENDAS_VP = ['temu.com', 'shein.com', 'sheinlink.com', 'amazon.com', 'amzn.to', 'a.co', 'aliexpress.com', 'aliexpress.us', 'ebay.com', 'walmart.com', 'target.com', 'etsy.com'];
const tiendaOk = (u: string) => { try { const x = new URL(u); return x.protocol === 'https:' && TIENDAS_VP.some(d => x.hostname === d || x.hostname.endsWith('.' + d)); } catch (_e) { return false; } };
const entHtml = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(+d));
async function vistaPrevia(url: string) {
  const nada = { texto: '{}', codigo: 204 };
  try {
    let u = url, r: Response | null = null;
    for (let i = 0; i < 6; i++) {
      if (!tiendaOk(u)) return nada;
      r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(5000), headers: { 'User-Agent': 'WhatsApp/2.24.6.77 A', 'Accept': 'text/html', 'Accept-Language': 'es-419,es;q=0.9' } });
      const loc = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
      if (!loc) break;
      u = new URL(loc, u).toString(); r = null;
    }
    if (!r || !r.ok || !r.body) return nada;
    const lector = r.body.getReader(), dec = new TextDecoder(); let html = '';
    while (html.length < 600000) { const { done, value } = await lector.read(); if (done) break; html += dec.decode(value, { stream: true }); if (/<\/head>/i.test(html)) break; }
    try { lector.cancel(); } catch (_e) { /* nada */ }
    const meta = (k: string) => { const m = new RegExp('<meta[^>]+(?:property|name)=["\']' + k + '["\'][^>]*>', 'i').exec(html); if (!m) return ''; const c = /content=(?:"([^"]*)"|'([^']*)')/i.exec(m[0]); return c ? entHtml(c[1] ?? c[2] ?? '').trim() : ''; };
    const titulo = meta('og:title') || meta('twitter:title') || entHtml((/<title[^>]*>([^<]*)<\/title>/i.exec(html) || ['', ''])[1]).trim();
    let img = meta('og:image') || meta('og:image:secure_url') || meta('twitter:image');
    if (img) { try { img = new URL(img, u).toString(); } catch (_e) { img = ''; } }
    if (!/^https:/.test(img)) img = '';
    const sitio = meta('og:site_name') || new URL(u).hostname.replace(/^(www|m|share|es|us)\./, '');
    if (!titulo) return nada;
    return { texto: JSON.stringify({ titulo: titulo.slice(0, 200), img: img.slice(0, 600), sitio: sitio.slice(0, 40) }), codigo: 200 };
  } catch (_e) { return nada; }
}

const cab = { apikey: CLAVE, Authorization: 'Bearer ' + CLAVE, 'Content-Type': 'application/json' };
async function rpc(fn: string, p: unknown) {
  const r = await fetch(`${URL_SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: cab, body: JSON.stringify({ p }) });
  if (!r.ok) throw new Error('Base de datos: ' + r.status + ' ' + (await r.text()).slice(0, 300));
  const txt = await r.text();
  if (fn.indexOf('api_') === 0) contarDatos('base', txt);
  return JSON.parse(txt);
}
/* Estimado de lo que Supabase cobra como «datos» (Panel › Uso de Supabase): lo que se lee de la base y lo que se responde, ya comprimido.
   No se comprime todo (gastaría procesador): 1 de cada 25 sirve de muestra para saber cuánto se encoge. */
const MUESTRA: Record<string, { n: number; r: number }> = {};
function contarDatos(k: string, txt: string) {
  try {
    const m = MUESTRA[k] || (MUESTRA[k] = { n: 0, r: 0.15 }), largo = Buffer.byteLength(txt);
    if (largo > 1000 && m.n++ % 25 === 0) { const x = gzipSync(txt.slice(0, 300000), { level: 1 }).length / Buffer.byteLength(txt.slice(0, 300000)); m.r = m.n === 1 ? x : m.r * 0.7 + x * 0.3; }
    const key = diaHN() + '\u0001l\u0001' + k, o = USO.get(key) || { n: 0, b: 0 };
    o.n++; o.b += Math.round(largo > 1000 ? largo * m.r : largo) + 350; USO.set(key, o);
  } catch (_e) { /* contar nunca frena una respuesta */ }
}
// Tareas que siguen después de responder (avisos al teléfono y aviso de cambios): la respuesta no las espera
const despues = (p: Promise<unknown>) => { const q = p.catch(e => console.log('Tarea de fondo falló:', String(e))); const er = (globalThis as any).EdgeRuntime; if (er && er.waitUntil) er.waitUntil(q); else return q; };
const SUBS = `${URL_SB}/rest/v1/PushSubs`;
async function subsDe(negocio: string, endpoint?: string) {
  const r = await fetch(SUBS + '?select=*&negocio=eq.' + encodeURIComponent(negocio) + (endpoint ? '&endpoint=eq.' + encodeURIComponent(endpoint) : ''), { headers: cab });
  if (!r.ok) throw new Error('PushSubs ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}
// Manda un aviso a todos los teléfonos del negocio que lo tienen activado (menos los que apagaron ese tipo)
async function enviarPush(p: any, vapid: any) {
  if (!vapid || !vapid.pub || !vapid.priv) { console.log('Aviso sin llaves VAPID'); return; }
  const subs = (await subsDe(p.negocio, p.endpoint)).filter((s: any) => (',' + s.apagados + ',').indexOf(',' + p.tipo + ',') < 0);
  if (!subs.length) return;
  const carga = JSON.stringify({ titulo: p.titulo, cuerpo: p.cuerpo, vista: p.vista || 'inicio', url: p.url || '', tag: 'gnvm-' + (p.tag || p.tipo) });
  // Se carga solo al mandar un aviso: si fallara, el resto del servidor sigue igual
  const webpush = (await import('npm:web-push@3.6.7')).default;
  let ok = 0;
  await Promise.all(subs.map(async (s: any) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga,
        { vapidDetails: { subject: 'mailto:molinasolucionesdigitales@gmail.com', publicKey: vapid.pub, privateKey: vapid.priv }, TTL: 86400, urgency: 'high' });
      ok++;
    } catch (e: any) {
      // El teléfono quitó el permiso o desinstaló: se borra
      if (e && (e.statusCode === 404 || e.statusCode === 410)) await fetch(SUBS + '?endpoint=eq.' + encodeURIComponent(s.endpoint), { method: 'DELETE', headers: cab });
      else console.log('Aviso no enviado', e && e.statusCode, String(e && e.body || e).slice(0, 200));
    }
  }));
  console.log('Aviso ' + p.tipo + ' · ' + p.negocio + ' · ' + ok + '/' + subs.length);
}
const urlArchivo = (ruta: string) => `${URL_SB}/storage/v1/object/public/${BUCKET}/${ruta}`;
const rutaDeUrl = (u: string) => { const pre = `${URL_SB}/storage/v1/object/public/${BUCKET}/`; return u.indexOf(pre) === 0 ? u.slice(pre.length) : null; };

const db = {
  cargar: (p: unknown) => rpc('api_cargar', p),
  aplicar: (p: unknown) => rpc('api_aplicar', p),
  uso: (p: unknown) => rpc('uso_ver', p), // Panel › Uso de Supabase
  async web(url: string) {
    if (url.indexOf('vistaprevia:') === 0) return vistaPrevia(url.slice(12));
    if (!WEB_PERMITIDA.some(w => url.indexOf(w) === 0)) return { texto: '', codigo: 403 };
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
      return { texto: await r.text(), codigo: r.status };
    } catch (_e) { return { texto: '', codigo: 599 }; }
  },
  async push(q: any) {
    if (q.lista) { const r = await fetch(SUBS + '?select=negocio,apagados', { headers: cab }); if (!r.ok) throw new Error('PushSubs ' + r.status); return r.json(); }
    if (q.guardar) {
      const r = await fetch(SUBS + '?on_conflict=endpoint,negocio', { method: 'POST', headers: { ...cab, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ ...q.guardar, ultimo: new Date().toISOString() }) });
      if (!r.ok) throw new Error('PushSubs ' + r.status + ' ' + (await r.text()).slice(0, 200));
      return true;
    }
    if (q.quitar) { await fetch(SUBS + '?endpoint=eq.' + encodeURIComponent(q.quitar.endpoint) + '&negocio=eq.' + encodeURIComponent(q.quitar.negocio), { method: 'DELETE', headers: cab }); return true; }
  },
  async efecto(e: any) {
    if (e.push) { if (e.push.endpoint) await enviarPush(e.push, e.vapid); else despues(enviarPush(e.push, e.vapid)); return; }
    if (e.rt) {
      despues(fetch(`${URL_SB}/realtime/v1/api/broadcast`, { method: 'POST', headers: cab,
        body: JSON.stringify({ messages: [{ topic: e.rt.canal, event: 'cambio', payload: { t: e.rt.t, dev: e.rt.dev }, private: false }] }) })
        .then(async r => { if (!r.ok) console.log('Aviso de cambio falló', r.status, (await r.text()).slice(0, 200)); }));
      return;
    }
    if (e.subir) {
      const r = await fetch(`${URL_SB}/storage/v1/object/${BUCKET}/${e.subir.ruta}`, {
        method: 'POST', headers: { apikey: CLAVE, Authorization: 'Bearer ' + CLAVE, 'Content-Type': e.subir.mime || 'image/jpeg', 'x-upsert': 'true',
          // Las fotos llevan nombre único y nunca cambian: el teléfono las guarda un año y no las vuelve a bajar (dic-2026). Los PDF no.
          ...(/^image\//.test(e.subir.mime || 'image/jpeg') ? { 'Cache-Control': 'max-age=31536000' } : {}) },
        body: e.subir.html ? htmlAPdf(jsPDF, e.subir.html) : Buffer.from(e.subir.b64, 'base64')
      });
      if (!r.ok) console.log('No se subió el archivo', e.subir.ruta, r.status, await r.text());
    } else if (e.borrar) {
      await fetch(`${URL_SB}/storage/v1/object/${BUCKET}/${e.borrar}`, { method: 'DELETE', headers: { apikey: CLAVE, Authorization: 'Bearer ' + CLAVE } });
    } else if (e.correo) {
      // El correo sale por un Apps Script pequeño de la cuenta de Gmail del negocio (CORREO_URL y CORREO_CLAVE en la tabla Propiedades)
      if (!e.relay || !e.relay.url) { console.log('Correo sin enviar (falta CORREO_URL):', e.correo.to, e.correo.subject); return; }
      // Respaldo quincenal: llegan las hojas y aquí se arma el Excel adjunto (si pesa más de ~18 MB sale sin adjunto)
      let adjuntos: any[] | undefined, nota = '';
      if (Array.isArray(e.correo.hojas) && e.correo.hojas.length) {
        const wb = XLSX.utils.book_new(), usados = new Set<string>();
        for (const h of e.correo.hojas) {
          let n = String(h.n || 'Hoja').replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31) || 'Hoja'; while (usados.has(n.toLowerCase())) n = n.slice(0, 29) + '_';
          usados.add(n.toLowerCase()); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(h.filas || []), n);
        }
        const b64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx', compression: true }) as string;
        if (b64.length < 24_000_000) adjuntos = [{ nombre: e.correo.archivo || 'Respaldo.xlsx', b64, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }];
        else nota = '<p style="font-size:12px;color:#a00">Tu respaldo es muy grande para ir adjunto. Descárgalo desde la app: Ajustes › Respaldo de mi negocio.</p>';
      }
      const r = await fetch(e.relay.url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, redirect: 'follow', signal: AbortSignal.timeout(adjuntos ? 45000 : 15000),
        body: JSON.stringify({ clave: e.relay.clave, to: e.correo.to, subject: e.correo.subject, htmlBody: (e.correo.htmlBody || '') + nota, body: e.correo.body || '', adjuntos }) });
      console.log('Correo enviado:', e.correo.subject, r.status);
    }
  }
};

let servidor: any = null, cargando: Promise<any> | null = null, cargadoEn = 0;
let motor: any = null, motorSrc = '', usandoCopia = false;
// Copia de respaldo: la última pareja motor + Codigo.gs que arrancó bien se guarda en la tabla ServidorCopia.
// Si GitHub no responde (o manda algo que no arranca) y el servidor está vacío, arranca con esa copia.
const COPIA = `${URL_SB}/rest/v1/ServidorCopia`;
const ESPERA_GITHUB = 5000;
const huella = (t: string) => createHash('sha256').update(t).digest('hex');
const compilarMotor = (t: string) => new Function(t.replace(/^export function /gm, 'function ') + '\nreturn { crearServidor, crearMapa };')();
const opciones = () => ({ sha256: (b: Uint8Array) => createHash('sha256').update(b).digest(), log: (m: string) => console.log(m), urlArchivo, rutaDeUrl, correo: 'molinasolucionesdigitales@gmail.com' });
async function bajar(url: string) {
  const r = await fetch(url + '?t=' + Math.floor(Date.now() / 60000), { signal: AbortSignal.timeout(ESPERA_GITHUB) });
  if (!r.ok) throw new Error('GitHub respondió ' + r.status);
  const t = await r.text();
  if (!t.trim()) throw new Error('GitHub mandó un archivo vacío');
  return t;
}
async function guardarCopia(motorTxt: string, codigoTxt: string) {
  const filas = [{ nombre: 'motor', src: motorTxt, huella: huella(motorTxt) }, { nombre: 'codigo', src: codigoTxt, huella: huella(codigoTxt) }];
  const r = await fetch(COPIA + '?select=nombre,huella', { headers: cab, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('No se pudo leer la copia: ' + r.status);
  const hay: Record<string, string> = {};
  for (const f of await r.json()) hay[f.nombre] = f.huella;
  const cambian = filas.filter(f => hay[f.nombre] !== f.huella).map(f => ({ ...f, actualizado: new Date().toISOString() }));
  if (!cambian.length) return;
  const w = await fetch(COPIA + '?on_conflict=nombre', { method: 'POST', headers: { ...cab, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(cambian) });
  if (!w.ok) throw new Error('No se pudo guardar la copia: ' + w.status + ' ' + (await w.text()).slice(0, 200));
  console.log('Copia de respaldo guardada: ' + cambian.map(f => f.nombre).join(' y '));
}
async function arrancarConCopia(motivo: string) {
  const r = await fetch(COPIA + '?select=nombre,src', { headers: cab, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('GitHub falló (' + motivo + ') y no se pudo leer la copia: ' + r.status);
  const c: Record<string, string> = {};
  for (const f of await r.json()) c[f.nombre] = f.src;
  if (!c.motor || !c.codigo) throw new Error('GitHub falló (' + motivo + ') y todavía no hay copia de respaldo');
  const m = compilarMotor(c.motor);
  const s = m.crearServidor(c.codigo, db, opciones());
  s.src = c.codigo; motor = m; motorSrc = c.motor; servidor = s; usandoCopia = true;
  console.log('Usando la copia de respaldo · versión ' + s.version + ' · motivo: ' + motivo);
}
async function cargar() {
  let src = '', motorTxt = '';
  try {
    [src, motorTxt] = await Promise.all([bajar(CODIGO_URL), bajar(MOTOR_URL)]);
  } catch (e) {
    if (servidor) console.log('Sigue la versión anterior:', String(e));
    else await arrancarConCopia(String(e));
    return;
  }
  if (servidor && src === servidor.src && motorTxt === motorSrc) return;
  try {
    const t0 = Date.now();
    const m = motor && motorTxt === motorSrc ? motor : compilarMotor(motorTxt);
    const s = m.crearServidor(src, db, opciones());
    s.src = src; servidor = s; motor = m; motorSrc = motorTxt; usandoCopia = false;
    console.log('Servidor listo · versión ' + s.version + ' · preparar ' + (Date.now() - t0) + ' ms');
    despues(guardarCopia(motorTxt, src));
  } catch (e) {
    if (servidor) console.log('El código nuevo de GitHub no arrancó; sigue la versión anterior:', String(e));
    else await arrancarConCopia('el código de GitHub no arrancó: ' + String(e));
  }
}
function obtenerServidor() {
  // Se vuelve a descargar de GitHub cada 5 minutos por si se publicó una versión nueva.
  // Con el servidor ya listo, la descarga va por detrás: ninguna solicitud la espera.
  if (servidor && Date.now() - cargadoEn < 300000) return Promise.resolve(servidor);
  if (!cargando) cargando = cargar().finally(() => { cargadoEn = Date.now(); cargando = null; }).then(() => servidor);
  if (servidor) { despues(cargando); return Promise.resolve(servidor); }
  return cargando;
}

// Huella de la conexión: 16 letras del SHA-256 de la dirección; sirve para contar intentos fallidos sin guardar la dirección
function huellaIp(req: Request) {
  const h = req.headers, ip = (h.get('cf-connecting-ip') || (h.get('x-forwarded-for') || '').split(',')[0] || h.get('x-real-ip') || '').trim();
  return ip ? createHash('sha256').update('gnvm|' + ip).digest('hex').slice(0, 16) : '';
}
/* Uso del servidor (Panel › Uso de Supabase): se cuentan las llamadas y los datos que responde, por día (hora de Honduras),
   por función y por negocio. Se juntan unos segundos y se mandan de una vez con uso_sumar(); si el mes va a pasar del 80 %
   del plan gratis, uso_sumar devuelve una alerta (una vez al día) que llega al teléfono de Vic como aviso del Panel. */
const USO = new Map<string, { n: number; b: number }>();
let usoProgramado = false;
const diaHN = () => new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);
function contarUso(body: any, bytes: number) {
  try {
    const d = diaHN(), a = String(body && (body.action || (body.tarea ? 'tarea:' + body.tarea : '')) || 'otro').slice(0, 60);
    let t = 'n', k = 'SIN';
    if (body && body.panel) k = 'PANEL';
    else if (body && body.token) { t = 'tok'; k = String(body.token).slice(0, 120); }
    else if (body && body.data && body.data.tienda) { t = 'tienda'; k = String(body.data.tienda).slice(0, 40); }
    else if (body && body.tarea) k = 'TAREAS';
    for (const [tt, kk] of [['a', a], [t, k]]) {
      const key = d + '\u0001' + tt + '\u0001' + kk, o = USO.get(key) || { n: 0, b: 0 };
      o.n++; o.b += bytes; USO.set(key, o);
    }
    if (!usoProgramado) { usoProgramado = true; despues(new Promise(r => setTimeout(r, 4000)).then(vaciarUso)); }
  } catch (_e) { /* contar nunca frena una respuesta */ }
}
async function vaciarUso() {
  usoProgramado = false;
  if (!USO.size) return;
  const filas = [...USO.entries()].map(([key, o]) => { const [d, t, k] = key.split('\u0001'); return { d, t, k, n: o.n, b: o.b }; });
  USO.clear();
  const r = await rpc('uso_sumar', { filas });
  if (r && r.alerta) await enviarPush({ negocio: '_panel', tipo: r.alerta.tipo || 'uso', titulo: r.alerta.titulo, cuerpo: r.alerta.cuerpo, url: 'panel', vista: 'panel', tag: r.alerta.tag || 'uso' }, r.vapid);
}
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };
const json = (o: unknown, body?: any) => {
  const txt = JSON.stringify(o);
  contarDatos('resp', txt);
  contarUso(body === undefined ? { action: 'GET' } : body, Buffer.byteLength(txt) + 350); // + encabezados de la respuesta
  return new Response(txt, { headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  let accion = ''; // si algo falla, el error se cuenta con el nombre de la acción (error:registrar avisa a Vic al teléfono)
  try {
    const s = await obtenerServidor();
    if (req.method === 'GET') return json({ ok: true, app: 'Gestión de Negocio VM', version: s.version, multi: true, servidor: 'supabase', copia: usandoCopia });
    let body: any;
    try { body = JSON.parse(await req.text() || '{}'); } catch (_e) { return json({ ok: false, error: 'Solicitud inválida' }, { action: 'invalida' }); }
    if (body && typeof body === 'object') { body.ip = huellaIp(req); accion = String(body.action || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40); } // huella de la conexión (para frenar intentos de PIN); nunca se guarda la dirección
    const llamada = body && typeof body === 'object' ? { action: body.action, tarea: body.tarea, token: body.token, panel: body.panel, data: { tienda: body.data && (body.data.negocio || body.data.tienda) } } : {}; // en la tienda pública el negocio viene en data.negocio
    return json(await s.atender(body), llamada);
  } catch (e) {
    console.log('Error del servidor:', String(e && (e as Error).stack || e));
    return json({ ok: false, error: 'El servidor tuvo un problema. Intenta de nuevo.' }, { action: accion ? 'error:' + accion : 'error' });
  }
});
