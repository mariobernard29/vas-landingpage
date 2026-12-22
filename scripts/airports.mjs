// Aeropuertos del buscador de la página de cotización. Se genera a partir de los datos del CRM:
//   node scripts/airports.mjs
// Se incluyen los que tienen código IATA, los medianos y grandes, y todos los de Venezuela.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const src = new URL('../../vanguard-crm/src/data/airports.json', import.meta.url);
const all = JSON.parse(readFileSync(src, 'utf8'));
const rank = { large: 0, medium: 1 };
const rows = all
  .filter((a) => /^[A-Z0-9]{3,4}$/.test(a.i) && (a.a || a.t in rank || a.c === 'VE'))
  .map((a) => [a.i, a.a || '', a.n, a.m || '', a.c, +a.la.toFixed(3), +a.lo.toFixed(3), rank[a.t] ?? 2]);
mkdirSync(new URL('../public/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../public/data/airports.json', import.meta.url), JSON.stringify(rows));
console.log(rows.length, 'aeropuertos');
