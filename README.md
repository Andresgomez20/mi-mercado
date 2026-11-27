# Mi mercado quincenal

App personal para planear el menú de 15 días y la lista de mercado en D1, ajustada a un presupuesto.

- **Precios reales:** `data/d1.json` es el catálogo de comida de la web de D1 (d1.com.co): marca, presentación, precio y, si hay, precio antes del descuento. Lo actualiza todos los días la acción `.github/workflows/precios-d1.yml`, o a mano con `node scripts/precios-d1.mjs`.
- **Marcas:** por defecto elige, para cada ingrediente, la marca y el tamaño que salen más baratos para la cantidad que necesitas. En la pestaña Marcas puedes fijar la tuya.
- **En la tienda:** si el precio es otro, lo corriges en la lista y queda como "precio de tienda".
- Tus ajustes y correcciones se guardan en el navegador (no se suben a ningún lado).

Probar en local: `python3 -m http.server 8795` y abrir http://localhost:8795 (como archivo suelto no carga los precios).
