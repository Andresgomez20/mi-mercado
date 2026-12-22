// Descarga precios de supermercados con tienda VTEX y catálogo público: Euro, Jumbo y Olímpica.
// Uso: node scripts/precios-vtex.mjs euro|jumbo|olimpica   → escribe data/<tienda>.json
// Respeta el robots.txt de cada sitio: Euro y Jumbo no prohíben /api/, así que se leen por categorías;
// Olímpica prohíbe direcciones con "&" o "%", así que solo se hacen búsquedas de una palabra sin parámetros
// (10 productos por búsqueda). Va despacio: una consulta a la vez, con pausa.
import { writeFile, mkdir } from "node:fs/promises";
import { RULES, PETS } from "./reglas.mjs";

const STORES = {
  euro:     { n: "Euro",     host: "www.eurosupermercados.com.co", dept: 1,       keep: /abarrote|gran consumo|dulces|panader|pollo|carne|carnicer|l[aá]cteo|charcut|refrigerad|congelad|fruver/i },
  jumbo:    { n: "Jumbo",    host: "www.jumbocolombia.com",        dept: 2000001, keep: /l[aá]cteo|carne|pollo|pescad|fruta|verdura|charcut|dulces|despensa|panader|congelad|desayuno|granos|enlatad|salsa|aceite|arroz|harina|caf[eé]|platos preparados|pasabocas/i, drop: /vino|licor|cigarr|aseo|cuidado|belleza|mascota|beb[eé]/i },
  olimpica: { n: "Olímpica", host: "www.olimpica.com", search: true },
};
// Palabras para buscar en Olímpica (una por consulta, sin espacios ni parámetros)
const TERMS = ["arroz","lentejas","frijol","frijoles","garbanzo","espagueti","spaghetti","avena","granola","cafe","chocolate","panela","atun","arveja","maiz","salsa","mayonesa","huevos","leche","quesito","cuajada","mozzarella","yogurt","margarina","mantequilla","arequipe","pollo","pechuga","muslo","contramuslo","milanesa","menudencias","molida","posta","costilla","cerdo","chicharron","pezuna","chorizo","salchicha","jamon","tocineta","basa","tilapia","pan","tostadas","tortillas","arepa","arepas","empanadas","galletas","saltinas","miel","mermelada","papa","criolla","platano","cebolla","tomate","zanahoria","pimenton","cilantro","limon","aguacate","banano","lechuga","fresa","espinaca","champinones","ahuyama","mazorca","ajo","aceite","sal","caldo","comino","canela","pancakes","hojuelas","crema","harina","azucar","fideos","penne","lasagna","apanador","soya","bbq","mostaza","vinagre","oregano","color","bocadillo","condensada","pasas","mani","mogolla","parmesano","kumis","brocoli","nuggets","deditos","mortadela","salchichon","morcilla","sardinas","pepino","manzana","naranja","mango","papaya","pina","mora","apio"];

const UA = "Mozilla/5.0 (mi-mercado personal; precios para uso propio)";
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJSON(url) {
  for (let i = 0; i < 6; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
      if (r.ok || r.status === 206) return { data: await r.json(), total: Number((r.headers.get("resources") || "").split("/")[1] || 0) };
      if (r.status === 404) return { data: [], total: 0 };
      console.log(`  ${r.status} ${url}`);
    } catch (e) { console.log("  error de red, reintento"); }
    await sleep(3000 * (i + 1));
  }
  throw new Error("No pude leer " + url);
}
function parseSize(name) {
  const s = name.replace(/(\d)\.(\d{3})\b/g, "$1$2").replace(",", ".").replace(/[*xX](\s?\d)/g, " $1");
  const m = s.match(/(\d+(?:\.\d+)?)\s*(kg|kilo|kilos|grs?|gr|g|gramos|ml|mililitros|cc|l|lt|lts|litros?|und|unds|unidades|un)\b(?!.*\d+(?:\.\d+)?\s*(kg|grs?|g|ml|cc|l|lt|und)\b)/i);
  if (!m) { if (/\b(unidad|und?)\s*$/i.test(s) || /\bx\s*unidad\b/i.test(s)) return { size: 1, unit: "und" }; return null; }
  const n = parseFloat(m[1]), u = m[2].toLowerCase();
  if (/^k/.test(u)) return { size: n * 1000, unit: "g" };
  if (/^g/.test(u)) return { size: n, unit: "g" };
  if (u === "ml" || u === "cc" || /^mili/.test(u)) return { size: n, unit: "ml" };
  if (/^l/.test(u)) return { size: n * 1000, unit: "ml" };
  return { size: n, unit: "und" };
}
function toItems(list, host) {
  const out = [];
  for (const p of list) for (const it of p.items || []) {
    const o = it.sellers?.[0]?.commertialOffer; if (!o || !o.Price) continue;
    const name = (it.nameComplete || p.productName).replace(/\s+/g, " ").trim();
    // Lo que se vende por peso (frutas, verduras, carnes) trae la unidad aparte: kg o lb, por "unitMultiplier".
    const mu = String(it.measurementUnit || "").toLowerCase(), mult = Number(it.unitMultiplier || 1);
    const byWeight = /^(kg|kilo|lb|libra|g|gr)$/.test(mu);
    // El precio es por una unidad de medida (1 kg o 1 lb), no por el "unitMultiplier" (Jumbo: Gouda "x 100 g" a $73.090 es el kilo).
    const sz = byWeight ? { size: /^k/.test(mu) ? 1000 : /^l/.test(mu) ? 500 : 1, unit: "g" } : parseSize(name); void mult;
    const cats = (p.categories?.[0] || "").split("/").filter(Boolean);
    out.push({ id: it.itemId, n: name, brand: (p.brand || "").toUpperCase(), cat: cats[1] || cats[0] || "", sub: cats.slice(2).join(" / "),
      size: sz?.size ?? null, unit: sz?.unit ?? null, ...(byWeight ? { weight: true } : {}), price: o.Price, list: o.ListPrice > o.Price ? o.ListPrice : null,
      promo: [...(o.Teasers || []), ...(o.DiscountHighLight || [])].map(x => x["<Name>k__BackingField"] || x.Name).filter(Boolean),
      avail: o.AvailableQuantity > 0, url: p.link || `https://${host}/${p.linkText}/p` });
  }
  return out;
}

const key = process.argv[2]; const cfg = STORES[key];
if (!cfg) { console.log("Uso: node scripts/precios-vtex.mjs " + Object.keys(STORES).join("|")); process.exit(1); }
const base = `https://${cfg.host}/api/catalog_system/pub`;
let items = [];
if (cfg.search) {
  for (const t of TERMS) { const { data } = await getJSON(`${base}/products/search/${t}`); items.push(...toItems(data, cfg.host)); await sleep(700); }
  console.log(`${TERMS.length} búsquedas`);
} else {
  const { data: tree } = await getJSON(`${base}/category/tree/2`);
  const dept = tree.find(c => c.id === cfg.dept);
  const subs = (dept?.children || []).filter(c => cfg.keep.test(c.name) && !(cfg.drop && cfg.drop.test(c.name)));
  const { data: tree3 } = await getJSON(`${base}/category/tree/3`);
  const kids = id => ((tree3.find(c => c.id === cfg.dept)?.children || []).find(c => c.id === id)?.children || []);
  async function pull(path, label) {
    let from = 0, total = Infinity;
    while (from < total && from < 2500) {
      const { data, total: t } = await getJSON(`${base}/products/search?fq=C:${path}&_from=${from}&_to=${from + 49}`);
      total = t; items.push(...toItems(data, cfg.host)); from += 50; await sleep(800);
    }
    console.log(`${label}: ${total} productos`);
    return total;
  }
  for (const c of subs) {
    const { total } = await getJSON(`${base}/products/search?fq=C:/${cfg.dept}/${c.id}/&_from=0&_to=0`); await sleep(500);
    if (total > 2500 && kids(c.id).length) { for (const k of kids(c.id)) await pull(`/${cfg.dept}/${c.id}/${k.id}/`, `${c.name} / ${k.name}`); }
    else await pull(`/${cfg.dept}/${c.id}/`, c.name);
  }
}
const seen = new Set(); items = items.filter(x => !seen.has(x.id) && seen.add(x.id));
// Solo se guardan los productos que corresponden a algún ingrediente: el archivo queda liviano para el celular.
const all = items.length;
if (process.env.TODO) await writeFile(new URL(`../data/${key}-todo.json`, import.meta.url), JSON.stringify({ items })); // para revisar reglas (no se sube)
items = items.filter(p => !PETS.test(p.n) && Object.values(RULES).some(r => r && r.mc.test(p.n) && !(r.nc && r.nc.test(p.n))));
console.log(`${items.length} de ${all} productos sirven para las recetas`);
await mkdir(new URL("../data/", import.meta.url), { recursive: true });
await writeFile(new URL(`../data/${key}.json`, import.meta.url), JSON.stringify({ store: cfg.n, source: cfg.host, updated: new Date().toISOString(), items }));
console.log(`Listo ${cfg.n}: ${items.length} productos, ${items.filter(x => x.list).length} con descuento, ${items.filter(x => !x.size).length} sin tamaño leído`);
