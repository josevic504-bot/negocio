// Panel Molina › Uso de Supabase › Fotos (ene-2027). Lee los registros de Supabase (solo lectura, permiso LOGS_TOKEN) y guarda el resumen
// del día en UsoFotos: MB con y sin caché, bajadas y fotos distintas por teléfono, y por negocio. La llama pg_cron 4 veces al día.
// No recibe datos ni devuelve nada privado; si la llaman de más, no vuelve a leer hasta pasados 10 minutos.
const URL_SB = Deno.env.get('SUPABASE_URL')!, CLAVE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, TOKEN = Deno.env.get('LOGS_TOKEN') || '';
const REF = new URL(URL_SB).hostname.split('.')[0], HN = 6 * 3600e3;
async function rpc(p: unknown) {
  const r = await fetch(`${URL_SB}/rest/v1/rpc/uso_fotos_guardar`, { method: 'POST', headers: { apikey: CLAVE, Authorization: 'Bearer ' + CLAVE, 'Content-Type': 'application/json' }, body: JSON.stringify({ p }) });
  if (!r.ok) throw new Error('base ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}
async function registros(sql: string, ini: Date, fin: Date) {
  const q = new URLSearchParams({ sql, iso_timestamp_start: ini.toISOString(), iso_timestamp_end: fin.toISOString() });
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/analytics/endpoints/logs?${q}`, { headers: { Authorization: 'Bearer ' + TOKEN }, signal: AbortSignal.timeout(50000) });
  const t = await r.text(); let j: any = {}; try { j = JSON.parse(t); } catch (_e) { /* abajo */ }
  if (!r.ok || j.error || !Array.isArray(j.result)) throw new Error(r.status === 401 || r.status === 403 ? 'permiso' : 'registros ' + r.status + ' ' + t.slice(0, 160));
  return j.result;
}
const A = (k: string) => `log_attributes['${k}']`, RUTA = A('request.path'), UA = A('request.headers.user_agent');
const CACHE = `${A('response.headers.cf_cache_status')} in ('HIT','STALE','REVALIDATED','UPDATING')`, PESO = `toFloat64OrZero(${A('response.headers.content_length')})`;
const DE = `from logs where source='edge_logs' and ${RUTA} like '/storage/v1/object/public/archivos/%'`, SUMAS = `count(*) as n, sumIf(${PESO}, ${CACHE}) as bc, sumIf(${PESO}, not (${CACHE})) as bs`;
Deno.serve(async () => {
  const resp = (o: unknown) => Response.json(o);
  try {
    // El día de Honduras (la vuelta de las 12:25 a. m. cierra el día anterior)
    const dia = new Date(Date.now() - HN - 3600e3).toISOString().slice(0, 10), ini = new Date(Date.parse(dia + 'T00:00:00Z') + HN), fin = new Date(Math.min(Date.now(), ini.getTime() + 864e5));
    const puede = await rpc({ dia, pregunta: true }); if (!puede.ok) return resp({ ok: true, nota: 'ya estaba al día' });
    if (!TOKEN) { await rpc({ dia, error: 'permiso' }); return resp({ ok: false }); }
    try {
      const tel = await registros(`select multiIf(${UA} like '%iPhone%' or ${UA} like '%iPad%','iPhone',${UA} like '%Android%','Android','Otros') as k, ${SUMAS}, uniqExact(concat(${RUTA},${A('request.headers.cf_connecting_ip')},${UA})) as u, uniqExact(concat(${A('request.headers.cf_connecting_ip')},${UA})) as eq ${DE} group by k`, ini, fin);
      const neg = await registros(`select splitByChar('/', ${RUTA})[7] as k, ${SUMAS} ${DE} group by k order by bc + bs desc limit 200`, ini, fin);
      const fila = (t: string) => (x: any) => ({ t, k: String(x.k || '').slice(0, 40), n: +x.n || 0, u: +x.u || 0, eq: +x.eq || 0, bc: Math.round(+x.bc || 0), bs: Math.round(+x.bs || 0) });
      await rpc({ dia, filas: [...tel.map(fila('t')), ...neg.map(fila('n'))] });
      return resp({ ok: true });
    } catch (e) { console.log('uso-fotos', String(e)); await rpc({ dia, error: String((e as Error).message).slice(0, 120) }); return resp({ ok: false }); }
  } catch (e) { console.log('uso-fotos', String(e)); return resp({ ok: false }); }
});
