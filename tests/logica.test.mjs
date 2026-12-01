import { test } from "node:test";
import assert from "node:assert/strict";
import { claveDia, datosVacios, leerPesos, nuevaVenta, nuevoGasto, pesos, rango, resumen, validarCopia } from "../logica.js";

const L = (y, m, d, h = 12) => new Date(y, m - 1, d, h);   // fecha local

test("leerPesos acepta puntos y signo; vacío es null", () => {
  assert.equal(leerPesos("12.500"), 12500);
  assert.equal(leerPesos("$ 2.000"), 2000);
  assert.equal(leerPesos(""), null);
  assert.equal(pesos(12500), "$ 12.500");
  assert.equal(pesos(-2000), "−$ 2.000");
});

test("el día es el del celular, no UTC (9 p. m. sigue siendo hoy)", () => {
  assert.equal(claveDia(L(2026, 11, 28, 21)), "2026-11-28");
});

test("la semana va de lunes a domingo", () => {
  const [d, h] = rango("semana", L(2026, 11, 28));   // sábado
  assert.equal(claveDia(d), "2026-11-23");
  assert.equal(claveDia(h), "2026-11-30");
});

test("una venta copia precio y costo y suma el total", () => {
  const v = nuevaVenta([{ productoId: "a", nombre: "Chocolatina", precio: 1500, costo: 900, cantidad: 2 }], "efectivo", L(2026, 11, 28));
  assert.equal(v.total, 3000);
  assert.equal(v.items[0].costo, 900);
  assert.throws(() => nuevaVenta([], "efectivo"), /no tiene productos/);
  assert.throws(() => nuevaVenta([{ productoId: "a", nombre: "x", precio: 1, cantidad: 1 }], "fiado"), /efectivo o transferencia/);
});

test("el resumen separa efectivo y transferencia, gastos y lo que queda", () => {
  const d = datosVacios();
  const hoy = L(2026, 11, 28);
  d.ventas.push(nuevaVenta([{ productoId: "a", nombre: "Chocolatina", precio: 1500, costo: 900, cantidad: 4 }], "efectivo", hoy));
  d.ventas.push(nuevaVenta([{ productoId: "b", nombre: "Papas", precio: 2000, costo: null, cantidad: 1 }], "transferencia", hoy));
  d.ventas.push(nuevaVenta([{ productoId: "a", nombre: "Chocolatina", precio: 1500, costo: 900, cantidad: 1 }], "efectivo", L(2026, 10, 30)));  // otro mes
  d.gastos.push(nuevoGasto({ descripcion: "Paquete de chocolatinas", monto: "3.000", medio: "efectivo", tipo: "mercancia" }, hoy));
  d.gastos.push(nuevoGasto({ descripcion: "Audífonos", monto: 1000, medio: "transferencia", tipo: "personal" }, hoy));

  const r = resumen(d, "mes", hoy);
  assert.deepEqual(r.vendio, { efectivo: 6000, transferencia: 2000 });
  assert.equal(r.totalGasto, 4000);
  assert.deepEqual(r.porTipo, { mercancia: 3000, personal: 1000 });
  assert.deepEqual(r.queda, { efectivo: 3000, transferencia: 1000, total: 4000 });
  assert.equal(r.ganancia, 6000 - 3600);          // solo lo que tiene costo
  assert.equal(r.unidadesSinCosto, 1);
  assert.equal(r.masVendidos[0].nombre, "Chocolatina");
  assert.equal(resumen(d, "mesAnterior", hoy).totalVendio, 1500);
});

test("gastos inválidos dan un mensaje claro", () => {
  assert.throws(() => nuevoGasto({ descripcion: "", monto: 1, medio: "efectivo", tipo: "personal" }), /en qué gastó/);
  assert.throws(() => nuevoGasto({ descripcion: "x", monto: "", medio: "efectivo", tipo: "personal" }), /valor/);
});

test("una copia mal formada no reemplaza los datos", () => {
  assert.throws(() => validarCopia({ hola: 1 }), /no es una copia/);
  assert.deepEqual(validarCopia({ productos: [], ventas: [], gastos: [], extra: 1 }), datosVacios());
});

import { ajustarStock, borrarEntrada, borrarGasto, borrarVenta, inventario, registrarEntrada, registrarVenta } from "../logica.js";

const conProducto = () => {
  const d = datosVacios();
  d.productos.push({ id: "choc", nombre: "Chocolatina", precio: 1500, costo: null, stock: 0, minimo: 3, activo: true });
  return d;
};

test("una entrada suma unidades, calcula el costo por unidad y crea sola el gasto de mercancía", () => {
  const d = conProducto();
  registrarEntrada(d, { productoId: "choc", cantidad: "12", costoTotal: "10.800", medio: "efectivo" });
  assert.equal(d.productos[0].stock, 12);
  assert.equal(d.productos[0].costo, 900);
  assert.equal(d.gastos.length, 1);
  assert.equal(d.gastos[0].tipo, "mercancia");
  assert.equal(d.gastos[0].monto, 10800);
});

test("el costo queda en promedio cuando se compra más a otro precio", () => {
  const d = conProducto();
  registrarEntrada(d, { productoId: "choc", cantidad: 5, costoTotal: 4500, medio: "efectivo" });   // 900 c/u
  registrarEntrada(d, { productoId: "choc", cantidad: 12, costoTotal: 12000, medio: "efectivo" }); // 1000 c/u
  assert.equal(d.productos[0].stock, 17);
  assert.equal(d.productos[0].costo, Math.round((5 * 900 + 12000) / 17));
});

test("vender resta del inventario y borrar la venta lo devuelve", () => {
  const d = conProducto();
  registrarEntrada(d, { productoId: "choc", cantidad: 10, costoTotal: 9000, medio: "efectivo" });
  const v = registrarVenta(d, nuevaVenta([{ productoId: "choc", nombre: "Chocolatina", precio: 1500, costo: 900, cantidad: 3 }], "efectivo"));
  assert.equal(d.productos[0].stock, 7);
  borrarVenta(d, v.id);
  assert.equal(d.productos[0].stock, 10);
});

test("borrar la entrada (o su gasto) quita las unidades y el gasto juntos", () => {
  const d = conProducto();
  const e = registrarEntrada(d, { productoId: "choc", cantidad: 10, costoTotal: 9000, medio: "transferencia" });
  borrarEntrada(d, e.id);
  assert.equal(d.productos[0].stock, 0);
  assert.equal(d.gastos.length, 0);
  registrarEntrada(d, { productoId: "choc", cantidad: 4, costoTotal: 4000, medio: "efectivo" });
  borrarGasto(d, d.gastos[0].id);
  assert.equal(d.productos[0].stock, 0);
  assert.equal(d.entradas.length, 0);
});

test("el inventario avisa lo agotado y lo que queda poco, y suma la plata en mercancía", () => {
  const d = conProducto();
  d.productos.push({ id: "pap", nombre: "Papas", precio: 2000, costo: 1200, stock: 2, minimo: 3, activo: true });
  d.productos.push({ id: "gom", nombre: "Gomitas", precio: 1000, costo: 600, stock: 10, minimo: 3, activo: true });
  const inv = inventario(d);
  assert.deepEqual(inv.filas.map((f) => [f.nombre, f.estado]), [["Chocolatina", "agotado"], ["Papas", "pocos"], ["Gomitas", "bien"]]);
  assert.equal(inv.valorTotal, 2 * 1200 + 10 * 600);
  assert.equal(inv.porComprar, 2);
  ajustarStock(d, "gom", "8");
  assert.equal(d.productos[2].stock, 8);
  assert.throws(() => registrarEntrada(d, { productoId: "gom", cantidad: "", costoTotal: 100, medio: "efectivo" }), /cuántas unidades/);
});

test("una copia de la versión 1 se abre con el inventario en cero", () => {
  const v = validarCopia({ productos: [{ id: "a", nombre: "x", precio: 1 }], ventas: [], gastos: [] });
  assert.equal(v.productos[0].stock, 0);
  assert.deepEqual(v.entradas, []);
});

import { porMes } from "../logica.js";

test("el consolidado suma todo desde el inicio y lo muestra mes a mes", () => {
  const d = datosVacios();
  const item = (n) => [{ productoId: "a", nombre: "Chocolatina", precio: 1000, costo: null, cantidad: n }];
  d.ventas.push(nuevaVenta(item(3), "efectivo", L(2026, 10, 15)));
  d.ventas.push(nuevaVenta(item(5), "transferencia", L(2026, 11, 20)));
  d.ventas.push(nuevaVenta(item(2), "efectivo", L(2026, 12, 1)));
  d.gastos.push(nuevoGasto({ descripcion: "x", monto: 1000, medio: "efectivo", tipo: "personal" }, L(2026, 11, 21)));
  const hoy = L(2026, 12, 1);
  const r = resumen(d, "todo", hoy);
  assert.equal(r.totalVendio, 10000);
  assert.equal(r.queda.total, 9000);
  const m = porMes(d, "todo", hoy);
  assert.deepEqual(m.filas.map((f) => [f.mes, f.vendio, f.gasto, f.queda]), [["2026-12", 2000, 0, 2000], ["2026-11", 5000, 1000, 4000], ["2026-10", 3000, 0, 3000]]);
  assert.deepEqual(m.total, { vendio: 10000, gasto: 1000, queda: 9000 });
  assert.equal(resumen(d, "anio", L(2027, 1, 5)).totalVendio, 0);   // el año nuevo arranca en cero
});
