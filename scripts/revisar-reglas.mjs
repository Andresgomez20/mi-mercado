// Revisa qué productos de cada tienda reconoce cada ingrediente.
// Uso: node scripts/revisar-reglas.mjs carulla euro jumbo olimpica   (V=1 para ver ejemplos, ING=arroz,huevo para filtrar)
import { readFileSync, existsSync } from "node:fs";
import { RULES, PETS, CATS, GRAMS_PER_UNIT, UNIT_GRAMS } from "./reglas.mjs";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const units = Object.fromEntries([...html.matchAll(/\{id:"([a-z]+)", n:"([^"]+)", unit:"(g|ml|und)"/g)].map(m => [m[1], { n: m[2], unit: m[3] }]));
export function matches(p, id, unit) {
  const r = RULES[id]; if (!r || !p.avail || !p.size) return false;
  if (p.unit !== unit && !(unit === "und" && p.unit === "g" && GRAMS_PER_UNIT[id]) && !(unit === "g" && p.unit === "und" && UNIT_GRAMS[id])) return false;
  if (!r.mc.test(p.n) || (r.nc && r.nc.test(p.n)) || (r.nc2 && r.nc2.test(p.n)) || PETS.test(p.n)) return false;
  if (r.cat && !CATS[r.cat].test(p.cat + " " + p.sub)) return false;
  return true;
}
const only = process.env.ING ? process.env.ING.split(",") : null;
for (const st of process.argv.slice(2)) {
  const f = new URL(`../data/${st}.json`, import.meta.url); if (!existsSync(f)) { console.log("sin datos:", st); continue; }
  const d = JSON.parse(readFileSync(f, "utf8")); const miss = []; let ok = 0;
  console.log(`\n######## ${st} (${d.items.length} productos)`);
  for (const [id, u] of Object.entries(units)) {
    if (only && !only.includes(id)) continue;
    const list = d.items.filter(p => matches(p, id, u.unit)).sort((a, b) => a.price / a.size - b.price / b.size);
    if (!list.length) { miss.push(id); continue; } ok++;
    if (process.env.V) console.log(`${id} (${list.length}): ` + list.slice(0, 3).map(p => `${p.n} ${p.size}${p.unit} $${p.price}`).join(" | "));
  }
  console.log(`${ok} ingredientes encontrados · FALTAN (${miss.length}): ${miss.join(", ")}`);
}
