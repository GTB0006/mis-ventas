/**
 * Mis Ventas — reglas puras (sin pantalla), para poder probarlas.
 *
 * LECCIÓN — la plata en pesos enteros:
 * en Colombia no se usan centavos en el mecato. Guardar enteros evita los errores de los decimales
 * (0.1 + 0.2 = 0.30000000000000004) que aparecerían con precios en "float".
 *
 * LECCIÓN — fechas "del día" en hora local:
 * una venta a las 9 p. m. en Colombia ya es "mañana" en hora UTC. Por eso el día se calcula con la
 * hora del celular (claveDia) y no con toISOString().
 */

export const MEDIOS = { efectivo: "Efectivo", transferencia: "Transferencia" };
export const TIPOS_GASTO = { mercancia: "Compra de mercancía", personal: "Gasto personal" };

export const datosVacios = () => ({ version: 1, productos: [], ventas: [], gastos: [] });

/** "12.500" o "12500" o "$ 12.500" → 12500. Vacío o inválido → null. */
export function leerPesos(texto) {
  const solo = String(texto ?? "").replace(/[^\d]/g, "");
  if (!solo) return null;
  const n = Number(solo);
  return Number.isSafeInteger(n) ? n : null;
}

const fmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
export const pesos = (n) => { const v = Math.round(n || 0); return `${v < 0 ? "−" : ""}$ ${fmt.format(Math.abs(v))}`; };

export function claveDia(fecha) {
  const d = new Date(fecha);
  const dos = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Rango [desde, hasta) de un periodo, en hora local. */
export function rango(periodo, hoy = new Date()) {
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  if (periodo === "hoy") return [h, new Date(h.getFullYear(), h.getMonth(), h.getDate() + 1)];
  if (periodo === "semana") {
    const lunes = new Date(h); lunes.setDate(h.getDate() - ((h.getDay() + 6) % 7));
    return [lunes, new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 7)];
  }
  if (periodo === "mes") return [new Date(h.getFullYear(), h.getMonth(), 1), new Date(h.getFullYear(), h.getMonth() + 1, 1)];
  if (periodo === "mesAnterior") return [new Date(h.getFullYear(), h.getMonth() - 1, 1), new Date(h.getFullYear(), h.getMonth(), 1)];
  throw new Error(`Periodo desconocido: ${periodo}`);
}

const dentro = ([desde, hasta]) => (x) => { const t = new Date(x.fecha); return t >= desde && t < hasta; };

export function totalCarrito(items) {
  return items.reduce((s, i) => s + i.precio * i.cantidad, 0);
}

/** Crea la venta a partir del carrito. Copia nombre, precio y costo: si después cambia el precio, la venta no cambia. */
export function nuevaVenta(carrito, medio, ahora = new Date()) {
  const items = carrito.filter((i) => i.cantidad > 0).map((i) => ({
    productoId: i.productoId, nombre: i.nombre, precio: i.precio, costo: i.costo ?? null, cantidad: i.cantidad,
  }));
  if (!items.length) throw new Error("La venta no tiene productos");
  if (!MEDIOS[medio]) throw new Error("Elija efectivo o transferencia");
  return { id: nuevoId(), fecha: ahora.toISOString(), items, total: totalCarrito(items), medio };
}

export function nuevoGasto({ descripcion, monto, medio, tipo }, ahora = new Date()) {
  const valor = typeof monto === "number" ? monto : leerPesos(monto);
  if (!descripcion?.trim()) throw new Error("Escriba en qué gastó");
  if (!valor || valor <= 0) throw new Error("Escriba el valor del gasto");
  if (!MEDIOS[medio]) throw new Error("Elija efectivo o transferencia");
  if (!TIPOS_GASTO[tipo]) throw new Error("Elija el tipo de gasto");
  return { id: nuevoId(), fecha: ahora.toISOString(), descripcion: descripcion.trim(), monto: valor, medio, tipo };
}

/**
 * El balance de un periodo: lo que entró, lo que salió y lo que queda, por medio de pago.
 * La ganancia solo cuenta los productos con costo conocido (si no hay costo, se informa aparte).
 */
export function resumen(datos, periodo, hoy = new Date()) {
  const r = rango(periodo, hoy);
  const ventas = datos.ventas.filter(dentro(r));
  const gastos = datos.gastos.filter(dentro(r));
  const suma = (lista, campo, filtro) => lista.filter(filtro).reduce((s, x) => s + x[campo], 0);

  const vendio = { efectivo: suma(ventas, "total", (v) => v.medio === "efectivo"), transferencia: suma(ventas, "total", (v) => v.medio === "transferencia") };
  const gasto = { efectivo: suma(gastos, "monto", (g) => g.medio === "efectivo"), transferencia: suma(gastos, "monto", (g) => g.medio === "transferencia") };
  const porTipo = { mercancia: suma(gastos, "monto", (g) => g.tipo === "mercancia"), personal: suma(gastos, "monto", (g) => g.tipo === "personal") };

  let costoVendido = 0, ventasConCosto = 0, sinCosto = 0;
  const porProducto = new Map();
  for (const v of ventas) for (const i of v.items) {
    const p = porProducto.get(i.nombre) ?? { nombre: i.nombre, cantidad: 0, total: 0 };
    p.cantidad += i.cantidad; p.total += i.precio * i.cantidad; porProducto.set(i.nombre, p);
    if (i.costo == null) sinCosto += i.cantidad;
    else { costoVendido += i.costo * i.cantidad; ventasConCosto += i.precio * i.cantidad; }
  }

  const totalVendio = vendio.efectivo + vendio.transferencia;
  const totalGasto = gasto.efectivo + gasto.transferencia;
  return {
    desde: r[0], hasta: r[1],
    numVentas: ventas.length,
    vendio, totalVendio,
    gasto, totalGasto, porTipo,
    queda: { efectivo: vendio.efectivo - gasto.efectivo, transferencia: vendio.transferencia - gasto.transferencia, total: totalVendio - totalGasto },
    ganancia: ventasConCosto - costoVendido,
    unidadesSinCosto: sinCosto,
    masVendidos: [...porProducto.values()].sort((a, b) => b.cantidad - a.cantidad).slice(0, 5),
  };
}

/** Revisa que un archivo de copia tenga la forma correcta antes de reemplazar los datos. */
export function validarCopia(obj) {
  if (!obj || typeof obj !== "object") throw new Error("El archivo no es una copia de Mis Ventas");
  for (const k of ["productos", "ventas", "gastos"]) if (!Array.isArray(obj[k])) throw new Error("El archivo no es una copia de Mis Ventas");
  return { version: 1, productos: obj.productos, ventas: obj.ventas, gastos: obj.gastos };
}

export function nuevoId() {
  return (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
}
