// Saldo inicial en el navegador (PASO10=./capturas-sucursales-saldo.mjs)
export default async function ({ app, kev, ok, shot }) {
  await app.evaluate(() => { cerrarHojas(); S.f.sucT = 'loc'; ir('sucursales'); }); await app.waitForTimeout(1500);
  ok('Locales trae «Saldo inicial»', await app.evaluate(() => !!document.querySelector('[data-a="sucSaldoIni"]')));
  await app.evaluate(() => document.querySelector('[data-a="sucSaldoIni"]').click()); await app.waitForTimeout(1200);
  await app.evaluate(() => { document.getElementById('si-m').value = '5000'; });
  await shot(app, 's1-saldo-inicial');
  await app.evaluate(() => { const b = [...PILA[PILA.length - 1].el.querySelectorAll('button')].find(x => x.textContent.includes('Guardar saldo inicial')); b.click(); }); await app.waitForTimeout(1500);
  await app.evaluate(() => { S.f.sucT = 'res'; R.sucursales(); }); await app.waitForTimeout(1500);
  ok('la principal ve el saldo inicial en la cuenta de la sucursal', await app.evaluate(() => /Saldo inicial/.test(document.getElementById('main').textContent)));
  await shot(app, 's2-principal-cuenta');
  await kev.evaluate(() => { cerrarHojas(); ir('sucursales'); }); await kev.waitForTimeout(1800);
  ok('la sucursal lo ve en sus movimientos', await kev.evaluate(() => /Saldo inicial/.test(document.getElementById('main').textContent)));
  await shot(kev, 's3-sucursal-debe');
}
