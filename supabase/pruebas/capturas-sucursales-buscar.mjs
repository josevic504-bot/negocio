export default async function ({ app, ok, shot }) {
  await app.evaluate(() => { cerrarHojas(); }); await app.setViewportSize({ width: 390, height: 520 }); // como con el teclado abierto
  await app.evaluate(() => ACC.sucEnviar()); await app.waitForTimeout(1200);
  ok('el botón de escanear está a la derecha del buscador', await app.evaluate(() => { const i = document.getElementById('se-q'), b = PILA[PILA.length - 1].el.querySelector('[data-se="scan"]'); const a = i.getBoundingClientRect(), c = b.getBoundingClientRect(); return Math.abs(a.top - c.top) < 8 && c.left > a.right - 2; }));
  await app.evaluate(() => { const i = document.getElementById('se-q'); i.focus(); i.value = 'a'; i.dispatchEvent(new Event('input')); }); await app.waitForTimeout(900);
  ok('al escribir, los resultados se ven (no quedan abajo)', await app.evaluate(() => { const r = PILA[PILA.length - 1].el.querySelector('[data-se="add"]'); if (!r) return false; const b = r.getBoundingClientRect(); return b.bottom < innerHeight && b.top > 0; }));
  await shot(app, 'b1-enviar-buscando');
  await app.evaluate(() => { cerrarHojas(); S.f.sucT = 'loc'; ir('sucursales'); }); await app.waitForTimeout(1500);
  await app.evaluate(() => { const b = document.querySelector('[data-a="sucCarga"]'); if (b) b.click(); }); await app.waitForTimeout(1500);
  await app.evaluate(() => { const i = document.getElementById('sc-q'); i.focus(); i.value = 'a'; i.dispatchEvent(new Event('input')); }); await app.waitForTimeout(900);
  ok('en la carga inicial también', await app.evaluate(() => { const r = PILA[PILA.length - 1].el.querySelector('[data-sc="add"]'); if (!r) return false; const b = r.getBoundingClientRect(); return b.bottom < innerHeight && b.top > 0; }));
  await shot(app, 'b2-carga-buscando');
  await app.setViewportSize({ width: 390, height: 844 });
}
