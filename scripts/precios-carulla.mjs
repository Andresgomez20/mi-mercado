// Descarga precios de Carulla (carulla.com) para los ingredientes de la app.
// Cómo: lee el sitemap público de productos, se queda con los que tienen nombre de ingrediente,
// y de cada página de producto lee los datos estructurados para buscadores (schema.org Product):
// nombre, marca, precio y existencias. El robots.txt de Carulla permite estas páginas
// (solo prohíbe /api/, /s? y similares, que no se usan). Va despacio: una página a la vez con pausa.
// Uso: node scripts/precios-carulla.mjs [--solo-contar]  → escribe data/carulla.json
import { writeFile, mkdir } from "node:fs/promises";

const UA = "Mozilla/5.0 (mi-mercado personal; precios para uso propio)";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PAUSA = 700; // ms entre páginas

// Palabras del nombre del producto (en la URL) que corresponden a ingredientes de las recetas.
const KEYS = ["arroz","lenteja","frijol","garbanzo","spaghetti","espagueti","espaguetis","pasta-larga","avena-en-hojuelas","avena-hojuelas","avena-tradicional","cafe-molido","cafe-tostado","atun","arveja","salsa-de-tomate","huevo","huevos","leche-entera","quesito","queso-campesino","cuajada","queso-mozzarella","margarina","esparcible","muslo","contramuslo","pechuga","carne-molida","molida","sudar","posta","costilla","cerdo","pan-tajado","pan-perro","pan-hamburguesa","papa","platano","cebolla","tomate-chonto","tomate","zanahoria","pimenton","cilantro","limon","aguacate","banano","lechuga","aceite-vegetal","aceite-de-soya","aceite-soya","aceite-de-girasol","aceite-girasol","aceite-de-canola","aceite-canola","sal-refinada","sal-de-cocina","ajo","caldo","comino","arepa-blanca","arepas-blancas","arepa-paisa","arepa-de-chocolo","arepa-chocolo","arepa-tela","arepa-de-maiz-blanco","chorizo-antioqueno","chorizo-santarrosano","chorizo-campesino","chorizo-tradicional","chorizo-de-cerdo","chicharron","pezuna","chocolate-de-mesa","chocolate-corona","chocolate-luker","chocolate-sol","chocolate-tradicional","chocolate-cruz","panela","salchicha-tradicional","salchicha-ranchera","salchicha-campesina","salchicha-manguera","salchicha-de-cerdo","basa","tilapia","milanesa","menudencia","jamon-de-cerdo","jamon-sanduche","jamon-sandwich","jamon-tradicional","papas-a-la-francesa","papa-francesa","empanada","champinon","crema-de-leche","mayonesa","ahuyama","mazorca","yogur-griego","yogurt-griego","granola","galletas-saltin","galleta-saltin","galletas-saltinas","galletas-de-soda","galleta-de-soda","galletas-oreo","galleta-oreo","galleta-muuu","galletas-ducales","galleta-ducales","miel","mermelada","crema-de-mani","mantequilla-de-mani","nucita","arequipe","pancake","hojuela","maiz-tierno","fresa","espinaca","canela","tortilla","tortillas","wrap","wraps","hojuelas-de-maiz","corn-flakes","cereal-corn-flakes","nucita","nutella","pan-para-perro","menudencias","higado","mollejas","tocino","pierna-de-cerdo","contramuslo-de-pollo","muslo-de-pollo","pechuga-de-pollo","costilla-de-res","posta-de-res","harina-de-maiz","harina-de-trigo","harina","azucar","fideo","fideos","concha","penne","fusilli","macarron","pasta","lasagna","maiz-pira","miga-de-pan","apanador","salsa-de-soya","salsa-soya","salsa-bbq","mostaza","vinagre","oregano","color","bocadillo","leche-condensada","uvas-pasas","pasas","mani","pan-arabe","mogolla","queso-crema","queso-parmesano","queso-doble-crema","queso-doblecrema","kumis","yogurt","yogur","mezcla-de-verduras","brocoli","nuggets","deditos","mortadela","salchichon","morcilla","sardinas","sardina","pepino","manzana","naranja","mango","papaya","pina","mora","apio","carne-para-asar","punta-de-anca"];
const NO = /(perro-|gato-|mascota|shampoo|jabon|crema-dental|desodorante|bebe-|panal|detergente|limpiador|ambientador|vela|labial|maquillaje|vino|cerveza|ron-|aguardiente|whisky|vodka|tequila|helado|gomita|chupeta|snack|chips|pasabocas)/;

async function get(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/xml" }, redirect: "follow" });
      if (r.ok) return await r.text();
      if (r.status === 404) return null;
      console.log(`  ${r.status} ${url}`);
    } catch (e) { console.log("  error de red, reintento"); }
    await sleep(3000 * (i + 1));
  }
  return null;
}
const locs = xml => [...(xml || "").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);

function parseSize(name) {
  const s = name.replace(/(\d)\.(\d{3})\b/g, "$1$2").replace(",", ".");
  const m = s.match(/(\d+(?:\.\d+)?)\s*(kg|kilo|kilos|grs?|gr|g|gramos|ml|mililitros|cc|l|lt|lts|litros?|und|unds|unidades|un)\b(?!.*\d+(?:\.\d+)?\s*(kg|grs?|g|ml|cc|l|lt|und)\b)/i);
  if (!m) { if (/\bunidad\b/i.test(s)) return { size: 1, unit: "und" }; return null; }
  const n = parseFloat(m[1]), u = m[2].toLowerCase();
  if (/^k/.test(u)) return { size: n * 1000, unit: "g" };
  if (/^g/.test(u)) return { size: n, unit: "g" };
  if (u === "ml" || u === "cc" || /^mili/.test(u)) return { size: n, unit: "ml" };
  if (/^l/.test(u)) return { size: n * 1000, unit: "ml" };
  return { size: n, unit: "und" };
}
function product(html, url) {
  let prod = null, crumbs = [];
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try { const d = JSON.parse(m[1]);
      if (d["@type"] === "Product") prod = d;
      if (d["@type"] === "BreadcrumbList") crumbs = (d.itemListElement || []).map(x => x.name);
    } catch {}
  }
  if (!prod) return null;
  const offer = [].concat(prod.offers || [])[0] || {};
  const price = Number(offer.price || offer.lowPrice || 0); if (!price) return null;
  const lp = html.match(/"listPrice"\s*:\s*(\d+(?:\.\d+)?)/); const list = lp ? Number(lp[1]) : null;
  // Carnes, pollo, pescado, frutas y verduras sin tamaño en el nombre: Carulla los vende por kilo (el precio es el del kilo).
  const fresh = /pollo|carne|pescad|fruta|verdura/i.test(crumbs[0] || "");
  const sz = parseSize(prod.name) || (fresh ? { size: 1000, unit: "g", weight: true } : null);
  return {
    id: String(prod.sku), n: prod.name.replace(/\s+/g, " ").trim(), brand: (prod.brand && prod.brand.name || "").toUpperCase(),
    cat: crumbs[0] || "", sub: crumbs.slice(1, -1).join(" / ") || prod.category || "",
    size: sz?.size ?? null, unit: sz?.unit ?? null, ...(sz?.weight ? { weight: true } : {}), price, list: list && list > price ? list : null, promo: [],
    avail: /InStock/i.test(offer.availability || ""), url,
  };
}

const onlyCount = process.argv.includes("--solo-contar");
const index = await get("https://www.carulla.com/sitemap/sitemap.xml");
const maps = locs(index).filter(u => /\/sitemap\/product-\d+\.xml$/.test(u));
console.log(`${maps.length} sitemaps de productos`);
const urls = new Set();
for (const m of maps) {
  for (const u of locs(await get(m))) {
    const slug = u.replace("https://www.carulla.com/", "").replace(/\/p$/, "").toLowerCase();
    const words = slug.split("-");
    if (NO.test(slug)) continue;
    // el nombre del producto empieza por el ingrediente ("arroz-diana-...", "queso-campesino-...")
    if (KEYS.some(k => slug.startsWith(k + "-"))) urls.add(u);
  }
  await sleep(250);
}
console.log(`${urls.size} productos que pueden servir`);
if (onlyCount) {
  const per = {}; for (const u of urls) { const slug = u.replace("https://www.carulla.com/", ""); const k = KEYS.filter(k => slug.startsWith(k + "-")).sort((a,b)=>b.length-a.length)[0]; per[k] = (per[k]||0)+1; }
  console.log(Object.entries(per).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+" "+v).join(" | "));
  process.exit(0);
}

const items = []; let i = 0;
for (const u of urls) {
  i++; const html = await get(u);
  const p = html && product(html, u); if (p) items.push(p);
  if (i % 100 === 0) console.log(`  ${i}/${urls.size} leídos, ${items.length} con precio`);
  await sleep(PAUSA);
}
await mkdir(new URL("../data/", import.meta.url), { recursive: true });
await writeFile(new URL("../data/carulla.json", import.meta.url), JSON.stringify({ store: "Carulla", source: "carulla.com", updated: new Date().toISOString(), items }));
console.log(`Listo: ${items.length} productos de Carulla, ${items.filter(x => x.list).length} con descuento, ${items.filter(x => !x.size).length} sin tamaño leído`);
