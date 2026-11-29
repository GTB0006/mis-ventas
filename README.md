# Mis Ventas

App para el celular para llevar las ventas de mecato: productos, ventas en efectivo o por transferencia,
gastos y el balance del día, la semana y el mes. **Funciona sin internet** y todo se guarda **solo en el
celular**. No usa servidores ni cuentas, así que no cuesta nada.

## Instalarla en el iPhone

1. Abrir en **Safari** (no en Chrome): `https://gtb0006.github.io/mis-ventas/`
2. Tocar el botón **Compartir** (el cuadrito con la flecha hacia arriba).
3. Elegir **Agregar a pantalla de inicio** → **Agregar**.
4. Abrirla desde el ícono nuevo. Desde ahí funciona aunque no haya internet.

## Cómo se usa

- **Inventario**: los productos con su precio y cuántos hay. **Entrada de mercancía**: qué compró, cuántas
  unidades y cuánto pagó; suma al inventario, calcula el costo de cada una (promedio) y anota sola el gasto.
  Cada venta descuenta sola. Avisa lo agotado y lo que queda poco, y cuánta plata hay en mercancía.
- **Vender**: tocar los productos que lleva el cliente (cada toque suma uno), elegir **Efectivo** o
  **Transferencia** y **Registrar venta**. Si se equivoca, la ✕ en "Ventas de hoy" borra esa venta.
- **Gastos**: lo que sale de la plata de las ventas. *Compra de mercancía* (lo que compra para revender) o
  *Gasto personal* (lo que se compra para él), y si pagó en efectivo o por transferencia.
- **Resumen**: hoy, esta semana, este mes o el mes pasado. Cuánto entró, cuánto salió, cuánto le queda,
  dónde está la plata (efectivo o cuenta) y la ganancia.
- **Copia**: **Hacer copia** guarda un archivo con todo (en iCloud Drive o por WhatsApp). Con
  **Restaurar una copia** se recupera en otro celular. Conviene hacerla cada semana.

## Para el que la programa

- HTML + CSS + JavaScript sin dependencias ni compilación. Se publica tal cual con GitHub Pages.
- `logica.js`: las reglas (totales, balance, validaciones), sin pantalla. Pruebas: `npm test` (Node 18+).
- `app.js`: la pantalla. Los datos van en `localStorage` (clave `misventas.v1`).
- `sw.js`: deja la app guardada para abrir sin internet. **Al cambiar cualquier archivo, subir `VERSION`**
  para que los celulares bajen la versión nueva.
- Pendiente opcional: sincronizar con Supabase como respaldo en la nube.
