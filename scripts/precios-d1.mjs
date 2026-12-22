// Descarga el catálogo de comida de D1 (d1.com.co) con precio, marca, presentación y descuento.
// Uso: node scripts/precios-d1.mjs   → escribe data/d1.json
// Usa el catálogo público de la tienda online, despacio (una página cada 400 ms).
import { writeFile, mkdir } from "node:fs/promises";

const BASE = "https://www.d1.com.co/api/catalog_system/pub/products/search";
// Categorías de comida: Despensa, Lácteos y huevos, Pollo carne y pescado, Panadería, Carnes frías, Frutas y verduras
const CATS = { 1: "Despensa", 2: "Lácteos y huevos", 4: "Pollo, carne y pescado", 5: "Panadería", 8: "Carnes frías", 9: "Frutas y verduras" };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function page(cat, from) {
  const url = `${BASE}?fq=C:/${cat}/&_from=${from}&_to=${from + 49}`;
  for (let tryN = 0; tryN < 6; tryN++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (mi-mercado personal)", Accept: "application/json" } });
      if (r.ok || r.status === 206) {
        const total = Number((r.headers.get("resources") || "").split("/")[1] || 0);
        return { list: await r.json(), total };
      }
      console.log(`  ${r.status} en ${url}, reintento`);
    } catch (e) { console.log(`  error de red, reintento`); }
    await sleep(3000 * (tryN + 1));
  }
  throw new Error("No pude leer " + url);
}

// "Arroz Diana 500 G" → {size:500, unit:"g"}; "Huevo AA x 30 Und" → {size:30, unit:"und"}
function parseSize(name) {
  const s = name.replace(/(\d)\.(\d{3})\b/g, "$1$2").replace(",", ".");
  let m = s.match(/(\d+(?:\.\d+)?)\s*(kg|kilo|kilos|grs?|gr|g|gramos|ml|mililitros|l|lt|lts|litros?|und|unds|unidades|un)\b(?!.*\d+(?:\.\d+)?\s*(kg|grs?|g|ml|l|lt|und)\b)/i);
  if (!m) {
    const x = s.match(/x\s?(\d+)\s*$/i); if (x) return { size: +x[1], unit: "und" };
    if (/\bunidad\b/i.test(s)) return { size: 1, unit: "und" };
    return null;
  }
  let n = parseFloat(m[1]); const u = m[2].toLowerCase();
  if (/^k/.test(u)) return { size: n * 1000, unit: "g" };
  if (/^g/.test(u)) return { size: n, unit: "g" };
  if (u === "ml" || /^mili/.test(u)) return { size: n, unit: "ml" };
  if (/^l/.test(u)) return { size: n * 1000, unit: "ml" };
  return { size: n, unit: "und" };
}
// "x 6 und" multipack: "Huevos x 30" sin unidad
function packCount(name) { const m = name.match(/\bx\s*(\d+)\b(?!\s*(g|gr|grs|ml|kg|l))/i); return m ? +m[1] : null; }

// Aseo del hogar y personal: va aparte, para la lista opcional de la app.
const ASEO = { "6/52": "Aseo y limpieza", "12/96": "Papel higiénico y pañuelos", "12/95": "Jabonería", "12/91": "Cuidado oral", "12/89": "Cuidado capilar", "12/93": "Desodorantes", "12/97": "Protección femenina" };

async function catalog(cats, file) {
  const out = [];
  for (const [cat, catName] of Object.entries(cats)) {
    let from = 0, total = Infinity;
    while (from < total && from < 2500) {
      const { list, total: t } = await page(cat, from);
      total = t;
      for (const p of list) {
        for (const it of p.items || []) {
          const o = it.sellers?.[0]?.commertialOffer; if (!o || !o.Price) continue;
          const sz = parseSize(it.nameComplete || p.productName) || (packCount(p.productName) ? { size: packCount(p.productName), unit: "und" } : null);
          out.push({
            id: it.itemId,
            n: (it.nameComplete || p.productName).replace(/\s+/g, " ").trim(),
            brand: p.brand,
            cat: catName,
            sub: (p.categories?.[0] || "").split("/").filter(Boolean).slice(1).join(" / "),
            size: sz?.size ?? null, unit: sz?.unit ?? null,
            price: o.Price, list: o.ListPrice > o.Price ? o.ListPrice : null,
            promo: [...(o.Teasers || []), ...(o.DiscountHighLight || [])].map(x => x["<Name>k__BackingField"] || x.Name).filter(Boolean),
            avail: o.AvailableQuantity > 0,
            url: p.link,
          });
        }
      }
      from += 50;
      await sleep(900);
    }
    console.log(`${catName}: ${total} productos`);
  }
  // sin duplicados
  const seen = new Set(); const items = out.filter(x => !seen.has(x.id) && seen.add(x.id));
  if (!items.length) throw new Error("Sin productos para " + file);
  await mkdir(new URL("../data/", import.meta.url), { recursive: true });
  await writeFile(new URL(`../data/${file}`, import.meta.url), JSON.stringify({ store: "D1", source: "d1.com.co", updated: new Date().toISOString(), items }));
  console.log(`Listo ${file}: ${items.length} productos, ${items.filter(x => x.list).length} con descuento, ${items.filter(x => !x.size).length} sin tamaño leído`);
}

await catalog(CATS, "d1.json");
await catalog(ASEO, "d1-aseo.json");
