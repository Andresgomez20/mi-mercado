# Mi mercado

App personal para planear el menú (de 1 a 31 días) y la lista de mercado, ajustada a un presupuesto, con precios de D1 o de Carulla y comparación entre las dos.

- **Precios reales:** `data/d1.json` es el catálogo de comida de la web de D1 (d1.com.co): marca, presentación, precio y, si hay, precio antes del descuento. Lo actualiza todos los días la acción `.github/workflows/precios-d1.yml`, o a mano con `node scripts/precios-d1.mjs`.
- **Recetas:** 189; las de siempre están en `index.html` y las demás (con sus ingredientes) en `recetas-extra.js`.
- **Aseo:** lista opcional (ropa, pisos, baño, cocina, personal) con `data/d1-aseo.json`, que baja el mismo script de D1.
- **Marcas:** por defecto elige, para cada ingrediente, la marca y el tamaño que salen más baratos para la cantidad que necesitas. En la pestaña Marcas puedes fijar la tuya.
- **En la tienda:** si el precio es otro, lo corriges en la lista y queda como "precio de tienda".
- **Carulla:** `data/carulla.json` sale de los datos para buscadores (schema.org) de sus páginas de producto, que su robots.txt permite leer. Lo actualiza `.github/workflows/precios-carulla.yml` los lunes y jueves, o a mano con `node scripts/precios-carulla.mjs` (tarda cerca de una hora porque va despacio).
- Tus ajustes y correcciones se guardan en el navegador (no se suben a ningún lado).

Probar en local: `python3 -m http.server 8795` y abrir http://localhost:8795 (como archivo suelto no carga los precios).
