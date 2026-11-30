// Prueba de la copia de respaldo del servidor (función api, index.ts).
// Simula GitHub (bien, caído, lento, con error 500 y con código roto) y la tabla ServidorCopia, sin tocar Supabase real.
// Correr desde la raíz del repositorio (rama supabase):
//   deno run -A supabase/pruebas/servidor-copia.ts [ruta-a-Codigo.gs]
// Si no se da la ruta, usa el Codigo.gs de la raíz.

const RAIZ = new URL('../../', import.meta.url);
const CODIGO = await Deno.readTextFile(Deno.args[0] || new URL('Codigo.gs', RAIZ));
const MOTOR = await Deno.readTextFile(new URL('supabase/functions/api/servidor.js', RAIZ));
const INDEX = new URL('supabase/functions/api/index.ts', RAIZ).href;

Deno.env.set('SUPABASE_URL', 'http://sb.prueba');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'clave-de-prueba');
Deno.env.set('CODIGO_URL', 'http://gh.prueba/Codigo.gs');
Deno.env.set('MOTOR_URL', 'http://gh.prueba/servidor.js');

// ---- GitHub y la tabla simulados ----
type Modo = 'bien' | 'caido' | 'lento' | 'error500' | 'roto';
const gh = { modo: 'bien' as Modo, codigo: CODIGO, motor: MOTOR, pedidos: 0 };
const tabla = new Map<string, { nombre: string; src: string; huella: string; actualizado?: string }>();
let escrituras = 0;
const espera = (ms: number, signal?: AbortSignal | null) => new Promise<void>((ok, mal) => {
  const t = setTimeout(ok, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); mal(new DOMException('Tiempo agotado', 'TimeoutError')); });
});
globalThis.fetch = async (entrada: string | URL | Request, init?: RequestInit) => {
  const url = new URL(typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url);
  if (url.host === 'gh.prueba') {
    gh.pedidos++;
    if (gh.modo === 'caido') throw new TypeError('error sending request: dns error');
    if (gh.modo === 'lento') await espera(10000, init?.signal);
    if (gh.modo === 'error500') return new Response('Internal Server Error', { status: 500 });
    const motor = url.pathname.endsWith('servidor.js');
    if (gh.modo === 'roto' && !motor) return new Response('function route_( {  // código a medias', { status: 200 });
    return new Response(motor ? gh.motor : gh.codigo, { status: 200 });
  }
  if (url.host === 'sb.prueba' && url.pathname === '/rest/v1/ServidorCopia') {
    if ((init?.method || 'GET') === 'GET') {
      const campos = (url.searchParams.get('select') || '').split(',');
      return Response.json([...tabla.values()].map(f => Object.fromEntries(campos.map(c => [c, (f as any)[c]]))));
    }
    escrituras++;
    for (const f of JSON.parse(String(init?.body))) tabla.set(f.nombre, f);
    return new Response(null, { status: 201 });
  }
  return Response.json([]);
};

// ---- Cada «arranque en frío» es una copia nueva del módulo ----
let n = 0;
async function arrancar() {
  let atender: ((r: Request) => Promise<Response>) | null = null;
  (Deno as any).serve = (h: any) => { atender = h; return { finished: Promise.resolve() }; };
  await import(INDEX + '?arranque=' + (++n));
  if (!atender) throw new Error('index.ts no registró Deno.serve');
  return async () => {
    const t0 = Date.now();
    const r = await (atender as any)(new Request('http://api/', { method: 'GET' }));
    return { ...(await r.json()), ms: Date.now() - t0 };
  };
}
const dormir = (ms: number) => new Promise(r => setTimeout(r, ms));

let pasan = 0, fallan = 0;
function ver(nombre: string, ok: boolean, detalle = '') {
  if (ok) pasan++; else fallan++;
  console.log((ok ? '  ✔ ' : '  ✘ ') + nombre + (detalle ? '  · ' + detalle : ''));
}
const versionDe = (src: string) => (/const VERSION = '([^']+)'/.exec(src) || [])[1];
const V = versionDe(CODIGO);

console.log('1. Primer arranque, GitHub bien, sin copia');
gh.modo = 'bien';
let pedir = await arrancar();
let r = await pedir();
ver('responde normal', r.ok === true && r.version === V && r.copia === false, JSON.stringify(r));
await dormir(100);
ver('guardó la copia (motor y Codigo.gs)', tabla.size === 2 && tabla.get('codigo')?.src === CODIGO && tabla.get('motor')?.src === MOTOR, 'escrituras=' + escrituras);

console.log('2. Otro arranque con el mismo código');
const antes = escrituras;
pedir = await arrancar(); r = await pedir(); await dormir(100);
ver('responde normal', r.ok === true && r.copia === false);
ver('no vuelve a escribir la copia', escrituras === antes, 'escrituras=' + escrituras);

console.log('3. Arranque con GitHub caído');
gh.modo = 'caido';
pedir = await arrancar(); r = await pedir();
ver('arranca con la copia', r.ok === true && r.version === V && r.copia === true, JSON.stringify(r));

console.log('4. Arranque con GitHub respondiendo error 500');
gh.modo = 'error500';
pedir = await arrancar(); r = await pedir();
ver('arranca con la copia', r.ok === true && r.copia === true);

console.log('5. Arranque con GitHub lento (10 s)');
gh.modo = 'lento';
pedir = await arrancar(); r = await pedir();
ver('no espera más de 5 s y usa la copia', r.ok === true && r.copia === true && r.ms < 6500, r.ms + ' ms');

console.log('6. Arranque con un Codigo.gs roto en GitHub');
gh.modo = 'roto';
pedir = await arrancar(); r = await pedir();
ver('arranca con la copia buena', r.ok === true && r.copia === true && r.version === V);
const copiaIntacta = tabla.get('codigo')?.src === CODIGO;
ver('la copia no se ensucia con el código roto', copiaIntacta);

console.log('7. Servidor ya andando: GitHub se cae al refrescar (cada 5 min)');
gh.modo = 'bien';
pedir = await arrancar(); await pedir();
const ahora = Date.now; Date.now = () => ahora() + 6 * 60000;   // pasan 6 minutos
gh.modo = 'lento';
r = await pedir();
ver('responde de una vez con la versión que ya tenía', r.ok === true && r.copia === false && r.ms < 1000, r.ms + ' ms');
await dormir(5500);
r = await pedir();
ver('sigue respondiendo bien después del fallo', r.ok === true && r.version === V);

console.log('8. Servidor andando: se publica una versión nueva');
gh.modo = 'bien';
const NUEVA = CODIGO.replace(/const VERSION = '[^']+'/, "const VERSION = '9.9.99'");
gh.codigo = NUEVA;
Date.now = () => ahora() + 12 * 60000;
await pedir();              // dispara el refresco por detrás
await dormir(300);
r = await pedir();
ver('toma la versión nueva', r.version === '9.9.99' && r.copia === false, r.version);
await dormir(100);
ver('la copia queda con la versión nueva', versionDe(tabla.get('codigo')?.src || '') === '9.9.99');
Date.now = ahora;

console.log('9. Arranque con GitHub caído y sin copia');
tabla.clear(); gh.modo = 'caido';
pedir = await arrancar(); r = await pedir();
ver('responde el error de siempre (no se cuelga)', r.ok === false && /servidor tuvo un problema/.test(r.error || ''), r.error);
gh.modo = 'bien';
r = await pedir();
ver('al volver GitHub, arranca solo', r.ok === true && r.copia === false);

console.log(`\n${pasan} pasan · ${fallan} fallan`);
if (fallan) Deno.exit(1);
