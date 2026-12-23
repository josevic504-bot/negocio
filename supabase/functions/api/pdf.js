/* Convierte el HTML sencillo de los contratos (títulos, párrafos con negritas, firmas como imagen y la tabla del recibo) en un PDF.
   Reemplaza a Utilities.newBlob(html).getAs('application/pdf') de Apps Script. Usa jsPDF. */
export function htmlAPdf(jsPDF, html) {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 56, ANCHO = W - 2 * M;
  let y = M;
  const ent = s => String(s).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const salto = h => { if (y + h > H - M) { doc.addPage(); y = M; } };
  const cuerpo = String(html).replace(/^[\s\S]*?<body[^>]*>/i, '').replace(/<\/body>[\s\S]*$/i, '').replace(/<style[\s\S]*?<\/style>/gi, '');

  // Escribe una serie de trozos de texto (con negrita o no) ajustando las líneas al ancho
  function parrafo(trozos, o = {}) {
    const tam = o.tam || 11, alto = tam * 1.45;
    const palabras = [];
    trozos.forEach(t => ent(t.t).split(/(\s+)/).forEach(w => { if (w) palabras.push({ w, b: t.b, i: t.i }); }));
    const lineas = []; let linea = [], ancho = 0;
    const medir = p => { doc.setFont('helvetica', p.b ? (p.i ? 'bolditalic' : 'bold') : (p.i ? 'italic' : 'normal')); doc.setFontSize(tam); return doc.getTextWidth(p.w); };
    palabras.forEach(p => {
      if (/^\s+$/.test(p.w)) { if (linea.length) { linea.push({ w: ' ', b: p.b, i: p.i }); ancho += medir({ w: ' ', b: p.b }); } return; }
      const a = medir(p);
      if (ancho + a > (o.ancho || ANCHO) && linea.length) { while (linea.length && linea[linea.length - 1].w === ' ') linea.pop(); lineas.push(linea); linea = []; ancho = 0; }
      linea.push(p); ancho += a;
    });
    if (linea.length) lineas.push(linea);
    lineas.forEach(l => {
      salto(alto);
      const total = l.reduce((s, p) => s + medir(p), 0);
      let x = (o.x || M) + (o.centro ? ((o.ancho || ANCHO) - total) / 2 : 0);
      l.forEach(p => { const a = medir(p); doc.setTextColor(o.gris ? 110 : 34); doc.text(p.w, x, y + tam); x += a; });
      y += alto;
    });
    doc.setTextColor(34);
  }
  const trozosDe = h => {
    const out = []; let b = false, i = false;
    h.replace(/<br\s*\/?>/gi, ' ').split(/(<[^>]+>)/).forEach(t => {
      if (/^<b\b|^<strong\b/i.test(t)) b = true; else if (/^<\/b>|^<\/strong>/i.test(t)) b = false;
      else if (/font-family:cursive/i.test(t)) i = true; else if (/^<\/span>/i.test(t)) i = false;
      else if (!/^</.test(t) && t) out.push({ t, b, i });
    });
    return out;
  };
  const texto = h => ent(h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

  function dibujarRecibo(h) {
    const VINO = [90, 18, 48], ORO = [201, 154, 46], CREMA = [251, 246, 239], TX = [42, 29, 36], GRIS = [109, 94, 102], P = 16, X = M + P, A = ANCHO - 2 * P;
    const f = (tam, est, col, fam) => { doc.setFont(fam || 'helvetica', est || 'normal'); doc.setFontSize(tam); doc.setTextColor(...col); };
    const uno = re => { const m = re.exec(h); return m ? texto(m[1]) : ''; };
    const est = /<div class="lr-e (\w+)">([\s\S]*?)<\/div>/.exec(h) || ['', 'ok', ''], tot = /<div class="lr-tot">([\s\S]*?)<\/div>/.exec(h);
    const d0 = h.indexOf('<div class="lr-d">'), datos = d0 < 0 ? [] : [...h.slice(d0, h.indexOf('<table', d0)).matchAll(/<div><small>([\s\S]*?)<\/small><b>([\s\S]*?)<\/b><\/div>/g)].map(m => [texto(m[1]), texto(m[2])]);
    const filas = (h.match(/<tr[\s\S]*?<\/tr>/g) || []).map(tr => ({ sal: /class="sal"/.test(tr), c: (tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/g) || []).map(c => texto(c)) }));
    const nota = uno(/<div class="lr-n">([\s\S]*?)<\/div>/), pie = uno(/<small class="cdoc-pie">([\s\S]*?)<\/small>/), vacio = uno(/<p class="cdoc-np">([\s\S]*?)<\/p>/);
    const anc = [0.17, 0.43, 0.2, 0.2].map(k => k * A);
    f(9.5, 'normal', TX);
    const det = filas.slice(1).map(r => { const pago = r.c.length === 4; const l = pago ? r.c.map((t, k) => doc.splitTextToSize(t, anc[k] - 8)) : r.c.map(t => [t]); return Object.assign(r, { pago, l, alto: Math.max(...l.map(x => x.length)) * 12 + 9 }); });
    f(9, 'normal', TX); const ln = nota ? doc.splitTextToSize(nota, A - 24) : [], lp = doc.splitTextToSize(pie, A);
    const ALTO = 52 + 36 + (tot ? 74 : 0) + Math.ceil(datos.length / 2) * 30 + (vacio ? 24 : 0) + (filas.length ? 26 : 0) + det.reduce((s2, r) => s2 + r.alto, 0) + (ln.length ? ln.length * 12 + 26 : 0) + lp.length * 11 + 22;
    y += 12; const entero = ALTO <= H - 2 * M;
    if (y + Math.min(ALTO, H - 2 * M) > H - M) { doc.addPage(); y = M; }
    const y0 = y;
    // Encabezado: sello, nombre y estado
    doc.setFillColor(...VINO); doc.rect(M, y, ANCHO, 50, 'F'); doc.setFillColor(...ORO); doc.rect(M, y + 50, ANCHO, 2, 'F');
    doc.setDrawColor(236, 211, 154); doc.setLineWidth(1); doc.circle(X + 17, y + 25, 16, 'S'); doc.setFillColor(...ORO); doc.circle(X + 28.5, y + 13.5, 2.4, 'F');
    f(17, 'bold', [255, 255, 255], 'times'); doc.text('M', X + 17, y + 31, { align: 'center' });
    f(15, 'bold', [255, 255, 255], 'times'); doc.text('Molina', X + 42, y + 24); f(6.5, 'normal', [236, 211, 154]); doc.text('SOLUCIONES DIGITALES', X + 42, y + 35, { charSpace: 1 });
    f(9, 'bold', TX); const we = doc.getTextWidth(est[2] ? texto(est[2]) : '') + 20;
    if (est[1] === 'pend') doc.setFillColor(255, 240, 211); else doc.setFillColor(223, 245, 232);
    doc.roundedRect(M + ANCHO - P - we, y + 16, we, 19, 9.5, 9.5, 'F'); f(9, 'bold', est[1] === 'pend' ? [138, 83, 0] : [11, 107, 60]); doc.text(texto(est[2]), M + ANCHO - P - we / 2, y + 28.6, { align: 'center' });
    y += 52; f(15, 'bold', VINO, 'times'); doc.text('Recibo de pago', M + ANCHO / 2, y + 23, { align: 'center' }); y += 36;
    if (tot) {
      const t = tot[1], g = re => { const m = re.exec(t); return m ? texto(m[1]) : ''; };
      doc.setFillColor(...CREMA); doc.roundedRect(X, y, A, 62, 8, 8, 'F');
      f(9, 'normal', GRIS); doc.text(g(/<small>([\s\S]*?)<\/small>/), M + ANCHO / 2, y + 15, { align: 'center' });
      f(21, 'bold', TX); doc.text(g(/<b>([\s\S]*?)<\/b>/), M + ANCHO / 2, y + 37, { align: 'center' });
      f(8, 'normal', GRIS); doc.text(g(/<i>([\s\S]*?)<\/i>/), M + ANCHO / 2, y + 52, { align: 'center' }); y += 74;
    }
    datos.forEach((x, k) => { const xx = X + (k % 2) * A / 2, yy = y + Math.floor(k / 2) * 30; f(8, 'normal', GRIS); doc.text(x[0], xx, yy + 8); f(10, 'bold', TX); doc.text(doc.splitTextToSize(x[1], A / 2 - 10)[0] || '', xx, yy + 20); });
    y += Math.ceil(datos.length / 2) * 30;
    if (vacio) { f(10, 'italic', GRIS); doc.text(vacio, M + ANCHO / 2, y + 12, { align: 'center' }); y += 24; }
    const cabeza = () => { let x = X; f(8.5, 'bold', GRIS); filas[0].c.forEach((t, k) => { doc.text(t, k === 3 ? x + anc[k] - 4 : x + 4, y + 16, k === 3 ? { align: 'right' } : undefined); x += anc[k]; }); y += 22; doc.setDrawColor(...VINO); doc.setLineWidth(1); doc.line(X, y, X + A, y); y += 4; };
    if (filas.length) cabeza();
    det.forEach((r, k) => {
      if (y + r.alto > H - M) { doc.addPage(); y = M; cabeza(); }
      if (r.pago) { let x = X; f(9.5, 'normal', TX); r.l.forEach((l, j) => { l.forEach((t, q) => doc.text(t, j === 3 ? x + anc[j] - 4 : x + 4, y + 12 + q * 12, j === 3 ? { align: 'right' } : undefined)); x += anc[j]; }); doc.setDrawColor(239, 229, 224); doc.setLineWidth(0.7); doc.line(X, y + r.alto - 2, X + A, y + r.alto - 2); }
      else { const ult = k === det.length - 1; f(ult ? 11 : 9.5, 'bold', r.sal ? [179, 38, 30] : ult ? VINO : TX); doc.text(r.c[0], X + 4, y + 13); doc.text(r.c[r.c.length - 1], X + A - 4, y + 13, { align: 'right' }); }
      y += r.alto;
    });
    if (ln.length) { const hn = ln.length * 12 + 12; salto(hn + 14); y += 8; doc.setFillColor(...CREMA); doc.rect(X, y, A, hn, 'F'); doc.setFillColor(...ORO); doc.rect(X, y, 2.5, hn, 'F'); f(9, 'normal', TX); ln.forEach((t, k) => doc.text(t, X + 12, y + 14 + k * 12)); y += hn + 6; }
    salto(lp.length * 11 + 16); y += 4; f(8, 'normal', GRIS); lp.forEach((t, k) => doc.text(t, M + ANCHO / 2, y + 8 + k * 11, { align: 'center' })); y += lp.length * 11 + 10;
    if (entero) { doc.setDrawColor(234, 217, 196); doc.setLineWidth(0.8); doc.rect(M, y0, ANCHO, y - y0, 'S'); }
    doc.setTextColor(34); doc.setLineWidth(0.57);
  }

  // Encabezado (empresa a la izquierda, número y fecha a la derecha)
  const cab = /<div class="cdoc-h">([\s\S]*?)<\/div><div class="cdoc-ref">([\s\S]*?)<\/div><\/div>/.exec(cuerpo);
  let resto = cuerpo;
  if (cab) {
    const izq = cab[1].match(/<b>([\s\S]*?)<\/b>|<small>([\s\S]*?)<\/small>/g) || [];
    const der = cab[2].match(/<small>([\s\S]*?)<\/small>/g) || [];
    const y0 = y;
    izq.forEach((t, k) => { doc.setFont('helvetica', k ? 'normal' : 'bold'); doc.setFontSize(k ? 9 : 12); doc.setTextColor(k ? 110 : 34); doc.text(texto(t), M, y + (k ? 26 : 12)); });
    der.forEach((t, k) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(110); doc.text(texto(t), W - M, y + 10 + k * 13, { align: 'right' }); });
    y = y0 + 40; doc.setDrawColor(200); doc.line(M, y, W - M, y); y += 10; doc.setTextColor(34);
    resto = cuerpo.slice(cab.index + cab[0].length);
  }

  // Recibo de la licencia con el diseño de la marca (contratoRecibo_): se dibuja aparte, al final
  let recibo = '';
  { const k = resto.indexOf('<div class="cdoc-rec"><div class="lr-h">'); if (k >= 0) { recibo = resto.slice(k); resto = resto.slice(0, k); } }

  // El resto del documento, en orden
  const bloques = resto.match(/<h1[^>]*>[\s\S]*?<\/h1>|<h2[^>]*>[\s\S]*?<\/h2>|<p[^>]*>[\s\S]*?<\/p>|<div class="cdoc-firmas">[\s\S]*?(?=<div class="cdoc-rec">|$)|<table[\s\S]*?<\/table>|<small[^>]*>[\s\S]*?<\/small>/g) || [];
  bloques.forEach(bq => {
    if (/^<h1/.test(bq)) { y += 8; parrafo([{ t: texto(bq), b: true }], { tam: 15, centro: true }); y += 6; }
    else if (/^<h2/.test(bq)) { y += 14; parrafo([{ t: texto(bq), b: true }], { tam: 13 }); }
    else if (/^<p/.test(bq)) { parrafo(trozosDe(bq.replace(/^<p[^>]*>|<\/p>$/g, ''))); y += 4; }
    else if (/^<small/.test(bq)) { parrafo([{ t: texto(bq) }], { tam: 9, gris: true }); y += 2; }
    else if (/^<div class="cdoc-firmas">/.test(bq)) {
      // Dos firmas lado a lado: imagen o nombre en letra cursiva, línea y datos debajo
      salto(120); y += 18;
      const firmas = bq.split(/<div class="cdoc-f[ "]/).slice(1), col = ANCHO / 2;
      let maxY = y;
      firmas.slice(0, 2).forEach((f, k) => {
        const x = M + k * col, img = /<img src="(data:image\/(png|jpeg);base64,[^"]+)"/.exec(f);
        let yy = y;
        if (img) { try { doc.addImage(img[1], img[2] === 'png' ? 'PNG' : 'JPEG', x + 10, yy, col - 40, 48); } catch (e) {} }
        else { const cur = /<span[^>]*>([\s\S]*?)<\/span>/.exec(f); if (cur) { doc.setFont('helvetica', 'italic'); doc.setFontSize(14); doc.setTextColor(60); doc.text(texto(cur[1]), x + (col - 20) / 2, yy + 34, { align: 'center' }); } }
        yy += 54; doc.setDrawColor(120); doc.line(x + 10, yy, x + col - 30, yy); yy += 14;
        const nom = /<b>([\s\S]*?)<\/b>/.exec(f.slice(f.indexOf('</div>'))), peq = f.slice(f.indexOf('</div>')).match(/<small>([\s\S]*?)<\/small>/g) || [];
        if (nom) { doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(34); doc.text(texto(nom[1]), x + (col - 20) / 2, yy, { align: 'center' }); yy += 13; }
        peq.forEach(s => { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(110); doc.text(texto(s), x + (col - 20) / 2, yy, { align: 'center' }); yy += 11; });
        maxY = Math.max(maxY, yy);
      });
      y = maxY + 10; doc.setTextColor(34);
    }
    else if (/^<table/.test(bq)) {
      const filas = (bq.match(/<tr[\s\S]*?<\/tr>/g) || []).map(tr => (tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/g) || []).map(c => ({ t: texto(c), th: /^<th/.test(c) || /<b>/.test(c), n: /class="n"/.test(c) })));
      const n = Math.max(1, ...filas.map(f => f.length)), anchos = n === 4 ? [0.18, 0.42, 0.2, 0.2] : Array(n).fill(1 / n);
      y += 6;
      filas.forEach(f => {
        const lineas = f.map((c, k) => { doc.setFont('helvetica', c.th ? 'bold' : 'normal'); doc.setFontSize(9.5); return doc.splitTextToSize(c.t, anchos[k] * ANCHO - 8); });
        const alto = Math.max(...lineas.map(l => l.length)) * 13 + 8;
        salto(alto);
        let x = M;
        // Fila con menos celdas (como «Total recibido»): la última celda va en la última columna
        if (f.length < n) { const ult = f.pop(); while (f.length < n - 1) f.push({ t: '' }); f.push(ult); lineas.splice(0, lineas.length, ...f.map((c, k) => doc.splitTextToSize(c.t, anchos[k] * ANCHO - 8))); }
        f.forEach((c, k) => {
          doc.setFont('helvetica', c.th ? 'bold' : 'normal'); doc.setFontSize(9.5); doc.setTextColor(34);
          const w = anchos[k] * ANCHO;
          lineas[k].forEach((l, j) => doc.text(l, c.n ? x + w - 4 : x + 4, y + 13 + j * 13, c.n ? { align: 'right' } : undefined));
          x += w;
        });
        y += alto; doc.setDrawColor(220); doc.line(M, y, W - M, y);
      });
      y += 6;
    }
  });
  if (recibo) dibujarRecibo(recibo);
  return new Uint8Array(doc.output('arraybuffer'));
}
