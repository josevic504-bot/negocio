/*****************************************************************
 * GESTIÓN DE NEGOCIO VM · Servidor sobre Supabase
 * Ejecuta el mismo Codigo.gs de siempre. Los servicios de Google se simulan:
 *  - SpreadsheetApp: cada hoja es una tabla de Supabase. Al empezar se cargan las tablas que pide
 *    la acción; si el código pide otra que no está, se carga y la acción se repite desde cero (nada se guardó aún).
 *  - Al terminar se comparan las tablas con lo que se cargó y se guarda solo lo que cambió, todo junto
 *    en una transacción. Si otro equipo del mismo negocio guardó mientras tanto, se repite la acción.
 *  - CacheService → tabla Cache · PropertiesService → tabla Propiedades · DriveApp → Storage (fotos)
 *****************************************************************/

export function crearServidor(SRC, db, opciones = {}) {
  const log = opciones.log || (() => {});
  const Q = v => typeof v === 'string' && v[0] === "'" ? v.slice(1) : v; // como Sheets: el apóstrofo inicial solo marca texto
  const TZ = 'America/Tegucigalpa';

  /* ---------- Fechas y utilidades (Utilities) ---------- */
  const partes = (d, tz) => {
    const p = {};
    new Intl.DateTimeFormat('en-CA', { timeZone: tz || TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).forEach(x => { p[x.type] = x.value; });
    return p;
  };
  function formatDate(d, tz, fmt) {
    const p = partes(d instanceof Date ? d : new Date(d), tz);
    const T = { yyyy: p.year, yy: p.year.slice(2), MM: p.month, dd: p.day, HH: p.hour, mm: p.minute, ss: p.second };
    let out = '', i = 0;
    while (i < fmt.length) {
      if (fmt[i] === "'") { const j = fmt.indexOf("'", i + 1); out += fmt.slice(i + 1, j < 0 ? fmt.length : j); i = j < 0 ? fmt.length : j + 1; continue; }
      const tok = ['yyyy', 'yy', 'MM', 'dd', 'HH', 'mm', 'ss'].find(t => fmt.startsWith(t, i));
      if (tok) { out += T[tok]; i += tok.length; } else { out += fmt[i]; i++; }
    }
    return out;
  }
  const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b & 255); return btoa(s); };
  const Utilities = {
    DigestAlgorithm: { SHA_256: 'SHA-256' }, Charset: { UTF_8: 'UTF-8' },
    computeDigest: (alg, txt) => Array.from(opciones.sha256(new TextEncoder().encode(String(txt)))).map(b => b > 127 ? b - 256 : b),
    base64Encode: x => (x && x.__b64 !== undefined) ? x.__b64 : typeof x === 'string' ? b64(new TextEncoder().encode(x)) : b64(x),
    base64Decode: s => ({ __b64: String(s) }),
    newBlob: (data, mime, name) => {
      const blob = { data: data && data.__b64 !== undefined ? data.__b64 : b64(new TextEncoder().encode(String(data))), mime, name,
        getContentType: () => blob.mime, getName: () => blob.name, setName: n => { blob.name = n; return blob; },
        // HTML → PDF (contratos): el PDF se arma después, al subir el archivo
        getAs: m => { if (m === 'application/pdf' && /html/.test(mime) && typeof data === 'string') return Object.assign({}, blob, { mime: m, html: data, setName: n => { blob.name = n; return Object.assign({}, blob, { mime: m, html: data }); } }); return blob; } };
      return blob;
    },
    getUuid: () => crypto.randomUUID(),
    formatDate,
    sleep: () => {}
  };

  /* ---------- Estado de una petición ---------- */
  // R: lo que se cargó de Supabase (no se toca); C: la corrida actual (copias que el código modifica)
  let R = null, C = null;
  class Falta extends Error { constructor(q) { super('__FALTA__'); this.q = q; } }
  const falta = q => { C.faltan.push(q); throw new Falta(q); };

  let SCHEMA = null, SCHEMA_M = null, NUMS = null, BOOLS = null, SOLO_FECHA = null;
  const claves = (t, maestra) => t === 'Accesos' ? ['negocioId', 'usuarioId'] : t === 'Config' && !maestra ? ['clave'] : ['id'];

  // Tabla → cuadrícula como la de Sheets (fila 1 = encabezados)
  function aCuadricula(t, filas, maestra) {
    const h = (maestra ? SCHEMA_M : SCHEMA)[t];
    return [h.slice()].concat(filas.map(o => h.map(k => o[k] === undefined || o[k] === null ? '' : o[k])));
  }
  const copia = g => g.map(r => r.slice());

  function negDeHoja(hojaId) {
    if (C.libros[hojaId]) return C.libros[hojaId].neg;
    const lic = (R.mFilas.Licencias || []).find(l => l.hojaId === hojaId) ||
      (C.m.Licencias ? C.m.Licencias.slice(1).map(r => ({ id: r[0], hojaId: r[SCHEMA_M.Licencias.indexOf('hojaId')] })).find(l => l.hojaId === hojaId) : null);
    return lic ? lic.id : null;
  }
  function cuadricula(libro, t) {
    if (libro.maestra) {
      if (!C.m[t]) { if (!R.m[t]) falta({ m: t }); C.m[t] = copia(R.m[t]); C.tocadas.m.add(t); }
      return C.m[t];
    }
    const neg = libro.neg, k = neg + '|' + t;
    if (!C.n[k]) {
      if (libro.nuevo) C.n[k] = aCuadricula(t, [], false);
      else { const N = R.n[neg]; if (!N || !N.t[t]) falta({ n: neg, t }); C.n[k] = copia(N.t[t]); }
      C.tocadas.n.add(k);
    }
    return C.n[k];
  }

  function Rango(libro, nombre, r, c, nr, nc) {
    const g = () => cuadricula(libro, nombre);
    const enc = () => ((libro.maestra ? SCHEMA_M : SCHEMA)[nombre] || []).slice();
    // La fila 1 son los encabezados: se responden sin cargar la tabla
    const soloEnc = r === 1 && nr === 1;
    this.getValue = () => { if (soloEnc) return enc()[c - 1] === undefined ? '' : enc()[c - 1]; const row = g()[r - 1] || []; const v = row[c - 1]; return v === undefined || v === null ? '' : v; };
    this.setValue = v => { const rs = g(); while (rs.length < r) rs.push([]); (rs[r - 1] = rs[r - 1] || [])[c - 1] = Q(v); return this; };
    this.getValues = () => { if (soloEnc) { const h = enc(), o = []; for (let j = 0; j < nc; j++) o.push(h[c - 1 + j] === undefined ? '' : h[c - 1 + j]); return [o]; } const rs = g(), out = []; for (let i = 0; i < nr; i++) { const row = rs[r - 1 + i] || [], o = []; for (let j = 0; j < nc; j++) { const v = row[c - 1 + j]; o.push(v === undefined || v === null ? '' : v); } out.push(o); } return out; };
    this.setValues = v => { if (soloEnc) return this; const rs = g(); while (rs.length < r - 1 + v.length) rs.push([]); v.forEach((row, i) => { const t = rs[r - 1 + i] || (rs[r - 1 + i] = []); row.forEach((x, j) => { t[c - 1 + j] = Q(x); }); }); return this; };
    this.clearContent = () => { const rs = g(); for (let i = 0; i < nr; i++) { const t = rs[r - 1 + i]; if (t) for (let j = 0; j < nc; j++) t[c - 1 + j] = ''; } return this; };
    this.createTextFinder = txt => { const tf = { matchEntireCell: () => tf, matchCase: () => tf, findNext: () => { const rs = g(); for (let i = 0; i < nr; i++) { const row = rs[r - 1 + i]; if (row && String(row[c - 1] === undefined || row[c - 1] === null ? '' : row[c - 1]) === txt) return { getRow: () => r + i }; } return null; } }; return tf; };
    this.getRow = () => r; this.getNumRows = () => nr;
    ['setFontWeight', 'setBackground', 'setFontColor', 'setNumberFormat', 'setDataValidation', 'setFontSize', 'setHorizontalAlignment'].forEach(m => { this[m] = () => this; });
  }
  function Hoja(libro, nombre) {
    const g = () => cuadricula(libro, nombre);
    const ultima = () => { const r = g(); let k = r.length; while (k > 0 && (r[k - 1] || []).every(v => v === '' || v === null || v === undefined)) k--; return k; };
    const ancho = () => ((libro.maestra ? SCHEMA_M : SCHEMA)[nombre] || []).length;
    this.getName = () => nombre;
    this.hideSheet = () => this;
    this.getLastRow = () => ultima();
    this.getMaxRows = () => Math.max(1000, g().length);
    this.getLastColumn = () => ancho();
    this.getMaxColumns = () => Math.max(26, ancho());
    this.insertColumnsAfter = () => this;
    this.getRange = (r, c, nr, nc) => new Rango(libro, nombre, r, c, nr || 1, nc || 1);
    this.setFrozenRows = () => {};
    this.appendRow = row => {
      // Agregar al final de una hoja maestra grande (visitas, mensajes) no necesita leerla
      if (libro.maestra && !C.m[nombre] && !R.m[nombre]) { (C.mApp[nombre] = C.mApp[nombre] || []).push(row.map(Q)); return this; }
      const rs = g(); rs.length = ultima(); rs.push(row.map(Q)); return this; };
    this.insertRowsAfter = () => this;
    this.deleteRow = r => { g().splice(r - 1, 1); };
    this.deleteRows = (r, n) => { g().splice(r - 1, n); };
    this.getSheetId = () => nombre;
  }
  function Libro(libro) {
    const lista = () => Object.keys(libro.maestra ? SCHEMA_M : SCHEMA);
    return {
      getId: () => libro.id,
      getName: () => libro.nombre || libro.id,
      getSheetByName: n => lista().indexOf(n) >= 0 ? new Hoja(libro, n) : null,
      insertSheet: n => { if (lista().indexOf(n) < 0) log('Hoja desconocida (no se guarda): ' + n); return new Hoja(libro, n); },
      getSheets: () => lista().map(n => new Hoja(libro, n)),
      deleteSheet: () => {},
      setSpreadsheetTimeZone: () => {},
      getUrl: () => ''
    };
  }
  const validacion = { requireValueInList: () => validacion, build: () => ({}) };
  const SpreadsheetApp = {
    getActiveSpreadsheet: () => Libro({ maestra: true, id: 'principal' }),
    openById: id => {
      const neg = negDeHoja(String(id));
      if (!neg) throw new Error('No se encontró la hoja del negocio');
      const nuevo = C.libros[id] && C.libros[id].nuevo;
      return Libro({ id: String(id), neg, nuevo });
    },
    create: nombre => {
      const id = 'S' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();
      // El negocio queda ligado a esta «hoja» cuando su ficha aparece en Licencias (se resuelve al guardar)
      const libro = { id, neg: '@' + id, nuevo: true, nombre };
      C.libros[id] = libro;
      return Libro(libro);
    },
    newDataValidation: () => validacion,
    flush: () => {}
  };

  /* ---------- Caché (CacheService) ---------- */
  // Estas claves solo aceleraban la lectura de hojas en Apps Script: aquí no hacen falta
  const SIN_CACHE = ['H_', 'VH_', 'W_', 'L_', 'RM_'];
  const sinCache = k => SIN_CACHE.some(p => String(k).indexOf(p) === 0);
  const cache = {
    get: k => {
      k = String(k); if (sinCache(k)) return null;
      if (k in C.cache) { const x = C.cache[k]; return x && x.e > Date.now() ? x.v : null; }
      // Clave no cargada: casi siempre está vacía (contadores de intentos, límites, visitas). Se supone vacía y
      // se comprueba al guardar, en la misma consulta; si resultó tener valor, la acción se repite con el valor real.
      if (!(k in R.c)) { C.supuestos[k] = 1; return null; }
      const x = R.c[k]; return x && x.e > Date.now() ? x.v : null;
    },
    getAll: ks => { const o = {}; (ks || []).forEach(k => { const v = cache.get(k); if (v !== null) o[k] = v; }); return o; },
    put: (k, v, s) => {
      k = String(k); if (sinCache(k)) return; s = Math.min(Number(s) || 600, String(k).indexOf('P_') === 0 ? 7776000 : 21600); // la sesión del Panel dura hasta 90 días; lo demás, hasta 6 horas
      // La sesión se renueva en cada acción: si el valor es el mismo y le queda casi todo el tiempo, no se vuelve a guardar (ahorra una escritura por clic)
      const prev = (k in C.cache) ? C.cache[k] : R.c[k];
      if (prev && prev.v === String(v) && s >= 3600 && prev.e - Date.now() > (s - 3600) * 1000) return;
      C.cache[k] = { v: String(v), e: Date.now() + s * 1000 }; C.cacheOps.push({ op: 'put', k, v: String(v), s }); },
    putAll: (o, s) => Object.keys(o || {}).forEach(k => cache.put(k, o[k], s)),
    remove: k => { k = String(k); if (sinCache(k)) return; C.cache[k] = null; C.cacheOps.push({ op: 'del', k }); },
    removeAll: ks => (ks || []).forEach(k => cache.remove(k))
  };
  const CacheService = { getScriptCache: () => cache };

  /* ---------- Propiedades, candado, correo, Drive, internet ---------- */
  const props = {
    getProperty: k => { k = String(k); if (k in C.props) return C.props[k]; const v = R.props[k]; return v === undefined ? null : v; },
    setProperty: (k, v) => { C.props[String(k)] = String(v); return props; },
    deleteProperty: k => { C.props[String(k)] = null; return props; },
    getProperties: () => Object.assign({}, R.props, C.props)
  };
  const PropertiesService = { getScriptProperties: () => props };
  const candado = { waitLock: () => {}, tryLock: () => true, releaseLock: () => {}, hasLock: () => true };
  const LockService = { getScriptLock: () => candado };
  const Logger = { log: m => log(String(m)) };
  const ContentService = { createTextOutput: t => ({ setMimeType: () => t, getContent: () => t }), MimeType: { JSON: 'json', TEXT: 'text' } };
  const MailApp = { sendEmail: o => { C.efectos.push({ correo: o }); }, getRemainingDailyQuota: () => 100 };
  const Session = { getEffectiveUser: () => ({ getEmail: () => opciones.correo || '' }), getScriptTimeZone: () => TZ };
  const disparador = { timeBased: () => disparador, everyDays: () => disparador, everyHours: () => disparador, atHour: () => disparador, nearMinute: () => disparador, everyMinutes: () => disparador, create: () => ({}) };
  const ScriptApp = { getProjectTriggers: () => [], deleteTrigger: () => {}, newTrigger: () => disparador };
  const UrlFetchApp = {
    fetch: (url) => {
      url = String(url);
      if (!(url in R.web)) falta({ u: url });
      const w = R.web[url];
      return { getContentText: () => w.texto, getResponseCode: () => w.codigo };
    }
  };
  // Fotos y archivos: se suben a Supabase Storage después de guardar; el «id» del archivo es su dirección pública
  const rutaMini = r => r.replace(/\.(jpe?g|png|webp)$/i, '') + '_m.jpg';
  const carpeta = nombre => ({
    getName: () => nombre,
    createFile: blob => {
      const ruta = (C.negActual() || 'general') + '/' + crypto.randomUUID() + (/png/.test(blob.mime) ? '.png' : /webp/.test(blob.mime) ? '.webp' : /pdf/.test(blob.mime) ? '.pdf' : '.jpg');
      C.efectos.push({ subir: { ruta, mime: blob.mime, b64: blob.html ? '' : blob.data, html: blob.html || '' } });
      // Miniatura de la foto (dic-2026): se guarda al lado como «…_m.jpg» para que las listas y el catálogo bajen menos datos
      if (typeof blob.mini === 'string' && blob.mini.length < 120000 && /^[A-Za-z0-9+/]+=*$/.test(blob.mini) && /^image\//.test(blob.mime || ''))
        C.efectos.push({ subir: { ruta: rutaMini(ruta), mime: 'image/jpeg', b64: blob.mini, html: '' } });
      const url = opciones.urlArchivo(ruta);
      return { getId: () => url, getUrl: () => url, setSharing: () => {}, setName: () => {}, moveTo: () => {} };
    },
    getFoldersByName: n => ({ hasNext: () => true, next: () => carpeta(n) }),
    createFolder: n => carpeta(n)
  });
  const DriveApp = {
    Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 },
    getFoldersByName: n => ({ hasNext: () => true, next: () => carpeta(n) }),
    createFolder: n => carpeta(n),
    getRootFolder: () => carpeta('raiz'),
    getFileById: id => {
      const ruta = opciones.rutaDeUrl ? opciones.rutaDeUrl(String(id)) : null;
      const neg = ruta ? ruta.split('/')[0] : '';
      return {
        getId: () => id, moveTo: () => {}, setSharing: () => {},
        setTrashed: v => { if (v && ruta) { C.efectos.push({ borrar: ruta }); if (/\.(jpe?g|png|webp)$/i.test(ruta) && !/_m\.jpg$/i.test(ruta)) C.efectos.push({ borrar: rutaMini(ruta) }); } },
        // La carpeta de fotos de un negocio termina en «(ID)»: así fotoPropia_ reconoce las fotos de cada negocio
        getParents: () => { let x = !!ruta; return { hasNext: () => x, next: () => { x = false; return carpeta('Fotos (' + neg + ')'); } }; }
      };
    }
  };

  /* ---------- Compilar Codigo.gs una sola vez ---------- */
  const TAREAS = ['resumenPanelDiario', 'limpiarFotosTodos'];
  // Funciones del respaldo por correo: si el Codigo.gs publicado todavía no las trae, quedan en null y la tarea no hace nada
  const OPC = ['RESPALDO_CORREO_', 'respCorreoPendientes_'];
  const EXP = ['route_', 'SCHEMA', 'SCHEMA_M', 'NUMS', 'BOOLS', 'SOLO_FECHA', 'NEG_', 'LIMPIAR_', 'VERSION', 'ESQUEMA', 'RECORDATORIOS_'].concat(TAREAS);
  // Resumen de las 7 a. m. de cada negocio: usa las mismas funciones de la app (avisos del día, saldos y existencias)
  const RECORD_SRC = `
function RECORDATORIOS_(ids) {
  var out = [];
  ids.forEach(function (id) {
    try {
      Object.keys(MEMO).forEach(function (k) { if (k.indexOf('_m_') !== 0) delete MEMO[k]; });
      var l = negocioPorId_(id); if (!l) return;
      setNegocio_(l);
      // Recordatorio del pago de la licencia (unos días antes y mientras esté pendiente)
      try { var cb = cobroDe_(l); if (cb && (cb.vencidas.length || (cb.proxima && cb.proxima.f <= addDiasIso_(hoy_(), 3)))) {
        var ml = function (n) { return money_(n, { moneda: 'L' }); };
        out.push({ neg: id, tipo: 'licencia', titulo: '💳 Pago de tu licencia', cuerpo: (cb.vencidas.length ? 'Tienes un pago pendiente de ' + ml(cb.total) : 'Tu pago de ' + ml(cb.proxima.m) + ' vence el ' + cb.proxima.f.slice(8, 10) + '/' + cb.proxima.f.slice(5, 7)) + ' · Toca para enviar tu comprobante' }); } } catch (e) { if (e && e.message === '__FALTA__') throw e; }
      // Aviso de fin de prueba: 2 días y 1 día antes (1.9.83)
      try { if (typeof recordatorioPrueba_ === 'function') { var rp = recordatorioPrueba_(l); if (rp) out.push({ neg: id, tipo: 'licencia', titulo: rp.titulo, cuerpo: rp.cuerpo }); } } catch (e) { if (e && e.message === '__FALTA__') throw e; }
      try { bloquearSiVence_(); } catch (e) { if (e && e.message === '__FALTA__') throw e; return; }
      var cfg = config_(), a = avisosDia_(), p = [];
      var pl = function (n, uno, varios) { return n === 1 ? uno : n + ' ' + varios; };
      if (a.susHoy) p.push(pl(a.susHoy, '1 suscripción vence hoy', 'suscripciones vencen hoy'));
      if (a.susVenc) p.push(pl(a.susVenc, '1 suscripción ya venció', 'suscripciones ya vencieron'));
      if (a.citasHoy) p.push(pl(a.citasHoy, '1 cita hoy', 'citas hoy'));
      if (a.encHoy) p.push(pl(a.encHoy, '1 entrega hoy', 'entregas hoy'));
      if (a.ordAtras) p.push(pl(a.ordAtras, '1 orden atrasada', 'órdenes atrasadas'));
      if (a.vacHoy) p.push(pl(a.vacHoy, '1 vacuna toca hoy', 'vacunas tocan hoy'));
      if (a.cotHoy) p.push(pl(a.cotHoy, '1 pago de proyecto hoy', 'pagos de proyectos hoy'));
      if (a.cotAtras) p.push(pl(a.cotAtras, '1 pago de proyecto atrasado', 'pagos de proyectos atrasados'));
      if (a.cadVenc) p.push(pl(a.cadVenc, '1 producto vencido', 'productos vencidos'));
      var sal = saldosClientes_(), ks = Object.keys(sal), tot = 0;
      ks.forEach(function (k) { tot += sal[k]; });
      if (ks.length) p.push('te deben ' + money_(tot, cfg) + ' (' + pl(ks.length, '1 cliente', 'clientes') + ')');
      var ago = rows_('Productos').filter(function (x) { return x.activo && x.tipo === 'producto' && x.stock <= 0; }).length;
      if (ago) p.push(pl(ago, '1 producto agotado', 'productos agotados'));
      var ped = rows_('Pedidos').filter(function (x) { return x.estado === 'nuevo'; }).length;
      if (ped) p.push(pl(ped, '1 pedido sin confirmar', 'pedidos sin confirmar'));
      if (!p.length) return;
      var t = p.join(' · ');
      out.push({ neg: id, titulo: '☀️ Tu día en ' + (cfg.nombre || l.negocio || 'tu negocio'), cuerpo: t.charAt(0).toUpperCase() + t.slice(1) });
    } catch (e) { if (e && e.message === '__FALTA__') throw e; Logger.log('recordatorio ' + id + ': ' + e); }
  });
  return out;
}`;
  /* Ficha del negocio sola (dic-2026): en las acciones de un negocio, Licencias y Accesos llegan solo con sus filas.
     Buscar una fila (find/some) funciona igual; cualquier otro uso de la tabla (recorrerla, contarla, filtrarla) la pide completa (Falta). */
  const esParcial = t => !!(R && R.parcial && R.parcial[t]);
  const completa = t => falta({ m: t, completa: 1 });
  const envolver = (t, filas) => new Proxy(filas, { get(o, k) {
    if (k === 'find') return f => { const x = o.find(f); return x !== undefined ? x : completa(t); };
    if (k === 'some') return f => o.some(f) || completa(t);
    return completa(t);
  } });
  // Filas de un negocio (mDeNeg_ de Codigo.gs, p. ej. sus contratos): si la tabla llegó con las filas de ese mismo negocio, se usan tal cual
  const deNegOk = (t, id) => esParcial(t) && R.negIds.indexOf(String(id)) >= 0;
  const ENVOLVER_SRC = '\nvar __mRows_ = mRows_; mRows_ = function (name) { var r = __mRows_(name); return __PARCIAL(name) ? __ENVOLVER(name, r) : r; };' +
    '\nif (typeof mDeNeg_ === "function") { var __mDeNeg_ = mDeNeg_; mDeNeg_ = function (name, id) { return __DENEG(name, id) ? __mRows_(name).filter(function (x) { return x.negocioId === id; }) : __mDeNeg_(name, id); }; }';
  const B = new Function('SpreadsheetApp', 'Utilities', 'CacheService', 'LockService', 'Logger', 'ContentService', 'PropertiesService', 'DriveApp', 'MailApp', 'Session', 'ScriptApp', 'UrlFetchApp', '__PARCIAL', '__ENVOLVER', '__DENEG',
    SRC + RECORD_SRC + ENVOLVER_SRC + '\nfunction NEG_(){return NEG;}\nfunction LIMPIAR_(){Object.keys(MEMO).forEach(function(k){delete MEMO[k];});NEG=null;if(typeof LOC!=="undefined"){LOC="";LOC_STOCK="";LOC_CLI="";SUC_REQ=false;}if(typeof LOC_VER!=="undefined")LOC_VER="";}\nreturn {' + EXP.map(n => n + ':' + n).concat(OPC.map(n => n + ':(typeof ' + n + "==='function'?" + n + ':null)')).join(',') + '};')(
    SpreadsheetApp, Utilities, CacheService, LockService, Logger, ContentService, PropertiesService, DriveApp, MailApp, Session, ScriptApp, UrlFetchApp, esParcial, envolver, deNegOk);
  SCHEMA = B.SCHEMA; SCHEMA_M = B.SCHEMA_M; NUMS = B.NUMS; BOOLS = B.BOOLS; SOLO_FECHA = B.SOLO_FECHA;

  /* ---------- Normalizar valores para guardar (igual que obj_ y mRows_ al leer) ---------- */
  function fechaTxt(v, k) { return formatDate(v, TZ, k === 'mes' ? 'yyyy-MM' : SOLO_FECHA.has(k) ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm"); }
  function valor(v, k, maestra) {
    if (maestra) {
      if (k === 'activo') return !(v === false || v === 'false' || v === 'FALSE');
      if (v instanceof Date) return k === 'version' ? '' : formatDate(v, TZ, k === 'vencePrueba' || k === 'desde' || k === 'hasta' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm');
      return v === null || v === undefined ? '' : String(Q(v));
    }
    if (v instanceof Date) v = fechaTxt(v, k);
    if (NUMS.has(k)) { const n = Number(v); return isFinite(n) ? n : 0; }
    if (BOOLS.has(k)) return v === true || v === 'true' || v === 'TRUE' || v === 1 || v === 'SI';
    return v === null || v === undefined ? '' : String(Q(v));
  }
  function filaObj(h, r, maestra) { const o = {}; h.forEach((k, i) => { o[k] = valor(r[i], k, maestra); }); return o; }

  // Diferencias entre lo cargado y lo que quedó: insertar, actualizar (solo columnas cambiadas) y borrar
  function diferencias(t, antes, despues, maestra, neg) {
    const h = (maestra ? SCHEMA_M : SCHEMA)[t], ks = claves(t, maestra), ki = ks.map(k => h.indexOf(k));
    const llave = r => ki.map(i => String(r[i] === undefined || r[i] === null ? '' : Q(r[i]))).join('\u0001');
    const mapa = g => { const m = new Map(); g.slice(1).forEach(r => { if (!r) return; const kk = llave(r); if (ki.every(i => r[i] !== '' && r[i] !== undefined && r[i] !== null) && !m.has(kk)) m.set(kk, r); }); return m; };
    const A = mapa(antes), D = mapa(despues), ops = [], base = maestra ? {} : { n: neg };
    const kObj = r => { const o = {}; ks.forEach((k, j) => { o[k] = String(Q(r[ki[j]])); }); return o; };
    A.forEach((r, kk) => { if (!D.has(kk)) ops.push(Object.assign({ t, op: 'del', k: kObj(r) }, base)); });
    D.forEach((r, kk) => {
      const nuevo = filaObj(h, r, maestra);
      if (!A.has(kk)) { ops.push(Object.assign({ t, op: 'ins', k: kObj(r), row: nuevo }, base)); return; }
      const viejo = filaObj(h, A.get(kk), maestra), cambio = {};
      h.forEach(k => { if (viejo[k] !== nuevo[k]) cambio[k] = nuevo[k]; });
      if (Object.keys(cambio).length) ops.push(Object.assign({ t, op: 'upd', k: kObj(r), row: cambio }, base));
    });
    // Orden: borrar, actualizar y luego insertar (las nuevas quedan al final, como en la hoja)
    const ord = { del: 0, upd: 1, ins: 2 };
    return ops.sort((a, b) => ord[a.op] - ord[b.op]);
  }

  /* ---------- Qué tablas suele pedir cada acción (se aprende solo) ---------- */
  const APRENDIDO = {};
  const MAPA = opciones.mapa || crearMapa(SRC);
  const BASE_M = ['Licencias', 'Accesos'];
  const BASE_N = ['Usuarios', 'Config'];

  /* ---------- Primera lectura más liviana (medida con las baterías, dic-2026) ----------
     El mapa de arriba sale de leer el código: incluye tablas que la acción casi nunca usa, y con un negocio grande pesan mucho.
     Aquí se quitan de la primera lectura. Si a un negocio sí le hace falta una, se pide sola (Falta) y la acción se repite:
     el resultado es el mismo, con una lectura más; ese equipo ya la trae en la siguiente. */
  const SIN_NEG = ['Productos', 'Clientes', 'Proveedores'];
  const SIN_INICIO = ['Inventario', 'ProyectoProductos', 'Mascotas', 'Vacunas', 'Agenda', 'PlanCuentas', 'Asientos', 'Consultas'];
  const QUITAR = {
    bootstrap: d => ({ m: ['Visitas'], n: d.inicio ? SIN_INICIO : SIN_INICIO.concat(['VentaDetalle', 'Traslados', 'AbonosSuc', 'MesaCuentas', 'Cotizaciones', 'Ordenes', 'Cuentas', 'Suscripciones', 'Cierres', 'Abonos', 'Pagos', 'ProyectoGastos', 'Distribuciones', 'Proyectos']) }),
    inicio: () => ({ n: SIN_INICIO.concat(['Proveedores']) }),
    visita: () => ({ m: ['Visitas'] }), // solo agrega una fila al final: no necesita leer las 7,000 visitas
    pendientes: () => ({ n: SIN_NEG.concat(['Ventas', 'Gastos', 'Distribuciones', 'Abonos', 'Mensajes']) }),
    login: () => ({ n: SIN_NEG }), subirFoto: () => ({ n: SIN_NEG }), ventas: () => ({ n: SIN_NEG }), traslados: () => ({ n: SIN_NEG }), cuentasSuc: () => ({ n: SIN_NEG }),
    cuentaCliente: () => ({ n: ['Productos', 'Proveedores'] }),
    pedidos: () => ({ n: ['Clientes', 'Proveedores'] }),
    tiendaInfo: d => ({ n: d.res ? ['Proveedores'] : ['Proveedores', 'Resenas'] }), // las reseñas solo las pide el generador de Tiendas Catrachas
    ajusteStock: () => ({ n: ['Ventas', 'Gastos', 'Distribuciones', 'Clientes', 'Proveedores'] }),
    panelResumen: () => ({ m: ['Contratos', 'Solicitudes', 'Buscadores', 'SoporteMsg', 'Anuncios'] }),
    panelVisitas: () => ({ soloM: ['Visitas'] }), panelGastos: () => ({ soloM: ['GastosPanel', 'PagosLic'] }), panelSolicitudes: () => ({ soloM: ['Solicitudes'] }),
    panelErrores: () => ({ soloM: ['ErroresApp'] }), panelEspacio: () => ({ soloM: [] }), panelUso: () => ({ soloM: [] })
  };
  // Tablas maestras que pueden llegar solo con las filas del negocio. El Panel, el vendedor, las tareas y la importación siempre las leen completas.
  // Licencias y Accesos también completas al entrar, registrarse y al abrir la app («Cambiar de negocio» usa los accesos por WhatsApp).
  const PARCIAL_M = ['Licencias', 'Accesos', 'Contratos'];
  const parcialesDe = (a, body) => /^(panel|vend)/.test(a) || !!(body && (body.tarea || body.importar)) ? [] :
    ['login', 'registrar', 'muestraEntrar', 'solicitudDir', 'bootstrap'].indexOf(a) >= 0 ? ['Contratos'] : PARCIAL_M;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const HIZO_FALTA = new Map(); // acción|equipo → tablas quitadas que sí le hicieron falta

  // Cada petición lleva sus propios datos (Rq): varias peticiones pueden estar esperando a la base de datos a la vez
  async function cargar(R, p) {
    const t = Date.now();
    const r = await db.cargar(p);
    R.tLeer = (R.tLeer || 0) + (Date.now() - t);
    Object.keys(r.m || {}).forEach(t => { R.m[t] = aCuadricula(t, r.m[t], true); R.mFilas[t] = r.m[t]; if ((r.mParcial || []).indexOf(t) >= 0) R.parcial[t] = 1; else delete R.parcial[t]; });
    if (r.mNegIds) R.negIds = r.mNegIds.map(String);
    Object.keys(r.n || {}).forEach(neg => {
      const N = R.n[neg] || (R.n[neg] = { v: r.n[neg]._v, t: {} });
      Object.keys(r.n[neg]).forEach(t => { if (t !== '_v') N.t[t] = aCuadricula(t, r.n[neg][t], false); });
    });
    Object.assign(R.c, r.c || {});
    if (r.props) R.props = r.props;
    if (r.sesionNeg) R.sesionNeg = r.sesionNeg;
    R.viajes++;
  }

  /* Importación desde Google (fase 5): el script Exportar.gs del Apps Script manda cada hoja; la tabla del negocio se reemplaza completa */
  const PROPS_INTERNAS = ['IMPORTAR_CLAVE', 'TAREAS_CLAVE', 'EXP_HECHOS', 'EXP_INICIO', 'MIGRADO', 'VAPID_PUBLICA', 'VAPID_PRIVADA', 'RT_SECRETO'];
  async function importar(im, Rq) {
    if (!Rq.props.IMPORTAR_CLAVE || im.clave !== Rq.props.IMPORTAR_CLAVE) return { ok: false, error: 'Clave de importación no válida' };
    const ops = [], props = {};
    Object.keys(im.props || {}).forEach(k => { if (PROPS_INTERNAS.indexOf(k) < 0) props[k] = String(im.props[k]); });
    const t = String(im.tabla || ''), maestra = !!(t && SCHEMA_M[t]);
    if (t) {
      if (!maestra && !SCHEMA[t]) return { ok: false, error: 'Tabla desconocida: ' + t };
      if (!maestra && !/^N[0-9A-Z]{4,20}$/.test(String(im.negocio || ''))) return { ok: false, error: 'Falta el negocio' };
      const h = maestra ? SCHEMA_M[t] : SCHEMA[t], ks = claves(t, maestra), base = maestra ? {} : { n: String(im.negocio) };
      if (im.limpiar) ops.push(Object.assign({ t, op: 'del', k: {} }, base));
      (im.filas || []).forEach(o => {
        const fila = filaObj(h, h.map(k => o[k]), maestra);
        if (ks.some(k => fila[k] === '')) return;
        const k = {}; ks.forEach(x => { k[x] = String(fila[x]); });
        ops.push(Object.assign({ t, op: 'ins', k, row: fila }, base));
      });
    }
    await db.aplicar({ ops, props });
    const n = ops.filter(o => o.op === 'ins').length;
    log('importar ' + (t || 'propiedades') + (im.negocio ? ' ' + im.negocio : '') + ' · ' + n + ' filas');
    return { ok: true, data: { tabla: t, filas: n, propiedades: Object.keys(props).length } };
  }

  /* ---------- Avisos con la app cerrada (Web Push) y cambios al instante (Realtime) ---------- */
  const hex = b => Array.from(b).map(x => (x & 255).toString(16).padStart(2, '0')).join('');
  // Canal del negocio: nombre secreto (no se adivina), solo avisa QUÉ tablas cambiaron, nunca los datos
  const canal = (Rq, neg) => Rq.props.RT_SECRETO && neg ? 'n' + hex(opciones.sha256(new TextEncoder().encode(Rq.props.RT_SECRETO + '|' + neg))).slice(0, 32) : '';
  const vigente = (Rq, k) => { const x = Rq.c[k]; return x && x.e > Date.now() ? x.v : null; };
  const objFila = (g, id, col) => {
    if (!g) return null; const h = g[0], i = h.indexOf(col || 'id'); if (i < 0) return null;
    const r = g.slice(1).find(r => r && String(Q(r[i])) === String(id)); if (!r) return null;
    const o = {}; h.forEach((k, j) => { o[k] = r[j] === undefined || r[j] === null ? '' : Q(r[j]); }); return o;
  };
  const corto = (t, n) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  async function avisosPush(body, Rq) {
    if (!db.push) return { ok: false, error: 'Los avisos aún no están listos en el servidor' };
    const d = body.data || {}, accion = body.action;
    let neg = '', uid = '';
    if (body.panel && vigente(Rq, 'P_' + body.panel)) neg = '_panel';
    else if (body.token) { const v = vigente(Rq, 'S_' + body.token); const p = v ? v.split('|') : []; if (p[3] === 'ver') return { ok: false, error: 'Modo soporte: los avisos no se activan aquí' }; if (p.length >= 3) { neg = p[0]; uid = p[1]; } }
    if (!neg) return { ok: false, error: body.panel ? 'PANEL' : 'SESION' };
    const sub = d.sub || {}, ep = String(sub.endpoint || d.endpoint || '');
    if (!/^https:\/\/[^\s]{10,900}$/.test(ep)) return { ok: false, error: 'Este equipo no dio un permiso de avisos válido' };
    if (accion === 'pushQuitar') { await db.push({ quitar: { endpoint: ep, negocio: neg } }); return { ok: true, data: true }; }
    if (accion === 'pushProbar') {
      await db.efecto({ push: { endpoint: ep, negocio: neg, tipo: 'prueba', titulo: '¡Listo! Los avisos funcionan', cuerpo: 'Te avisaremos aquí aunque la app esté cerrada.', vista: 'inicio', url: neg === '_panel' ? 'panel' : '' }, vapid: { pub: Rq.props.VAPID_PUBLICA, priv: Rq.props.VAPID_PRIVADA } });
      return { ok: true, data: true };
    }
    const k = sub.keys || {}, ok = x => typeof x === 'string' && /^[A-Za-z0-9_=-]{8,200}$/.test(x);
    if (!ok(k.p256dh) || !ok(k.auth)) return { ok: false, error: 'Este equipo no dio un permiso de avisos válido' };
    const apag = (Array.isArray(d.apagados) ? d.apagados : []).map(x => String(x).replace(/[^a-z]/g, '').slice(0, 20)).filter(Boolean).slice(0, 20).join(',');
    await db.push({ guardar: { endpoint: ep, negocio: neg, usuario: uid, p256dh: k.p256dh, auth: k.auth, apagados: apag } });
    log('avisos guardados ' + neg);
    return { ok: true, data: { llave: Rq.props.VAPID_PUBLICA || '' } };
  }
  /* ---------- Respaldos de cada negocio y copiar productos entre negocios (Panel) ----------
   * Respaldos (lista) y RespaldoDatos (la copia completa en JSON) son tablas por negocio que el Codigo.gs no usa.
   * Copia diaria automática (tarea respaldosDia, 2 a. m.): se guardan 7 diarias, 4 semanales y 4 manuales/«antes de restaurar». */
  const HERR = ['panelRespaldos', 'panelRespaldoHacer', 'panelRespaldoRestaurar', 'panelRespaldoDatos', 'panelCopiarInfo', 'panelCopiarProductos', 'panelRespaldosResumen', 'panelRespaldarTodos', 'panelRespaldoConfig', 'panelEspacio', 'panelUso', 'panelFunciones', 'panelTC'];
  const GUARDA = { diario: 7, semanal: 4, manual: 4, antes: 4 };
  const guardaDe = Rq => { let g = {}; try { g = JSON.parse((Rq && Rq.props.RESP_GUARDA) || '{}') || {}; } catch (e) {} const o = {}; Object.keys(GUARDA).forEach(k => { const n = Number(g[k]); o[k] = n >= 1 && n <= 60 ? Math.floor(n) : GUARDA[k]; }); return o; };
  const jsonProp = (Rq, k, def) => { try { return JSON.parse(Rq.props[k] || '') || def; } catch (e) { return def; } };
  const ahoraHN = () => new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
  const rid = p => p + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 46656).toString(36).toUpperCase().padStart(3, '0');
  const sinFila = o => { const y = Object.assign({}, o); delete y._fila; return y; };
  const negValido = x => /^N[0-9A-Z]{4,20}$/.test(String(x || ''));
  const cuentaN = (l, f) => (l || []).filter(f || (() => true)).length;
  const activoP = p => !(p.activo === false || p.activo === 'false');
  const MAX_DIAS = 30; // ninguna copia se guarda más de un mes (menos la más reciente de cada negocio, que se conserva siempre)
  const fechaMenos = d => new Date(Date.now() - 6 * 3600000 - d * 86400000).toISOString().slice(0, 16).replace('T', ' ');
  // Copias que sobran: más de las que se guardan de ese tipo, o con más de 30 días
  function sobrantes(lista, tipo, Rq, guardar) {
    const ord = lista.slice().sort((a, b) => a.fecha < b.fecha ? 1 : -1), lim = fechaMenos(MAX_DIAS), fuera = new Set();
    if (tipo) ord.filter(o => o.tipo === tipo).slice(guardaDe(Rq)[tipo] - (guardar ? 1 : 0)).forEach(o => fuera.add(o.id));
    ord.forEach((o, i) => { if (o.fecha < lim && (guardar || i > 0)) fuera.add(o.id); });
    return [...fuera];
  }
  const delOps = (ids, neg) => ids.flatMap(id => [{ t: 'Respaldos', op: 'del', k: { id }, n: neg }, { t: 'RespaldoDatos', op: 'del', k: { id }, n: neg }]);
  // siCambio: si nada cambió desde la última copia (misma versión de datos), no se hace otra
  async function hacerRespaldo(neg, tipo, lic, Rq, siCambio) {
    const tabs = Object.keys(SCHEMA), fecha = ahoraHN();
    if (siCambio) {
      const q = (await db.cargar({ n: { [neg]: ['Respaldos'] } })).n[neg] || {}, l = q.Respaldos || [];
      const ult = l.slice().sort((a, b) => a.fecha < b.fecha ? 1 : -1)[0];
      if (ult && ult.v !== '' && ult.v !== undefined && String(ult.v) === String(q._v || 0)) {
        const ops = delOps(sobrantes(l, '', Rq, false), neg);
        if (lic !== false && (tipo === 'diario' || tipo === 'semanal')) ops.push({ t: 'Licencias', op: 'upd', k: { id: neg }, row: { respaldo: fecha.slice(0, 10) } });
        if (ops.length) await db.aplicar({ ops });
        return { omitido: true, ultimo: ult.fecha, borrados: ops.filter(o => o.t === 'Respaldos').length };
      }
    }
    const r = await db.cargar({ n: { [neg]: tabs.concat(['Respaldos']) } }), x = r.n[neg] || {};
    const datos = {}; let filas = 0;
    tabs.forEach(t => { const f = (x[t] || []).map(sinFila); if (f.length) { datos[t] = f; filas += f.length; } });
    const txt = JSON.stringify(datos), id = rid('R');
    const res = { productos: cuentaN(x.Productos, activoP), clientes: cuentaN(x.Clientes), ventas: cuentaN(x.Ventas, v => !v.anulada) };
    const ops = [
      { t: 'Respaldos', op: 'ins', k: { id }, n: neg, row: { id, fecha, tipo, kb: Math.round(txt.length / 102.4) / 10, filas, resumen: JSON.stringify(res), v: String(x._v || 0) } },
      { t: 'RespaldoDatos', op: 'ins', k: { id }, n: neg, row: { id, datos: txt } }].concat(delOps(sobrantes(x.Respaldos || [], tipo, Rq, true), neg));
    // Números para la salud del negocio en el Panel
    const st = { nProductos: String(res.productos), nClientes: String(res.clientes) };
    if (tipo === 'diario' || tipo === 'semanal') st.respaldo = fecha.slice(0, 10);
    if (lic !== false) ops.push({ t: 'Licencias', op: 'upd', k: { id: neg }, row: st });
    await db.aplicar({ ops });
    return { id, fecha, tipo, kb: ops[0].row.kb, filas, resumen: res };
  }
  const listaR = async neg => ((await db.cargar({ n: { [neg]: ['Respaldos'] } })).n[neg] || {}).Respaldos || [];
  const verLista = l => l.map(o => { let r = {}; try { r = JSON.parse(o.resumen || '{}'); } catch (e) {} return { id: o.id, fecha: o.fecha, tipo: o.tipo, kb: Number(o.kb) || 0, filas: Number(o.filas) || 0, resumen: r }; }).sort((a, b) => a.fecha < b.fecha ? 1 : -1);
  async function datosR(neg, id) {
    const g = ((await db.cargar({ n: { [neg]: ['RespaldoDatos'] } })).n[neg] || {}).RespaldoDatos || [];
    const o = g.find(x => x.id === id); if (!o) throw new Error('Ese respaldo ya no existe');
    return JSON.parse(o.datos || '{}');
  }
  const ALCANCE = { productos: ['Productos'], clientes: ['Clientes'] };
  async function restaurar(neg, id, alcance, Rq) {
    const datos = await datosR(neg, id);
    const antes = await hacerRespaldo(neg, 'antes', true, Rq);
    const tabs = ALCANCE[alcance] || Object.keys(SCHEMA);
    for (let i = 0; i < 4; i++) {
      const v = ((await db.cargar({ n: { [neg]: [] } })).n[neg] || {})._v || 0, ops = [];
      tabs.forEach(t => {
        ops.push({ t, op: 'del', k: {}, n: neg });
        const ks = claves(t, false);
        (datos[t] || []).forEach(row => { const k = {}; ks.forEach(c => { k[c] = String(row[c] === undefined || row[c] === null ? '' : row[c]); }); ops.push({ t, op: 'ins', k, n: neg, row }); });
      });
      const r = await db.aplicar({ ops, v: { [neg]: v } });
      if (r && r.conflicto) continue;
      const cn = canal(Rq, neg); if (cn) await db.efecto({ rt: { canal: cn, t: tabs, dev: '' } });
      log('restaurado ' + neg + ' ' + id + ' ' + (alcance || 'todo'));
      try { // se anotan las últimas restauraciones para el módulo de Respaldos
        const lr = await db.cargar({ n: { [neg]: ['Respaldos'] } }), rr = (((lr.n[neg] || {}).Respaldos) || []).find(x => x.id === id) || {};
        const l = jsonProp(Rq, 'RESP_RESTAURA', []); l.unshift({ f: ahoraHN(), neg, alc: alcance || 'todo', de: rr.fecha || '' });
        await db.aplicar({ props: { RESP_RESTAURA: JSON.stringify(l.slice(0, 10)) } });
      } catch (e) {}
      return { tablas: tabs.length, filas: ops.filter(o => o.op === 'ins').length, antes: antes.id };
    }
    throw new Error('El negocio está guardando cambios en este momento. Intenta de nuevo en un minuto.');
  }
  const b64de = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  async function copiarFoto(url, neg) {
    const ruta = opciones.rutaDeUrl ? opciones.rutaDeUrl(String(url)) : null;
    if (!ruta) return String(url).indexOf('data:') === 0 ? url : '';
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(10000) }); if (!r.ok) return '';
      const mime = r.headers.get('content-type') || 'image/jpeg', nueva = neg + '/' + crypto.randomUUID() + (/png/.test(mime) ? '.png' : /webp/.test(mime) ? '.webp' : '.jpg');
      await db.efecto({ subir: { ruta: nueva, mime, b64: b64de(await r.arrayBuffer()) } });
      return opciones.urlArchivo(nueva);
    } catch (e) { log('foto no copiada ' + e); return ''; }
  }
  async function copiarProductos(d, Rq) {
    const de = String(d.de || ''), a = String(d.a || '');
    if (!negValido(de) || !negValido(a) || de === a) throw new Error('Elige un negocio de origen y otro de destino');
    const r = await db.cargar({ n: { [de]: ['Productos'], [a]: ['Productos'] } });
    const cats = Array.isArray(d.cats) ? d.cats.map(String) : null;
    const src = ((r.n[de] || {}).Productos || []).filter(p => activoP(p) && (!cats || cats.indexOf(String(p.categoria || '')) >= 0));
    const ya = {}, cods = {}; ((r.n[a] || {}).Productos || []).forEach(p => { ya[String(p.nombre).trim().toLowerCase()] = 1; if (p.codigo) cods[String(p.codigo).toLowerCase()] = 1; });
    const nuevos = src.filter(p => !ya[String(p.nombre).trim().toLowerCase()]).slice(0, 1500), hoy = ahoraHN().replace(' ', 'T');
    const filas = [];
    for (let i = 0; i < nuevos.length; i += 6) {
      await Promise.all(nuevos.slice(i, i + 6).map(async p => {
        // El código se copia solo si el destino no lo tiene ya (así no quedan dos productos con el mismo código)
        const o = sinFila(p); o.id = rid('P'); o.creado = hoy; const cod = String(p.codigo || ''), ck = cod.toLowerCase();
        // (los de ejemplo toman el siguiente EJ libre, para que el Panel los siga contando como ejemplo)
        o.codigo = cod && !cods[ck] ? cod : '';
        if (cod && !o.codigo && /^EJ\d/i.test(cod)) { let k = 0, c; do { k++; c = 'EJ' + String(k).padStart(3, '0'); } while (cods[c.toLowerCase()]); o.codigo = c; }
        // Cualquier otro código que ya exista en el destino: conserva sus letras (FAR, CAT…; PRD si no las tiene) y toma el siguiente número libre
        if (cod && !o.codigo) { const m = /^([A-Z]{3})-\d+$/i.exec(cod), pf = m ? m[1].toUpperCase() : 'PRD', re = new RegExp('^' + pf + '-(\\d+)$', 'i'); let mx = 0, c; Object.keys(cods).forEach(k => { const x = re.exec(k); if (x) mx = Math.max(mx, Number(x[1])); }); do { mx++; c = pf + '-' + String(mx).padStart(4, '0'); } while (cods[c.toLowerCase()]); o.codigo = c; }
        if (o.codigo) cods[o.codigo.toLowerCase()] = 1;
        if (!d.costos) { o.costo = 0; o.margen = 0; }
        if (!d.existencias) {
          o.stock = 0;
          let V = p.variantes; try { if (typeof V === 'string') V = V ? JSON.parse(V) : null; } catch (e) { V = null; }
          if (V && typeof V === 'object') { Object.keys(V).forEach(k => { if (V[k] && typeof V[k] === 'object') V[k].s = 0; }); o.variantes = typeof p.variantes === 'string' ? JSON.stringify(V) : V; }
        }
        if (d.fotos && p.foto) { o.foto = await copiarFoto(p.foto, a); o.fotoFecha = o.foto ? hoy : ''; } else { o.foto = ''; o.fotoFecha = ''; }
        o.foto2 = ''; o.fotosMas = ''; // se copia solo la principal: las demás apuntarían a los archivos del negocio de origen
        filas.push(o);
      }));
    }
    for (let i = 0; i < 4; i++) {
      const v = ((await db.cargar({ n: { [a]: [] } })).n[a] || {})._v || 0;
      const res = await db.aplicar({ ops: filas.map(o => ({ t: 'Productos', op: 'ins', k: { id: o.id }, n: a, row: o })), v: { [a]: v } });
      if (res && res.conflicto) continue;
      const cn = canal(Rq, a); if (cn && filas.length) await db.efecto({ rt: { canal: cn, t: ['Productos'], dev: '' } });
      log('copiados ' + filas.length + ' productos ' + de + ' → ' + a);
      return { copiados: filas.length, omitidos: src.length - nuevos.length, fotos: filas.filter(o => o.foto).length };
    }
    throw new Error('El negocio está guardando cambios en este momento. Intenta de nuevo en un minuto.');
  }
  async function respaldosDia(Rq) {
    const hoy = ahoraHN().slice(0, 10), dom = new Date(hoy + 'T12:00:00Z').getUTCDay() === 0;
    const lics = ((await db.cargar({ m: ['Licencias'] })).m.Licencias || []).filter(l => negValido(l.id) && ['eliminada', 'duplicada'].indexOf(String(l.estado).toLowerCase()) < 0);
    const dias = f => { const t = Date.parse(String(f || '').slice(0, 10) + 'T12:00:00Z'); return isFinite(t) ? (Date.parse(hoy + 'T12:00:00Z') - t) / 86400000 : 999; };
    const pend = lics.filter(l => l.respaldo !== hoy && (!l.respaldo || dias(l.ultimaConexion) <= 10)).slice(0, Number(Rq.props.RESPALDOS_LOTE) || 12);
    let n = 0;
    const err = []; let sinC = 0;
    for (const l of pend) { try { const x = await hacerRespaldo(l.id, dom ? 'semanal' : 'diario', true, Rq, true); if (x.omitido) sinC++; else n++; } catch (e) { err.push(l.negocio || l.id); log('respaldo ' + l.id + ': ' + e); } }
    log('respaldos del día: ' + n + ' de ' + pend.length + ' · sin cambios ' + sinC);
    // Regla de inactividad: prueba vencida y más de 30 días sin entrar → pasa a «Eliminada» como si el cliente la hubiera eliminado
    // (30 días para recuperarla desde el Panel; después la purga de abajo la borra). Su WhatsApp queda libre para registrarse de nuevo.
    // No toca licencias activas, colaboradores, pausadas ni negocios agrupados con otro de la misma persona.
    try {
      const mm = (await db.cargar({ m: ['Licencias', 'Accesos'] })).m, L = mm.Licencias || [], AC = mm.Accesos || [];
      const grupo = new Set(L.filter(x => x.persona).flatMap(x => [x.id, x.persona]));
      const inact = L.filter(x => negValido(x.id) && ['prueba', 'vencida'].indexOf(String(x.estado || '').trim().toLowerCase()) >= 0 && !grupo.has(x.id)
        && /^\d{4}-\d{2}-\d{2}/.test(String(x.vencePrueba || '')) && String(x.vencePrueba).slice(0, 16).replace('T', ' ') <= ahoraHN()
        && dias(x.ultimaConexion || x.registro) > 30);
      for (const l of inact) {
        const sinEntrar = Math.floor(dias(l.ultimaConexion || l.registro)), motivo = 'Prueba vencida y ' + sinEntrar + ' días sin entrar';
        const ops = AC.filter(a => a.negocioId === l.id && String(a.whatsapp).indexOf('x') !== 0).map(a => ({ t: 'Accesos', op: 'upd', k: { negocioId: a.negocioId, usuarioId: a.usuarioId }, row: { whatsapp: 'x' + a.whatsapp } }));
        ops.push({ t: 'Licencias', op: 'upd', k: { id: l.id }, row: { estado: 'Eliminada', eliminadoEl: hoy + '|Vencida|' + motivo + '|inactividad', notas: ('Eliminada por inactividad ' + hoy + (l.notas ? ' · ' + l.notas : '')).slice(0, 500) } },
          { t: 'Seguimiento', op: 'ins', k: { id: 'SG' + l.id.slice(-6) + Date.now().toString(36) }, row: { id: 'SG' + l.id.slice(-6) + Date.now().toString(36), negocioId: l.id, tipo: 'accion', fecha: ahoraHN(), nota: 'Eliminado por inactividad: ' + motivo.toLowerCase() + '. Su WhatsApp quedó libre.' } });
        try { await db.aplicar({ ops }); log('eliminada por inactividad ' + l.id + ' (' + sinEntrar + ' días)'); } catch (e) { log('inactividad ' + l.id + ': ' + e); }
      }
    } catch (e) { log('regla de inactividad: ' + e); }
    // Cuentas que el cliente eliminó hace más de 30 días: se borran definitivamente (datos, respaldos y accesos)
    const todas = (await db.cargar({ m: ['Licencias'] })).m.Licencias || [];
    for (const l of todas.filter(x => String(x.estado).toLowerCase() === 'eliminada' && x.eliminadoEl && x.purgado !== 'si' && dias(String(x.eliminadoEl).split('|')[0]) >= 30)) {
      try {
        const ops = Object.keys(SCHEMA).concat(['Respaldos', 'RespaldoDatos']).map(t => ({ t, op: 'del', k: {}, n: l.id }));
        ops.push({ t: 'Accesos', op: 'del', k: { negocioId: l.id } }, { t: 'Licencias', op: 'upd', k: { id: l.id }, row: { purgado: 'si', hojaId: '' } });
        await db.aplicar({ ops }); log('cuenta borrada definitivamente ' + l.id);
      } catch (e) { log('purga ' + l.id + ': ' + e); }
    }
    if (pend.length) { // resumen de la noche para el Panel (se suma entre vueltas del mismo día)
      const u = jsonProp(Rq, 'RESP_ULTIMA', {}), mismo = u.fecha === hoy, hora = ahoraHN().slice(11, 16);
      const o = { fecha: hoy, hechos: (mismo ? u.hechos : 0) + n, sinCambio: (mismo ? u.sinCambio || 0 : 0) + sinC, errores: (mismo ? u.errores || [] : []).concat(err).slice(-20), desde: mismo ? u.desde : hora, hasta: hora };
      await db.aplicar({ props: { RESP_ULTIMA: JSON.stringify(o) } });
    }
    return { ok: true, data: { hechos: n, sinCambio: sinC, pendientes: pend.length } };
  }
  const licsVivas = async () => ((await db.cargar({ m: ['Licencias'] })).m.Licencias || []).filter(l => negValido(l.id) && ['eliminada', 'duplicada'].indexOf(String(l.estado).toLowerCase()) < 0);
  /* Panel › «Qué se usa del programa»: de los negocios activos y en prueba, qué funciones usaron en los últimos 30 días.
     Misma regla que funcionesDe_ de Codigo.gs (la ficha): vender, crédito, abonos, cierre de caja, gastos, compras,
     tienda en línea (pedidos o visitas a su tienda) y fotos (la mitad o más de sus productos propios con foto). */
  async function funcionesTodos() {
    const lim = fechaMenos(30).slice(0, 10), d10 = x => String(x || '').slice(0, 10), anul = x => x === true || ['true', 'sí', 'si', '1'].indexOf(String(x).toLowerCase()) >= 0;
    const mm = (await db.cargar({ m: ['Licencias', 'Visitas'] })).m, vis = {};
    (mm.Visitas || []).forEach(v => { if (String(v.pagina || '').indexOf('t-') === 0 && d10(v.fecha) >= lim) vis[v.pagina] = (vis[v.pagina] || 0) + 1; });
    const hoyD = ahoraHN().slice(0, 10), estL = l => String(l.estado).trim().toLowerCase();
    const lics = (mm.Licencias || []).filter(l => negValido(l.id) && !l.eliminadoEl && (estL(l) === 'activa' || (estL(l) === 'prueba' && String(l.vencePrueba || '').slice(0, 10) >= hoyD))); // activos y pruebas vigentes
    const tabs = ['Ventas', 'Abonos', 'Cierres', 'Gastos', 'Compras', 'Pedidos', 'Productos'], out = [];
    for (let i = 0; i < lics.length; i += 8) {
      const lote = lics.slice(i, i + 8), r = await db.cargar({ n: Object.fromEntries(lote.map(l => [l.id, tabs])) });
      lote.forEach(l => {
        const x = r.n[l.id] || {}, v = (x.Ventas || []).filter(y => !anul(y.anulada) && d10(y.fecha) >= lim);
        const pr = (x.Productos || []).filter(p => activoP(p) && !/^EJ\d/.test(String(p.codigo || ''))), foto = pr.filter(p => p.foto).length;
        const f = {
          vender: v.length > 0, credito: v.some(y => y.metodo === 'Crédito'),
          abonos: (x.Abonos || []).some(y => !anul(y.anulado) && d10(y.fecha) >= lim),
          cierre: (x.Cierres || []).some(y => d10(y.hasta || y.desde) >= lim),
          gastos: (x.Gastos || []).some(y => !anul(y.anulado) && d10(y.fechaGasto || y.creado) >= lim),
          compras: (x.Compras || []).some(y => !anul(y.anulada) && d10(y.fecha) >= lim),
          tienda: (x.Pedidos || []).some(y => d10(y.fecha) >= lim) || (vis['t-' + String(l.id).toLowerCase()] || 0) > 0,
          fotos: pr.length > 0 && foto * 2 >= pr.length };
        out.push({ id: l.id, negocio: l.negocio, dueno: l.dueno, whatsapp: l.whatsapp, estado: String(l.estado).trim().toLowerCase(), enlace: l.enlace || '', f });
      });
    }
    return out;
  }
  /* Panel › «Revisar Tiendas Catrachas»: las tiendas que encendieron el directorio, con lo que Vic marcó (Licencias.catrachas)
     y sus productos con foto que se ven en la tienda (para ocultar alguno solo del directorio). */
  async function tcRevisar() {
    const desde = fechaMenos(30).slice(0, 10), mm = (await db.cargar({ m: ['Licencias', 'Visitas'] })).m, vis = {};
    (mm.Visitas || []).forEach(v => { if (String(v.pagina || '').indexOf('t-') === 0 && String(v.fecha || '').slice(0, 10) >= desde) vis[v.pagina] = (vis[v.pagina] || 0) + 1; });
    const lics = (mm.Licencias || []).filter(l => negValido(l.id) && !l.eliminadoEl && ['eliminada', 'duplicada'].indexOf(String(l.estado).trim().toLowerCase()) < 0), out = [];
    const sino = v => v === true || ['si', 'sí', 'true', '1'].indexOf(String(v).toLowerCase()) >= 0;
    for (let i = 0; i < lics.length; i += 10) {
      const lote = lics.slice(i, i + 10), r = await db.cargar({ n: Object.fromEntries(lote.map(l => [l.id, SCHEMA.Resenas ? ['Config', 'Productos', 'Resenas'] : ['Config', 'Productos']])) });
      lote.forEach(l => {
        const x = r.n[l.id] || {}, cfg = {}; (x.Config || []).forEach(c => { cfg[c.clave] = c.valor; });
        if (cfg.dirOn !== 'si') return;
        let m = {}; try { m = JSON.parse(l.catrachas || '{}') || {}; } catch (e) {}
        const ocultos = Array.isArray(m.x) ? m.x.map(String) : [];
        const ps = (x.Productos || []).filter(p => activoP(p) && sino(p.tienda) && p.foto).map(p => ({ id: String(p.id), nombre: p.nombre, precio: Number(p.precio) || 0, foto: p.foto, creado: String(p.creado || '').slice(0, 10), oculto: ocultos.indexOf(String(p.id)) >= 0 }));
        out.push({ id: l.id, negocio: cfg.nombre || l.negocio, giro: l.giro, ciudad: cfg.dirCiudad || '', visitas: vis['t-' + String(l.id).toLowerCase()] || 0, destacada: m.d === 1, oculta: m.o === 1, sinEnlace: m.s === 1, productos: ps,
          resenas: (x.Resenas || []).filter(y => y.estado !== 'pedida').map(y => ({ id: y.id, n: Number(y.estrellas) || 0, q: y.nombre, c: y.texto, f: y.fecha, r: y.respuesta, oculta: y.estado === 'oculta', reporte: y.reporte, linea: !!y.pedidoId })) });
      });
    }
    return out.sort((a, b) => (b.destacada - a.destacada) || b.visitas - a.visitas);
  }
  // Módulo de Respaldos del Panel: cómo salió la noche, cuánto ocupa y el último respaldo de cada negocio
  async function resumenRespaldos(Rq) {
    const lics = await licsVivas(), hoy = ahoraHN().slice(0, 10);
    const r = lics.length ? await db.cargar({ n: Object.fromEntries(lics.map(l => [l.id, ['Respaldos']])) }) : { n: {} };
    const dias = f => { const t = Date.parse(String(f || '').slice(0, 10) + 'T12:00:00Z'); return isFinite(t) ? Math.round((Date.parse(hoy + 'T12:00:00Z') - t) / 86400000) : 999; };
    let copias = 0, kb = 0;
    const negs = lics.map(l => {
      const rs = ((r.n[l.id] || {}).Respaldos || []).sort((a, b) => a.fecha < b.fecha ? 1 : -1), u = rs[0];
      copias += rs.length; const k = rs.reduce((a, x) => a + (Number(x.kb) || 0), 0); kb += k;
      const sinEntrar = dias(l.ultimaConexion), ud = u ? dias(u.fecha) : 999;
      const revisado = dias(l.respaldo) <= 1, est = !u ? 'nuevo' : ud <= 1 || revisado ? 'aldia' : sinEntrar > 10 ? 'pausado' : 'atrasado';
      return { id: l.id, negocio: l.negocio, giro: l.giro, ultimo: u ? u.fecha : '', sinCambio: !!(u && ud > 1 && revisado), copias: rs.length, kb: u ? Number(u.kb) || 0 : 0, kbTotal: Math.round(k * 10) / 10, est, sinEntrar };
    }).sort((a, b) => a.negocio.localeCompare(b.negocio));
    const nombre = {}; lics.forEach(l => { nombre[l.id] = l.negocio; });
    return { ultima: jsonProp(Rq, 'RESP_ULTIMA', null), hoy, negocios: negs, copias, kb: Math.round(kb * 10) / 10, guarda: guardaDe(Rq),
      restauraciones: jsonProp(Rq, 'RESP_RESTAURA', []).map(x => Object.assign({ negocio: nombre[x.neg] || x.neg }, x)) };
  }
  async function herramientas(body, Rq) {
    if (body.tarea === 'respaldosDia') {
      if (!Rq.props.TAREAS_CLAVE || body.clave !== Rq.props.TAREAS_CLAVE) return { ok: false, error: 'Tarea no permitida' };
      return respaldosDia(Rq);
    }
    if (!body.panel || !vigente(Rq, 'P_' + body.panel)) return { ok: false, error: 'PANEL' };
    const d = body.data || {}, a = body.action;
    try {
      if (a === 'panelCopiarProductos') return { ok: true, data: await copiarProductos(d, Rq) };
      if (a === 'panelCopiarInfo') {
        if (!negValido(d.de)) throw new Error('Elige el negocio de origen');
        const ps = (((await db.cargar({ n: { [d.de]: ['Productos'] } })).n[d.de] || {}).Productos || []).filter(activoP), c = {};
        ps.forEach(p => { const k = String(p.categoria || ''); c[k] = (c[k] || 0) + 1; });
        return { ok: true, data: { total: ps.length, fotos: ps.filter(p => p.foto).length, cats: Object.keys(c).sort().map(k => ({ cat: k, n: c[k] })) } };
      }
      if (a === 'panelRespaldosResumen') return { ok: true, data: await resumenRespaldos(Rq) };
      if (a === 'panelEspacio') {
        const e = (await db.cargar({ espacio: true })).espacio || null;
        // Uso del mes (llamadas y datos que respondió el servidor, con su proyección): lo cuenta la función «api» (tabla UsoServidor)
        if (e && db.uso) { try { e.uso = await db.uso({ rango: 'resumen' }); } catch (x) { log('uso: ' + x); } }
        return { ok: true, data: e };
      }
      if (a === 'panelFunciones') return { ok: true, data: await funcionesTodos() };
      if (a === 'panelTC') return { ok: true, data: await tcRevisar() };
      if (a === 'panelUso') { if (!db.uso) throw new Error('Falta actualizar la función del servidor'); return { ok: true, data: await db.uso({ rango: ['mes', '7', 'hoy'].indexOf(d.rango) >= 0 ? d.rango : 'mes' }) }; }
      if (a === 'panelRespaldoConfig') {
        const g = {}; Object.keys(GUARDA).forEach(k => { const n = Math.floor(Number(d[k])); if (!(n >= 1 && n <= 60)) throw new Error('Escribe de 1 a 60 copias'); g[k] = n; });
        await db.aplicar({ props: { RESP_GUARDA: JSON.stringify(g) } }); return { ok: true, data: g };
      }
      if (a === 'panelRespaldarTodos') {
        // De a 15 por vuelta, en orden; la app repite con «tras» hasta terminar. Se saltan los que no cambiaron desde su última copia
        const tras = String(d.tras || ''), lics = (await licsVivas()).sort((a, b) => a.id < b.id ? -1 : 1), resto = lics.filter(l => l.id > tras), lote = resto.slice(0, 15);
        let n = 0, sc = 0; for (const l of lote) { try { const x = await hacerRespaldo(l.id, 'manual', true, Rq, true); if (x.omitido) sc++; else n++; } catch (e) { log('respaldo ' + l.id + ': ' + e); } }
        return { ok: true, data: { hechos: n, sinCambio: sc, faltan: resto.length - lote.length, tras: lote.length ? lote[lote.length - 1].id : tras, total: lics.length } };
      }
      const neg = String(d.id || '');
      if (!negValido(neg)) throw new Error('Negocio no válido');
      if (a === 'panelRespaldos') return { ok: true, data: verLista(await listaR(neg)) };
      if (a === 'panelRespaldoHacer') return { ok: true, data: await hacerRespaldo(neg, 'manual', true, Rq, !d.forzar) };
      if (a === 'panelRespaldoDatos') return { ok: true, data: await datosR(neg, String(d.rid || '')) };
      if (a === 'panelRespaldoRestaurar') return { ok: true, data: await restaurar(neg, String(d.rid || ''), String(d.alcance || 'todo'), Rq) };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    return { ok: false, error: 'Acción desconocida' };
  }
  // Qué avisar según lo que se acaba de guardar
  function avisosDe(ops, Rq, Cq) {
    const out = [], money = (neg, n) => {
      const g = Cq.n[neg + '|Config'] || (Rq.n[neg] && Rq.n[neg].t.Config), m = objFila(g, 'moneda', 'clave');
      return (m && m.valor || 'L') + ' ' + (Number(n) || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    };
    const tablaN = (neg, t) => Cq.n[neg + '|' + t] || (Rq.n[neg] && Rq.n[neg].t[t]);
    const tablaM = t => Cq.m[t] || Rq.m[t];
    ops.forEach(o => {
      // El cliente mandó el comprobante de pago de un pedido que ya existía
      if (o.op === 'upd' && o.t === 'Pedidos' && o.n && o.row && o.row.comprobante && o.row.pagoEstado === 'revisar') {
        const pe = objFila(tablaN(o.n, 'Pedidos'), o.k && o.k.id) || {};
        out.push({ negocio: o.n, tipo: 'pedidos', titulo: '💳 Comprobante de pago' + (pe.numero ? ' · ' + pe.numero : ''), cuerpo: corto((pe.nombre || 'Un cliente') + ' envió su comprobante' + (pe.total ? ' · ' + money(o.n, pe.total) : ''), 140), vista: 'pedidos', tag: 'comp-' + (o.k && o.k.id) });
        return;
      }
      // Floristería: el cliente aceptó o no el precio de su ramo
      if (o.op === 'upd' && o.t === 'Pedidos' && o.n && o.row && /(^| · )(Precio aceptado por el cliente|El cliente no aceptó el precio)$/.test(o.row.nota || '')) {
        const pe = objFila(tablaN(o.n, 'Pedidos'), o.k && o.k.id) || {}, si = o.row.estado === 'nuevo';
        out.push({ negocio: o.n, tipo: 'pedidos', titulo: si ? '💐 ¡Aceptaron el precio del ramo!' : '💐 No aceptaron el precio del ramo', cuerpo: corto((pe.nombre || 'Tu cliente') + (pe.numero ? ' · ' + pe.numero : '') + (si ? ' · ' + money(o.n, pe.total) : ''), 140), vista: 'pedidos', tag: 'ramo-' + (o.k && o.k.id) });
        return;
      }
      // El cliente cambió un producto de su pedido desde «Tus pedidos» (la nota termina con «Cambio del cliente …»)
      if (o.op === 'upd' && o.t === 'Pedidos' && o.n && o.row && o.row.items && /(^| · )Cambio del cliente [^·]*$/.test(o.row.nota || '')) {
        const pe = objFila(tablaN(o.n, 'Pedidos'), o.k && o.k.id) || {};
        out.push({ negocio: o.n, tipo: 'pedidos', titulo: '✏️ Cambiaron un pedido' + (pe.numero ? ' · ' + pe.numero : ''), cuerpo: corto((pe.nombre || 'Un cliente') + ' · nuevo total ' + money(o.n, o.row.total), 140), vista: 'pedidos', tag: 'ped-cambio-' + (o.k && o.k.id) });
        return;
      }
      // Reseñas: un comprador opinó (la fila puede existir desde que el negocio la pidió) o el negocio reportó una
      if (o.t === 'Resenas' && o.n && o.row) {
        if (o.row.estrellas && o.row.estado === 'visible') { const x = objFila(tablaN(o.n, 'Resenas'), o.k && o.k.id) || o.row, n = Math.max(1, Math.min(5, Number(o.row.estrellas))); out.push({ negocio: o.n, tipo: 'mensajes', titulo: '⭐ Reseña nueva: ' + '★'.repeat(n) + '☆'.repeat(5 - n), cuerpo: corto((o.row.nombre || x.nombre || 'Un cliente') + (o.row.texto ? ': ' + o.row.texto : ' calificó su compra'), 140), vista: 'resenas', tag: 'res-' + (o.k && o.k.id) }); }
        else if (o.op === 'upd' && o.row.reporte) { const li = objFila(tablaM('Licencias'), o.n) || {}; out.push({ negocio: '_panel', tipo: 'soporte', titulo: '🚩 Reportaron una reseña · ' + corto(li.negocio || 'Un negocio', 40), cuerpo: corto(o.row.reporte, 140), url: 'panel', tag: 'resrep-' + (o.k && o.k.id) }); }
        return;
      }
      // Vic: el negocio mandó el comprobante del pago de su licencia
      if (o.op === 'upd' && o.t === 'CuotasLic' && !o.n && o.row && o.row.compEstado === 'revisar') {
        const cu = objFila(tablaM('CuotasLic'), o.k && o.k.id) || {}, li = objFila(tablaM('Licencias'), cu.negocioId) || {};
        out.push({ negocio: '_panel', tipo: 'pagos', titulo: '💳 Pago de licencia · ' + corto(li.negocio || 'Un negocio', 40), cuerpo: corto((cu.concepto || 'Pago') + ' · L ' + (Number(cu.monto) || 0).toFixed(2) + ' · envió su comprobante', 140), url: 'panel', tag: 'lic-' + (cu.negocioId || '') });
        return;
      }
      // Vic: un cliente firmó un contrato por enlace
      if (o.op === 'upd' && o.t === 'ContratosEnlace' && !o.n && o.row && o.row.estado === 'firmado') {
        const co = objFila(tablaM('ContratosEnlace'), o.k && o.k.id) || {};
        out.push({ negocio: '_panel', tipo: 'pagos', titulo: '✍️ Contrato firmado · ' + corto(o.row.firmadoPor || co.cliente || 'Tu cliente', 40), cuerpo: corto(co.titulo || 'Ábrelo en Panel › Contratos', 140), url: 'panel', tag: 'cenl-' + (o.k && o.k.id) });
        return;
      }
      if (o.op !== 'ins' || !o.row) return;
      const r = o.row;
      if (o.t === 'Pedidos' && o.n) {
        let n = 0; try { n = (JSON.parse(r.items || '[]') || []).reduce((s, x) => s + (Number(x.cantidad) || 1), 0); } catch (e) {}
        if (r.estado === 'cotizar') { out.push({ negocio: o.n, tipo: 'pedidos', titulo: '💐 Te piden precio de un ramo', cuerpo: corto((r.nombre || 'Un cliente') + ' · ' + (n === 1 ? '1 flor' : n + ' flores') + ' · presupuesto ' + money(o.n, r.presupuesto), 140), vista: 'pedidos' }); return; }
        out.push({ negocio: o.n, tipo: 'pedidos', titulo: '🛍️ ¡Nuevo pedido en línea!', cuerpo: corto((r.nombre || 'Un cliente') + ' · ' + (n === 1 ? '1 producto' : n + ' productos') + ' · ' + money(o.n, r.total) + (r.comprobante ? ' · con comprobante de pago' : ''), 140), vista: 'pedidos' });
      } else if (o.t === 'Traslados' && o.n) { // Sucursales: la principal envió mercadería
        let n = 0, dest = r.destino; try { n = (JSON.parse(r.items || '[]') || []).reduce((s, x) => s + (Number(x.cantidad) || 0), 0); } catch (e) {}
        try { const cf = tablaN(o.n, 'Config'), l = JSON.parse((objFila(cf, 'sucursales', 'clave') || {}).valor || '[]'); const x = l.find(y => y.id === r.destino); if (x) dest = x.nombre; } catch (e) {}
        out.push({ negocio: o.n, tipo: 'sucursales', titulo: '📦 Envío ' + (r.numero || '') + ' para ' + corto(dest || 'la sucursal', 40), cuerpo: corto((n === 1 ? '1 unidad' : n + ' unidades') + ' · ' + money(o.n, r.total) + ' · revísalo y acéptalo', 140), vista: 'sucursales', tag: 'tras-' + r.id });
      } else if (o.t === 'AbonosSuc' && o.n) { // Sucursales: una sucursal abonó a la principal
        let suc = r.sucursal; try { const cf = tablaN(o.n, 'Config'), l = JSON.parse((objFila(cf, 'sucursales', 'clave') || {}).valor || '[]'); const x = l.find(y => y.id === r.sucursal); if (x) suc = x.nombre; } catch (e) {}
        out.push({ negocio: o.n, tipo: 'sucursales', titulo: '💵 Abono por confirmar · ' + corto(suc || 'Sucursal', 40), cuerpo: corto(money(o.n, r.monto) + ' · ' + (r.metodo || '') + (r.nota ? ' · ' + r.nota : '') + ' · confírmalo en Sucursales', 140), vista: 'sucursales', tag: 'absuc-' + r.id });
      } else if (o.t === 'Mensajes' && o.n && r.de === 'cliente') {
        const ch = objFila(tablaN(o.n, 'Chats'), r.chatId);
        out.push({ negocio: o.n, tipo: 'mensajes', titulo: '💬 Mensaje nuevo en tu tienda', cuerpo: corto((ch && ch.nombre ? ch.nombre + ': ' : '') + (r.texto || '📷 Foto'), 140), vista: 'mensajes', tag: 'msg-' + r.chatId });
      } else if (o.t === 'SoporteMsg' && !o.n) {
        const ch = objFila(tablaM('Soporte'), r.chatId);
        if (r.de === 'cli') out.push({ negocio: '_panel', tipo: 'soporte', titulo: '🆘 Soporte · ' + corto(ch && ch.negocio || r.quien || 'Un negocio', 40), cuerpo: corto(r.texto || '📷 Foto', 140), url: 'panel', tag: 'sop-' + r.chatId });
        else if (r.de === 'adm' && ch && ch.negocioId) out.push({ negocio: ch.negocioId, tipo: 'soporte', titulo: '💬 El administrador te respondió', cuerpo: corto(r.texto || 'Ábrelo en Ayuda › Contactar al administrador', 140), vista: 'inicio' });
      } else if (o.t === 'Anuncios' && !o.n && String(r.canales).indexOf('push') >= 0) {
        String(r.destinos || '').split(',').filter(Boolean).forEach(neg => out.push({ negocio: neg, tipo: 'anuncio', titulo: '📣 ' + corto(r.titulo || 'Gestión de Negocio VM', 50), cuerpo: corto(r.texto, 160), vista: 'inicio', tag: 'an-' + r.id }));
      } else if (o.t === 'Seguimiento' && !o.n && r.tipo === 'seguridad' && r.negocioId) {
        out.push({ negocio: r.negocioId, tipo: 'seguridad', titulo: '🔒 Intentos de entrada bloqueados', cuerpo: corto(r.nota, 160), vista: 'ajustes', tag: 'seg' });
      } else if (o.t === 'Seguimiento' && !o.n && r.tipo === 'seguridad-panel') {
        out.push({ negocio: '_panel', tipo: 'seguridad', titulo: '🔒 Alguien intentó entrar al Panel', cuerpo: corto(r.nota, 160), url: 'panel', tag: 'seg-panel' });
      } else if (o.t === 'Seguimiento' && !o.n && r.tipo === 'cliente') {
        const li = objFila(tablaM('Licencias'), r.negocioId) || {};
        out.push({ negocio: '_panel', tipo: 'cuentas', titulo: (/eliminó/.test(r.nota) ? '🗑️ ' : '🧹 ') + corto(li.negocio || 'Un negocio', 40), cuerpo: corto(r.nota, 140), vista: 'panel' });
      } else if (o.t === 'Licencias' && !o.n) {
        out.push({ negocio: '_panel', tipo: 'registros', titulo: '🎉 Nuevo registro: ' + corto(r.negocio || 'Negocio', 50), cuerpo: corto([r.dueno, r.giro, r.origen ? 'llegó por ' + r.origen : ''].filter(Boolean).join(' · '), 140), url: 'panel', tag: 'reg-' + r.id });
      }
    });
    return out;
  }

  async function atender(body) {
    const t0 = Date.now();
    const accion = String(body && body.action || '');
    const mp = MAPA[accion] || (accion.indexOf('panel') === 0 ? MAPA.panel : null) || { m: [], n: [] };
    const ap = APRENDIDO[accion] || { m: new Set(mp.m), n: new Set(mp.n) };
    // Lo que de verdad se pide en la primera lectura
    const qt = own(QUITAR, accion) ? QUITAR[accion]((body && body.data) || {}) : null;
    const kFalta = accion + '|' + (body.token || (body.data && body.data.negocio) || (body.panel ? 'P' : ''));
    const primero = k => {
      const l = [...ap[k]]; if (!qt) return l;
      const fue = HIZO_FALTA.get(kFalta), queda = t => fue && fue.has(t);
      if (k === 'm' && qt.soloM) return l.filter(t => qt.soloM.indexOf(t) >= 0 || queda(t));
      return l.filter(t => (qt[k] || []).indexOf(t) < 0 || queda(t));
    };
    const anotaFalta = t => { if (!qt) return; let f = HIZO_FALTA.get(kFalta); if (!f) { if (HIZO_FALTA.size > 500) HIZO_FALTA.clear(); HIZO_FALTA.set(kFalta, f = new Set()); } f.add(t); };
    let intento = 0;
    const nuevoR = () => ({ m: {}, mFilas: {}, n: {}, c: {}, props: {}, web: {}, viajes: 0, sesionNeg: null, pedidosNeg: {}, parcial: {}, negIds: [] });
    let Rq = nuevoR();
    const primeraCarga = async () => {
      const c = [];
      if (body.token) c.push('S_' + body.token);
      if (body.panel) c.push('P_' + body.panel);
      const d = (body && body.data) || {}, wa = String(d.whatsapp || '').replace(/\D/g, ''), wa2 = wa.length === 8 ? '504' + wa : wa;
      const ip = String(body.ip || '').replace(/[^a-f0-9]/g, '').slice(0, 16);
      if (accion === 'login') { c.push('F_' + wa2, 'BL_' + wa2, 'BS_' + wa2); if (ip) c.push('F_i' + ip, 'BL_i' + ip, 'BS_i' + ip); }
      if (accion === 'panelLogin') { const kp = ip ? 'p' + ip : 'PANEL'; c.push('F_' + kp, 'BL_' + kp, 'BS_' + kp); }
      if (accion === 'registrar') c.push('REG_H', 'REG_' + wa2);
      if (accion === 'panelResumen') c.push('VPURGA'); // casi siempre tiene valor: sin pedirla, el Panel se calculaba dos veces
      const cSesion = accion === 'venta' && d.clave ? ['VK_{neg}_' + String(d.clave).trim().replace(/\s+/g, ' ').slice(0, 60)] : [];
      // Tienda en línea y chat del cliente: llegan sin sesión pero dicen de qué negocio son
      // Licencias, Accesos y Contratos: solo las filas del negocio de la sesión o de la tienda (si a este equipo ya le hizo falta la tabla completa, completa)
      const fue = HIZO_FALTA.get(kFalta), mNeg = parcialesDe(accion, body).filter(t => !(fue && fue.has('*' + t)));
      const negPub = body.token ? '' : typeof d.negocio === 'string' && /^[A-Za-z0-9-]{3,30}$/.test(d.negocio) ? d.negocio : accion === 'visita' && /^t-[a-z0-9]{4,24}$/.test(String(d.p || '')) ? String(d.p).slice(2).toUpperCase() : '';
      const n = {};
      if (!body.token && typeof d.negocio === 'string' && /^N[0-9A-Z]{4,20}$/.test(d.negocio)) n[d.negocio] = BASE_N.concat(primero('n'));
      await cargar(Rq, { m: BASE_M.concat(primero('m')), mNeg: mNeg.length ? mNeg : undefined, negPub: mNeg.length ? negPub : undefined, n, sesion: body.token || '', nSesion: BASE_N.concat(primero('n')), c, cSesion, props: true,
        nWa: accion === 'login' && wa2 ? { wa: wa2, t: BASE_N.concat(primero('n')) } : undefined });
    };
    await primeraCarga();
    if (body.importar) return importar(body.importar, Rq);
    if (/^push(Guardar|Quitar|Probar)$/.test(accion)) return avisosPush(body, Rq);
    if (HERR.indexOf(accion) >= 0 || body.tarea === 'respaldosDia') return herramientas(body, Rq);
    // El cliente va a borrar sus datos, limpiar lo de la prueba o eliminar su cuenta: antes se guarda una copia (Vic la puede restaurar 30 días)
    if ((accion === 'borrarDatos' || accion === 'eliminarCuenta' || accion === 'limpiarPrueba') && Rq.sesionNeg) { try { await hacerRespaldo(Rq.sesionNeg, 'antes', true, Rq, true); } catch (e) { log('copia previa ' + Rq.sesionNeg + ': ' + e); } }
    let negsRec = null;
    if (body.tarea === 'recordatoriosDia') {
      if (!Rq.props.TAREAS_CLAVE || body.clave !== Rq.props.TAREAS_CLAVE || !db.push) return { ok: false, error: 'Tarea no permitida' };
      const subs = await db.push({ lista: true });
      negsRec = [...new Set((subs || []).filter(s => s.negocio !== '_panel' && (',' + s.apagados + ',').indexOf(',resumen,') < 0).map(s => s.negocio))];
      // Todas las tablas de esos negocios de una vez (así no se repite la corrida por cada tabla)
      if (negsRec.length) { const n = {}; negsRec.forEach(x => { n[x] = Object.keys(SCHEMA); }); await cargar(Rq, { m: ['Soporte'], n }); }
    }

    // Respaldo por correo de cada quincena: de a 2 negocios por vuelta (pg_cron repite); los ya enviados no se vuelven a tocar
    let negsCor = null;
    if (body.tarea === 'respaldoCorreoDia') {
      if (!Rq.props.TAREAS_CLAVE || body.clave !== Rq.props.TAREAS_CLAVE || !B.RESPALDO_CORREO_) return { ok: false, error: 'Tarea no permitida' };
      negsCor = B.respCorreoPendientes_(await licsVivas(), ahoraHN().slice(0, 10)).sort().slice(0, 2);
      if (!negsCor.length) return { ok: true, data: 0 };
      const n = {}; negsCor.forEach(x => { n[x] = Object.keys(SCHEMA); }); await cargar(Rq, { m: ['Licencias', 'Soporte'], n });
    }

    while (true) {
      if (++intento > 40) throw new Error('El servidor no pudo completar la acción. Intenta de nuevo.');
      // Desde aquí hasta calcular los cambios todo es sincrónico: R y C son de esta petición
      R = Rq;
      const Cq = C = {
        m: {}, mApp: {}, n: {}, libros: {}, cache: {}, cacheOps: [], props: {}, efectos: [], faltan: [], supuestos: {},
        tocadas: { m: new Set(), n: new Set() },
        negActual: () => { const N = B.NEG_(); return N ? N.id : null; }
      };
      let out;
      const tc = Date.now();
      try {
        const req = JSON.parse(JSON.stringify(body || {}));
        // Tareas programadas (resumen diario, limpieza de fotos): las llama pg_cron con la clave TAREAS_CLAVE
        if (negsRec) { B.LIMPIAR_(); out = { ok: true, data: B.RECORDATORIOS_(negsRec) }; }
        else if (negsCor) { B.LIMPIAR_(); out = { ok: true, data: B.RESPALDO_CORREO_(negsCor) }; }
        else if (body.tarea) {
          if (!Rq.props.TAREAS_CLAVE || body.clave !== Rq.props.TAREAS_CLAVE || TAREAS.indexOf(body.tarea) < 0) throw new Error('Tarea no permitida');
          B.LIMPIAR_(); B[body.tarea](); out = { ok: true, data: true };
        } else out = { ok: true, data: B.route_(req) };
      } catch (err) {
        if (!(err instanceof Falta)) out = { ok: false, error: String(err && err.message ? err.message : err) };
      }
      Rq.tCorrer = (Rq.tCorrer || 0) + (Date.now() - tc);
      if (Cq.faltan.length) {
        log('carga extra ' + accion + ' ' + JSON.stringify(Cq.faltan));
        // Cargar lo que faltó (y, si el negocio ya pidió varias tablas, todas las suyas de una vez)
        const p = { m: [], n: {}, c: [] };
        Cq.faltan.forEach(q => {
          if (q.m && q.completa) { p.m.push(q.m); let f = HIZO_FALTA.get(kFalta); if (!f) { if (HIZO_FALTA.size > 500) HIZO_FALTA.clear(); HIZO_FALTA.set(kFalta, f = new Set()); } f.add('*' + q.m); }
          else if (q.m) { p.m.push(q.m); ap.m.add(q.m); anotaFalta(q.m); }
          if (q.n) {
            const pedidas = (Rq.pedidosNeg[q.n] = (Rq.pedidosNeg[q.n] || 0) + 1);
            const ya = Rq.n[q.n] ? Object.keys(Rq.n[q.n].t) : [];
            const lista = qt && (qt.n || []).indexOf(q.t) >= 0 && pedidas < 2 ? [] : pedidas > (qt ? 3 : 2) ? Object.keys(SCHEMA).filter(t => ya.indexOf(t) < 0) : BASE_N.concat([...ap.n]).filter(t => ya.indexOf(t) < 0);
            if (lista.indexOf(q.t) < 0) lista.push(q.t);
            p.n[q.n] = (p.n[q.n] || []).concat(lista);
            ap.n.add(q.t); anotaFalta(q.t);
          }
          if (q.c) p.c.push(q.c);
          if (q.u) p.u = q.u;
        });
        if (p.u) { Rq.web[p.u] = await db.web(p.u); delete p.u; }
        if (p.m.length || Object.keys(p.n).length || p.c.length) await cargar(Rq, p);
        continue;
      }

      // Guardar lo que cambió
      const ops = [], versiones = {};
      // Negocios creados en esta corrida: su id sale de la ficha nueva en Licencias
      const licFinal = Cq.m.Licencias ? Cq.m.Licencias.slice(1) : null;
      const hojaANeg = {};
      Object.keys(Cq.libros).forEach(id => {
        const hi = SCHEMA_M.Licencias.indexOf('hojaId');
        const fila = (licFinal || []).find(r => r && r[hi] === id);
        if (fila) hojaANeg['@' + id] = String(fila[0]);
      });
      [...Cq.tocadas.m].forEach(t => { ops.push(...diferencias(t, Rq.m[t], Cq.m[t], true)); });
      Object.keys(Cq.mApp).forEach(t => { ops.push(...diferencias(t, aCuadricula(t, [], true), aCuadricula(t, [], true).concat(Cq.mApp[t]), true)); });
      [...Cq.tocadas.n].forEach(k => {
        let [neg, t] = k.split('|');
        if (neg[0] === '@') { if (!hojaANeg[neg]) return; neg = hojaANeg[neg]; }
        const antes = Rq.n[neg] && Rq.n[neg].t[t] ? Rq.n[neg].t[t] : aCuadricula(t, [], false);
        const d = diferencias(t, antes, Cq.n[k], false, neg);
        if (d.length) { ops.push(...d); versiones[neg] = Rq.n[neg] ? Rq.n[neg].v : 0; }
      });
      // Las fichas maestras van primero (un negocio nuevo necesita su ficha en Licencias)
      ops.sort((a, b) => (a.n ? 1 : 0) - (b.n ? 1 : 0));
      const props = {}; Object.keys(Cq.props).forEach(k => { props[k] = Cq.props[k]; });
      const chk = Object.keys(Cq.supuestos);
      if (ops.length || Cq.cacheOps.length || Object.keys(props).length || chk.length) {
        const tg = Date.now();
        const res = await db.aplicar({ v: versiones, ops, c: Cq.cacheOps, props, chk });
        Rq.tGuardar = (Rq.tGuardar || 0) + (Date.now() - tg);
        // Alguna clave de caché que se supuso vacía sí tenía valor: no se guardó nada; se repite con el valor real
        if (res && res.cache) { chk.forEach(k => { Rq.c[k] = res.cache[k] || null; }); log('caché con valor ' + accion + ' ' + Object.keys(res.cache).join(',')); continue; }
        if (res && res.conflicto) {
          // Otro equipo del mismo negocio guardó primero: se vuelve a leer y se repite la acción
          Rq = nuevoR(); await primeraCarga();
          continue;
        }
      }
      if (negsRec && out.ok) { out.data.forEach(r => Cq.efectos.push({ push: { negocio: r.neg, tipo: r.tipo || 'resumen', titulo: r.titulo, cuerpo: r.cuerpo, vista: 'inicio', tag: r.tipo || 'resumen' } })); out = { ok: true, data: out.data.length }; }
      if (negsCor && out.ok) { out.data.forEach(r => Cq.efectos.push({ correo: { to: r.to, subject: r.subject, htmlBody: r.htmlBody, body: r.body, hojas: r.hojas, archivo: r.archivo } })); out = { ok: true, data: out.data.length }; }
      const avs = !negsRec && !negsCor && db.push ? avisosDe(ops, Rq, Cq) : [];
      avs.forEach(p => Cq.efectos.push({ push: p }));
      // Avisar a los otros equipos del negocio que algo cambió: los nombres de las tablas y, si son pocos, los códigos de los
      // productos que cambiaron (p): así el teléfono baja solo esos productos y no todo el negocio
      const tocados = {}, prods = {};
      ops.forEach(o => {
        if (!o.n || o.n[0] === '@') return;
        (tocados[o.n] = tocados[o.n] || new Set()).add(o.t);
        if (o.t !== 'Productos' && o.t !== 'ExistSuc') return;
        const s = prods[o.n] || (prods[o.n] = new Set());
        // ExistSuc: el id es «sucursal|producto»; sin id (borrar todo) no se sabe cuáles: el teléfono baja todo
        const id = o.t === 'Productos' ? (o.k && o.k.id) : ((o.row && o.row.productoId) || String((o.k && o.k.id) || '').split('|').slice(1).join('|'));
        if (id && s.size <= 100) s.add(String(id)); else s.add('*');
      });
      // Respuesta de Vic en soporte: el teléfono del negocio la ve al instante (antes la veía en la siguiente revisión)
      avs.forEach(p => { if (p.tipo === 'soporte' && p.negocio && p.negocio !== '_panel') (tocados[p.negocio] = tocados[p.negocio] || new Set()).add('Soporte'); });
      // Las lecturas (arranque, inicio, pendientes, parcial) a veces ordenan datos internos: eso no es un cambio para los otros equipos
      if (db.push && ['bootstrap', 'inicio', 'pendientes', 'login', 'parcial'].indexOf(accion) < 0) Object.keys(tocados).forEach(neg => {
        const cn = canal(Rq, neg); if (!cn) return;
        const rt = { canal: cn, t: [...tocados[neg]], dev: String(body.dev || '').slice(0, 16) }, ps = prods[neg];
        // Los códigos van como último elemento de «t» ({ p: [...] }): la función de Supabase reenvía «t» tal cual (no hace falta
        // volver a publicarla) y las versiones viejas de la app lo toman como una tabla más y bajan todo, como antes
        if (ps && !ps.has('*')) rt.t.push({ p: [...ps] });
        Cq.efectos.push({ rt });
      });
      if (accion === 'bootstrap' && out && out.ok && out.data && typeof out.data === 'object') { const neg = Cq.negActual(); if (neg && db.push) out.data.rt = canal(Rq, neg); }
      for (const e of Cq.efectos) {
        if (e.push) e.vapid = { pub: Rq.props.VAPID_PUBLICA || '', priv: Rq.props.VAPID_PRIVADA || '' };
        if (e.correo) e.relay = { url: Rq.props.CORREO_URL || '', clave: Rq.props.CORREO_CLAVE || '' };
        try { await db.efecto(e); } catch (err) { log('Efecto falló: ' + err); }
      }
      APRENDIDO[accion] = ap;
      log((body.tarea ? 'tarea ' + body.tarea : accion) + ' · ' + (Date.now() - t0) + ' ms (leer ' + (Rq.tLeer || 0) + ', correr ' + (Rq.tCorrer || 0) + ', guardar ' + (Rq.tGuardar || 0) + ') · ' + Rq.viajes + ' lecturas · ' + intento + ' corridas · ' + ops.length + ' cambios');
      return out;
    }
  }

  return { atender, version: B.VERSION };
}

/* Qué tablas puede leer cada acción: se calcula leyendo el propio Codigo.gs (funciones que llama y tablas que nombra) */
export function crearMapa(src) {
  const grab = n => { const m = src.match(new RegExp('^const ' + n + ' = ([\\s\\S]*?);\\s*$', 'm')); return (0, eval)('(' + m[1] + ')'); };
  const S = Object.keys(grab('SCHEMA')), M = Object.keys(grab('SCHEMA_M'));
  const partes = src.split(/^(?=function [A-Za-z_$][\w$]*\s*\()/m), F = Object.create(null), info = Object.create(null);
  partes.forEach(p => { const m = /^function ([A-Za-z_$][\w$]*)/.exec(p); if (m) F[m[1]] = p; });
  Object.keys(F).forEach(n => {
    const b = F[n].replace(/\/\/.*$/gm, '');
    const llama = new Set(); (b.match(/[A-Za-z_$][\w$]*(?=\s*\()/g) || []).forEach(x => { if (F[x] && x !== n) llama.add(x); });
    const lit = n === 'masterSheet_' ? new Set() : new Set((b.match(/'([A-Za-z]+)'/g) || []).map(x => x.slice(1, -1)));
    info[n] = { llama, n: S.filter(t => lit.has(t)), m: M.filter(t => lit.has(t)) };
  });
  const cierre = f => { const vis = new Set(), pila = [f]; while (pila.length) { const x = pila.pop(); if (!F[x] || vis.has(x)) continue; vis.add(x); info[x].llama.forEach(y => pila.push(y)); } return vis; };
  const acc = {};
  (F['rutaUsuario_'] || '').split('\n').forEach(l => { const m = /case '(\w+)':.*?([A-Za-z_]\w*_)\(u/.exec(l); if (m) acc[m[1]] = m[2]; });
  (F['route_'] || '').split('\n').forEach(l => { const m = /a === '(\w+)'\)/.exec(l); if (!m) return; const fs = (l.match(/([A-Za-z_]\w*_)\(d\b/g) || []).map(x => x.slice(0, -2)); if (fs.length) acc[m[1]] = fs; });
  acc.login = 'loginMulti_'; acc.panel = 'rutaPanel_';
  const EXTRA = { bootstrap: ['PlanCuentas', 'Asientos'], inicio: ['PlanCuentas', 'Asientos'] };
  const base = cierre('auth_'), out = {};
  Object.keys(acc).forEach(a => {
    const v = new Set(); [].concat(acc[a]).forEach(f => cierre(f).forEach(x => v.add(x))); if (a !== 'login' && a !== 'registrar') base.forEach(x => v.add(x));
    const n = new Set(), m = new Set(); v.forEach(f => { info[f].n.forEach(t => n.add(t)); info[f].m.forEach(t => m.add(t)); });
    (EXTRA[a] || []).forEach(t => n.add(t));
    out[a] = { n: [...n], m: [...m] };
  });
  return out;
}
