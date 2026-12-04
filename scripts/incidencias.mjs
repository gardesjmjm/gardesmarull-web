#!/usr/bin/env node
// Mapa de incidencias (gardesmarull.com.ar/incidencias/): baja los lotes del Google My Maps
// y los guarda en contenido/raiz/incidencias/lotes.json.
//   node scripts/incidencias.mjs                 → actualiza lotes.json (si Google falla, deja el que está)
//   node scripts/incidencias.mjs --comparar X    → sale con código 10 si los lotes de Google difieren de los de X
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MID = '1OLzL_rqlHUcpuGHa1JOBmikQhv3SfSM';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARCHIVO = path.join(RAIZ, 'contenido', 'raiz', 'incidencias', 'lotes.json');

const entidades = (t) =>
  t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');

function parsear(kml) {
  const lotes = [];
  for (const [, pm] of kml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/g)) {
    const nombre = entidades(pm.match(/<name>([\s\S]*?)<\/name>/)?.[1] ?? '').trim();
    const m = nombre.match(/^\s*(\d+)/);
    if (!m) continue;
    let mejor = [];
    for (const [, c] of pm.matchAll(/<coordinates>([\s\S]*?)<\/coordinates>/g)) {
      const pts = c.trim().split(/\s+/).map((t) => t.split(',').map(Number)).filter((p) => p.length >= 2 && p.every((n) => Number.isFinite(n)))
        .map(([x, y]) => [+x.toFixed(7), +y.toFixed(7)]);
      if (pts.length > mejor.length) mejor = pts;
    }
    if (!mejor.length) continue;
    const l = { n: nombre, v: +m[1], f: /triple/i.test(nombre) ? 3 : /doble/i.test(nombre) ? 2 : 1, d: null };
    const d = nombre.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (d) {
      const a = +d[3] < 100 ? 2000 + +d[3] : +d[3];
      l.d = `${a}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}`;
    }
    if (mejor.length > 1) {
      const v = mejor.slice();
      if (v[0][0] === v.at(-1)[0] && v[0][1] === v.at(-1)[1]) v.pop();
      l.x = +(v.reduce((s, p) => s + p[0], 0) / v.length).toFixed(7);
      l.y = +(v.reduce((s, p) => s + p[1], 0) / v.length).toFixed(7);
      l.poly = mejor;
    } else {
      [l.x, l.y] = mejor[0];
    }
    lotes.push(l);
  }
  return lotes;
}

const clave = (lotes) => JSON.stringify(lotes.map((l) => [l.n, l.x.toFixed(5), l.y.toFixed(5)]).sort());

async function bajar() {
  const r = await fetch(`https://www.google.com/maps/d/kml?mid=${MID}&forcekml=1`, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`Google respondió ${r.status}`);
  const lotes = parsear(await r.text());
  if (!lotes.length) throw new Error('El mapa no tiene lotes con valor');
  return lotes;
}

const leer = async (p) => JSON.parse(await readFile(p, 'utf8'));
const i = process.argv.indexOf('--comparar');

if (i > 0) {
  const lotes = await bajar();
  let antes = [];
  try { antes = (await leer(process.argv[i + 1])).lotes; } catch { /* nada publicado todavía */ }
  const cambio = clave(lotes) !== clave(antes);
  console.log(cambio ? `Hay cambios: ${antes.length} → ${lotes.length} lotes.` : `Sin cambios (${lotes.length} lotes).`);
  process.exit(cambio ? 10 : 0);
}

const actual = await leer(ARCHIVO).catch(() => ({ lotes: [] }));
try {
  const lotes = await bajar();
  if (lotes.length < actual.lotes.length * 0.9) throw new Error(`Google devolvió ${lotes.length} lotes y había ${actual.lotes.length}; no lo uso por las dudas`);
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date());
  await writeFile(ARCHIVO, JSON.stringify({ actualizado: hoy, lotes }) + '\n');
  console.log(`✔ Incidencias: ${lotes.length} lotes desde Google My Maps.`);
} catch (e) {
  console.warn(`• Incidencias: no pude leer el mapa de Google (${e.message}); quedan los ${actual.lotes.length} lotes guardados.`);
}
