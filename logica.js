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

export const datosVacios = () => ({ version: 2, productos: [], ventas: [], gastos: [], entradas: [] });
export const MINIMO_POR_DEFECTO = 3;   // "quedan pocos" cuando hay esta cantidad o menos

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
  if (periodo === "anio") return [new Date(h.getFullYear(), 0, 1), new Date(h.getFullYear() + 1, 0, 1)];
  if (periodo === "todo") return [new Date(2000, 0, 1), new Date(h.getFullYear() + 100, 0, 1)];   // desde que empezó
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

/**
 * Revisa que un archivo de copia tenga la forma correcta antes de reemplazar los datos.
 * Una copia de la versión 1 (sin inventario) se acepta: sus productos arrancan con 0 unidades.
 */
export function validarCopia(obj) {
  if (!obj || typeof obj !== "object") throw new Error("El archivo no es una copia de Mis Ventas");
  for (const k of ["productos", "ventas", "gastos"]) if (!Array.isArray(obj[k])) throw new Error("El archivo no es una copia de Mis Ventas");
  return {
    version: 2,
    productos: obj.productos.map((p) => ({ ...p, stock: Number.isFinite(p.stock) ? p.stock : 0, minimo: Number.isFinite(p.minimo) ? p.minimo : MINIMO_POR_DEFECTO })),
    ventas: obj.ventas, gastos: obj.gastos,
    entradas: Array.isArray(obj.entradas) ? obj.entradas : [],
  };
}

// ───────────────────────── Inventario ─────────────────────────
/*
 * LECCIÓN — el inventario se mueve solo:
 * nadie escribe "quedan 7". Cada ENTRADA de mercancía suma, cada VENTA resta y borrar una de las dos
 * deshace su efecto. La única vez que se escribe la cantidad a mano es al CORREGIR después de contar
 * (ajuste), para cuando algo se perdió, se lo comió o se regaló.
 *
 * LECCIÓN — costo promedio:
 * si tenía 5 chocolatinas que le costaron $900 y compra 12 más a $1.000, no todas le cuestan $1.000.
 * El costo por unidad pasa a ser el promedio: (5×900 + 12×1.000) / 17 = $971. Así la ganancia del
 * Resumen no se infla ni se achica cuando cambia el precio del paquete.
 *
 * LECCIÓN — una compra, un solo registro:
 * la entrada crea SOLA su gasto de "Compra de mercancía" (con el mismo valor y medio de pago). Así la
 * plata y el inventario siempre cuadran y él no tiene que anotar la misma compra dos veces. Borrar ese
 * gasto o la entrada borra los dos.
 */
const producto = (datos, id) => {
  const p = datos.productos.find((x) => x.id === id);
  if (!p) throw new Error("Ese producto no existe");
  return p;
};

export function registrarEntrada(datos, { productoId, cantidad, costoTotal, medio }, ahora = new Date()) {
  const p = producto(datos, productoId);
  const n = typeof cantidad === "number" ? cantidad : leerPesos(cantidad);
  const total = typeof costoTotal === "number" ? costoTotal : leerPesos(costoTotal);
  if (!n || n <= 0) throw new Error("Escriba cuántas unidades compró");
  if (!total || total <= 0) throw new Error("Escriba cuánto pagó en total");
  if (!MEDIOS[medio]) throw new Error("Elija efectivo o transferencia");

  const antes = Math.max(p.stock ?? 0, 0);
  const costoAntes = p.costo ?? null;
  p.costo = antes > 0 && costoAntes != null ? Math.round((antes * costoAntes + total) / (antes + n)) : Math.round(total / n);
  p.stock = (p.stock ?? 0) + n;

  const entrada = { id: nuevoId(), fecha: ahora.toISOString(), productoId: p.id, nombre: p.nombre, cantidad: n, costoTotal: total, costoUnidad: Math.round(total / n), medio };
  const gasto = { id: nuevoId(), fecha: entrada.fecha, descripcion: `Mercancía: ${n} ${p.nombre}`, monto: total, medio, tipo: "mercancia", entradaId: entrada.id };
  entrada.gastoId = gasto.id;
  datos.entradas.push(entrada);
  datos.gastos.push(gasto);
  return entrada;
}

/** Borra una entrada (se equivocó): resta las unidades y borra su gasto. El costo promedio no se recalcula. */
export function borrarEntrada(datos, id) {
  const e = datos.entradas.find((x) => x.id === id);
  if (!e) return;
  const p = datos.productos.find((x) => x.id === e.productoId);
  if (p) p.stock = (p.stock ?? 0) - e.cantidad;
  datos.entradas = datos.entradas.filter((x) => x.id !== id);
  datos.gastos = datos.gastos.filter((g) => g.id !== e.gastoId && g.entradaId !== id);
}

export function borrarGasto(datos, id) {
  const g = datos.gastos.find((x) => x.id === id);
  if (g?.entradaId) return borrarEntrada(datos, g.entradaId);
  datos.gastos = datos.gastos.filter((x) => x.id !== id);
}

export function registrarVenta(datos, venta) {
  for (const i of venta.items) {
    const p = datos.productos.find((x) => x.id === i.productoId);
    if (p) p.stock = (p.stock ?? 0) - i.cantidad;
  }
  datos.ventas.push(venta);
  return venta;
}

/** Borra una venta (se equivocó): devuelve las unidades al inventario. */
export function borrarVenta(datos, id) {
  const v = datos.ventas.find((x) => x.id === id);
  if (!v) return;
  for (const i of v.items) {
    const p = datos.productos.find((x) => x.id === i.productoId);
    if (p) p.stock = (p.stock ?? 0) + i.cantidad;
  }
  datos.ventas = datos.ventas.filter((x) => x.id !== id);
}

/** Corregir después de contar: deja la cantidad que de verdad hay. */
export function ajustarStock(datos, productoId, cantidad) {
  const n = typeof cantidad === "number" ? cantidad : leerPesos(cantidad);
  if (n == null || n < 0) throw new Error("Escriba cuántas unidades contó");
  producto(datos, productoId).stock = n;
}

/** Lo que hay: cantidad, costo, plata en mercancía y si quedan pocos (o faltan). */
export function inventario(datos) {
  const filas = datos.productos.filter((p) => p.activo !== false).map((p) => {
    const stock = p.stock ?? 0;
    const minimo = p.minimo ?? MINIMO_POR_DEFECTO;
    return { id: p.id, nombre: p.nombre, stock, costo: p.costo ?? null, valor: p.costo != null && stock > 0 ? stock * p.costo : 0,
             estado: stock < 0 ? "revisar" : stock === 0 ? "agotado" : stock <= minimo ? "pocos" : "bien" };
  });
  const orden = { revisar: 0, agotado: 1, pocos: 2, bien: 3 };
  filas.sort((a, b) => orden[a.estado] - orden[b.estado] || a.nombre.localeCompare(b.nombre, "es"));
  return { filas, valorTotal: filas.reduce((s, f) => s + f.valor, 0), porComprar: filas.filter((f) => f.estado !== "bien").length };
}

export function nuevoId() {
  return (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
}

/**
 * El consolidado mes a mes (para "Este año" y "Todo"): cuánto vendió, gastó y le quedó cada mes,
 * del más reciente al más viejo, y el acumulado. Solo los meses con movimiento.
 * LECCIÓN: así no hay que sumar mes por mes a mano; el total de la tabla es el mismo del resumen.
 */
export function porMes(datos, periodo, hoy = new Date()) {
  const r = rango(periodo, hoy);
  const meses = new Map();
  const mes = (f) => claveDia(f).slice(0, 7);
  const fila = (k) => { if (!meses.has(k)) meses.set(k, { mes: k, vendio: 0, gasto: 0 }); return meses.get(k); };
  for (const v of datos.ventas.filter(dentro(r))) fila(mes(v.fecha)).vendio += v.total;
  for (const g of datos.gastos.filter(dentro(r))) fila(mes(g.fecha)).gasto += g.monto;
  const filas = [...meses.values()].map((m) => ({ ...m, queda: m.vendio - m.gasto })).sort((a, b) => b.mes.localeCompare(a.mes));
  return { filas, total: filas.reduce((t, m) => ({ vendio: t.vendio + m.vendio, gasto: t.gasto + m.gasto, queda: t.queda + m.queda }), { vendio: 0, gasto: 0, queda: 0 }) };
}
