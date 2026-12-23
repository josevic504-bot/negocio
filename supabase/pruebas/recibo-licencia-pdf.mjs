// Recibo de la licencia en el PDF del contrato. node recibo-licencia-pdf.mjs <carpeta con node_modules/jspdf>
import { createRequire } from 'node:module'; import { htmlAPdf } from '../functions/api/pdf.js';
const { jsPDF } = createRequire(process.argv[2] + '/package.json')('jspdf');
const fila = (c, m) => `<tr><td>23 dic 2026</td><td>${c}</td><td>Efectivo</td><td class="n">${m}</td></tr>`;
const doc = filas => `<html><body><div class="cdoc"><h1>Contrato</h1><p>Texto</p><div class="cdoc-rec"><div class="lr-h"><div class="lr-e pend">Saldo pendiente</div></div><h2>Recibo de pago</h2><div class="lr-tot"><small>Total recibido</small><b>L 2,000.00</b><i>DOS MIL LEMPIRAS</i></div><div class="lr-d"><div><small>Negocio</small><b>Prueba</b></div></div><table><thead><tr><th>Fecha</th><th>Concepto</th><th>Forma</th><th class="n">Monto</th></tr></thead><tbody>${filas}</tbody><tfoot><tr class="sal"><td colspan="3">Saldo pendiente</td><td class="n">L 1,000.00</td></tr></tfoot></table><small class="cdoc-pie">Pie</small></div></div></body></html>`;
let mal = 0; const ok = (n, c) => { console.log((c ? '✓ ' : '✗ ') + n); if (!c) mal++; };
const pag = b => (Buffer.from(b).toString('latin1').match(/\/Type \/Page\b/g) || []).length;
const a = htmlAPdf(jsPDF, doc(fila('Pago', 'L 2,000.00'))), b = htmlAPdf(jsPDF, doc(fila('Pago', 'L 100.00').repeat(60)));
ok('un pago: una hoja', pag(a) === 1); ok('muchos pagos: pasa a más hojas', pag(b) >= 2);
ok('lleva el sello y el saldo', /Molina/.test(Buffer.from(a).toString('latin1')) && /Saldo pendiente/.test(Buffer.from(a).toString('latin1')));
process.exit(mal ? 1 : 0);
