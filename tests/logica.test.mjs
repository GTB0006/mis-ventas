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
