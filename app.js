/**
 * Mis Ventas — la pantalla. Las reglas (totales, balance, validaciones) están en logica.js.
 *
 * LECCIÓN — todo se guarda en el celular:
 * los datos viven en el almacenamiento del navegador (localStorage) del iPhone. No hay servidor ni
 * cuenta: por eso funciona sin internet y no cuesta nada. El riesgo es perder el celular o borrar
 * la app; para eso está la pestaña "Copia", que saca un archivo con todo.
 *
 * LECCIÓN — "persist":
 * Safari puede borrar datos de sitios que no se usan. Una app agregada a la pantalla de inicio queda
 * protegida, y además se le pide al navegador guardar los datos de forma persistente.
 */
import {
  MEDIOS, TIPOS_GASTO, claveDia, datosVacios, leerPesos, nuevaVenta, nuevoGasto, nuevoId, pesos, resumen, validarCopia,
} from "./logica.js";

const CLAVE = "misventas.v1";
const $ = (sel) => document.querySelector(sel);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ───────── datos ─────────
function cargar() {
  try { return validarCopia(JSON.parse(localStorage.getItem(CLAVE))); } catch { return datosVacios(); }
}
let datos = cargar();
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(datos)); }
  catch { avisar("No se pudo guardar. Haga una copia en la pestaña Copia.", true); }
}
navigator.storage?.persist?.().catch(() => {});

// ───────── estado de pantalla ─────────
const estado = {
  vista: "vender",
  carrito: new Map(),        // productoId → cantidad
  medio: "efectivo",
  gasto: { medio: "efectivo", tipo: "mercancia" },
  periodo: "hoy",
  editando: null,            // id del producto que se edita
};

let tAviso;
function avisar(texto, error = false) {
  const a = $("#aviso");
  a.textContent = texto; a.classList.toggle("error", error); a.classList.add("ver");
  clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove("ver"), 2600);
}

const hoyClave = () => claveDia(new Date());
const hora = (f) => new Date(f).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
const fechaLarga = (d) => d.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" });
const activos = () => datos.productos.filter((p) => p.activo !== false);

// ───────── vistas ─────────
const VISTAS = {
  vender() {
    const productos = activos();
    const items = [...estado.carrito].map(([id, cantidad]) => ({ p: datos.productos.find((x) => x.id === id), cantidad })).filter((x) => x.p);
    const total = items.reduce((s, x) => s + x.p.precio * x.cantidad, 0);
    const deHoy = datos.ventas.filter((v) => claveDia(v.fecha) === hoyClave()).reverse();
    const totalHoy = deHoy.reduce((s, v) => s + v.total, 0);
    return {
      titulo: "Vender", sub: fechaLarga(new Date()),
      html: `
        ${productos.length ? `<div class="rejilla">${productos.map((p) => {
          const c = estado.carrito.get(p.id) ?? 0;
          return `<button class="producto${c ? " lleva" : ""}" data-agregar="${p.id}" aria-label="Agregar ${esc(p.nombre)}">
            ${c ? `<span class="cuenta num">${c}</span>` : ""}
            <span class="nombre">${esc(p.nombre)}</span><span class="precio num">${pesos(p.precio)}</span></button>`;
        }).join("")}</div>`
        : `<div class="tarjeta vacio">Todavía no hay productos.<br><br><button class="secundario" data-ir="productos">Agregar productos</button></div>`}

        ${items.length ? `
        <div class="tarjeta carrito">
          ${items.map(({ p, cantidad }) => `
            <div class="linea">
              <div class="que">${esc(p.nombre)}<small class="num">${pesos(p.precio)} c/u</small></div>
              <div class="mas-menos">
                <button data-menos="${p.id}" aria-label="Uno menos">−</button>
                <span class="num" style="min-width:22px;text-align:center">${cantidad}</span>
                <button data-agregar="${p.id}" aria-label="Uno más">+</button>
              </div>
            </div>`).join("")}
          <div class="total-venta"><span>Total</span><span class="num">${pesos(total)}</span></div>
          <div class="medios">
            ${Object.entries(MEDIOS).map(([k, t]) => `<button data-medio="${k}" aria-pressed="${estado.medio === k}">${t}</button>`).join("")}
          </div>
          <button class="principal" data-registrar>Registrar venta</button>
          <p class="ayuda" style="text-align:center"><button class="icono" data-vaciar>Cancelar esta venta</button></p>
        </div>` : ""}

        <h2>Ventas de hoy · <span class="num">${pesos(totalHoy)}</span></h2>
        <div class="tarjeta">${deHoy.length ? `<ul class="registro">${deHoy.map((v) => `
          <li>
            <div class="que">${esc(v.items.map((i) => `${i.cantidad} ${i.nombre}`).join(", "))}
              <small>${hora(v.fecha)} · <span class="etiqueta ${v.medio}">${MEDIOS[v.medio]}</span></small></div>
            <span class="monto num">${pesos(v.total)}</span>
            <button class="icono" data-borrar-venta="${v.id}" aria-label="Borrar esta venta">✕</button>
          </li>`).join("")}</ul>` : `<p class="vacio">Aún no hay ventas hoy.</p>`}</div>`,
    };
  },

  gastos() {
    const g = estado.gasto;
    const delMes = datos.gastos.filter((x) => claveDia(x.fecha).slice(0, 7) === hoyClave().slice(0, 7)).reverse();
    return {
      titulo: "Gastos", sub: "Lo que sale de la plata de las ventas",
      html: `
        <form class="tarjeta" id="form-gasto" autocomplete="off">
          <label for="g-desc">¿En qué gastó?</label>
          <input id="g-desc" name="descripcion" placeholder="Ej. Paquete de chocolatinas, audífonos" required>
          <label for="g-monto">Valor</label>
          <input id="g-monto" name="monto" inputmode="numeric" placeholder="$ 0" required>
          <label>Tipo</label>
          <div class="opciones">${Object.entries(TIPOS_GASTO).map(([k, t]) => `<button type="button" data-tipo="${k}" aria-pressed="${g.tipo === k}">${t}</button>`).join("")}</div>
          <p class="ayuda">Mercancía: lo que compra para volver a vender. Personal: lo que se compra para él.</p>
          <label>Pagó con</label>
          <div class="medios" style="margin-top:0">${Object.entries(MEDIOS).map(([k, t]) => `<button type="button" data-gasto-medio="${k}" data-medio="${k}" aria-pressed="${g.medio === k}">${t}</button>`).join("")}</div>
          <button class="principal" type="submit">Guardar gasto</button>
        </form>

        <h2>Gastos de este mes · <span class="num">${pesos(delMes.reduce((s, x) => s + x.monto, 0))}</span></h2>
        <div class="tarjeta">${delMes.length ? `<ul class="registro">${delMes.map((x) => `
          <li>
            <div class="que">${esc(x.descripcion)}
              <small>${new Date(x.fecha).toLocaleDateString("es-CO", { day: "numeric", month: "short" })} · ${TIPOS_GASTO[x.tipo]} · <span class="etiqueta ${x.medio}">${MEDIOS[x.medio]}</span></small></div>
            <span class="monto gasto num">−${pesos(x.monto)}</span>
            <button class="icono" data-borrar-gasto="${x.id}" aria-label="Borrar este gasto">✕</button>
          </li>`).join("")}</ul>` : `<p class="vacio">Sin gastos este mes.</p>`}</div>`,
    };
  },

  resumen() {
    const r = resumen(datos, estado.periodo);
    const nombres = { hoy: "Hoy", semana: "Esta semana", mes: "Este mes", mesAnterior: "Mes pasado" };
    const ultimo = new Date(r.hasta.getTime() - 1);
    const sub = estado.periodo === "hoy" ? fechaLarga(r.desde)
      : `${r.desde.toLocaleDateString("es-CO", { day: "numeric", month: "short" })} – ${ultimo.toLocaleDateString("es-CO", { day: "numeric", month: "short" })}`;
    const fila = (txt, valor, clase = "") => `<tr class="${clase}"><td>${txt}</td><td class="num">${valor}</td></tr>`;
    return {
      titulo: "Resumen", sub,
      html: `
        <div class="periodos" role="group" aria-label="Periodo">
          ${Object.entries(nombres).map(([k, t]) => `<button data-periodo="${k}" aria-pressed="${estado.periodo === k}">${t}</button>`).join("")}
        </div>

        <div class="tarjeta queda${r.queda.total < 0 ? " negativo" : ""}" style="margin-top:14px">
          Le queda<span class="num">${pesos(r.queda.total)}</span>
          <small style="color:var(--suave)">${r.numVentas} venta${r.numVentas === 1 ? "" : "s"}</small>
        </div>

        <h2>Entró</h2>
        <div class="tarjeta"><table class="cuentas">
          ${fila(`<span class="punto" style="background:var(--efectivo)"></span>Efectivo`, pesos(r.vendio.efectivo))}
          ${fila(`<span class="punto" style="background:var(--transf)"></span>Transferencias`, pesos(r.vendio.transferencia))}
          ${fila("Total vendido", pesos(r.totalVendio), "total")}
        </table></div>

        <h2>Salió</h2>
        <div class="tarjeta"><table class="cuentas">
          ${fila("Compra de mercancía", pesos(r.porTipo.mercancia))}
          ${fila("Gastos personales", pesos(r.porTipo.personal))}
          ${fila("Total gastos", `<span style="color:var(--rojo)">${pesos(r.totalGasto)}</span>`, "total")}
        </table></div>

        <h2>Dónde está la plata</h2>
        <div class="tarjeta"><table class="cuentas">
          ${fila(`<span class="punto" style="background:var(--efectivo)"></span>En efectivo`, pesos(r.queda.efectivo))}
          ${fila(`<span class="punto" style="background:var(--transf)"></span>En la cuenta`, pesos(r.queda.transferencia))}
        </table>
        <p class="ayuda">Lo que vendió por ese medio menos lo que gastó por ese medio.</p></div>

        <h2>Ganancia</h2>
        <div class="tarjeta"><table class="cuentas">
          ${fila("Ganancia de lo vendido", pesos(r.ganancia))}
        </table>
        <p class="ayuda">${r.unidadesSinCosto
          ? `Hay ${r.unidadesSinCosto} unidad${r.unidadesSinCosto === 1 ? "" : "es"} vendida${r.unidadesSinCosto === 1 ? "" : "s"} de productos sin costo: no cuentan. Póngale el costo en Productos.`
          : "Precio de venta menos lo que le costó cada producto."}</p></div>

        ${r.masVendidos.length ? `<h2>Lo que más vendió</h2>
        <div class="tarjeta"><table class="cuentas">
          ${r.masVendidos.map((p) => fila(`${esc(p.nombre)} <small style="color:var(--suave)">× ${p.cantidad}</small>`, pesos(p.total))).join("")}
        </table></div>` : ""}`,
    };
  },

  productos() {
    const ed = datos.productos.find((p) => p.id === estado.editando);
    const lista = activos();
    return {
      titulo: "Productos", sub: "Lo que vende y a cuánto",
      html: `
        <form class="tarjeta" id="form-producto" autocomplete="off">
          <strong>${ed ? `Cambiar ${esc(ed.nombre)}` : "Producto nuevo"}</strong>
          <label for="p-nombre">Nombre</label>
          <input id="p-nombre" name="nombre" value="${esc(ed?.nombre)}" placeholder="Ej. Chocolatina Jet" required>
          <div class="fila">
            <div><label for="p-precio">Precio de venta</label>
              <input id="p-precio" name="precio" inputmode="numeric" value="${ed ? ed.precio : ""}" placeholder="$ 0" required></div>
            <div><label for="p-costo">Le cuesta <small style="font-weight:400;color:var(--suave)">(opcional)</small></label>
              <input id="p-costo" name="costo" inputmode="numeric" value="${ed?.costo ?? ""}" placeholder="$ 0"></div>
          </div>
          <p class="ayuda">Con el costo, el resumen le dice cuánto se ganó.</p>
          <button class="principal" type="submit">${ed ? "Guardar cambios" : "Agregar producto"}</button>
          ${ed ? `<p style="display:flex;justify-content:space-between;margin:10px 0 0">
            <button type="button" class="icono" data-cancelar-edicion>Cancelar</button>
            <button type="button" class="icono peligro" data-quitar-producto="${ed.id}">Ya no lo vendo</button></p>` : ""}
        </form>

        <h2>${lista.length} producto${lista.length === 1 ? "" : "s"}</h2>
        <div class="tarjeta">${lista.length ? `<ul class="registro">${lista.map((p) => `
          <li>
            <div class="que">${esc(p.nombre)}<small class="num">${p.costo != null ? `Le cuesta ${pesos(p.costo)} · gana ${pesos(p.precio - p.costo)}` : "Sin costo"}</small></div>
            <span class="monto num">${pesos(p.precio)}</span>
            <button class="icono" data-editar="${p.id}" aria-label="Cambiar ${esc(p.nombre)}">✎</button>
          </li>`).join("")}</ul>` : `<p class="vacio">Agregue lo que vende: chocolatinas, papas, dulces…</p>`}</div>`,
    };
  },

  copia() {
    const n = datos.ventas.length + datos.gastos.length;
    const ultima = localStorage.getItem("misventas.ultimaCopia");
    return {
      titulo: "Copia", sub: "Para no perder nada si cambia de celular",
      html: `
        <div class="tarjeta">
          <strong>Hacer copia</strong>
          <p class="ayuda">Guarda un archivo con todos los productos, ventas y gastos (${n} registros). Guárdelo en <b>Archivos → iCloud Drive</b> o mándeselo por WhatsApp.</p>
          <p class="ayuda">${ultima ? `Última copia: ${new Date(ultima).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" })}` : "Todavía no ha hecho ninguna copia."}</p>
          <button class="principal" data-exportar>Hacer copia</button>
        </div>
        <h2>Recuperar</h2>
        <div class="tarjeta">
          <strong>Restaurar una copia</strong>
          <p class="ayuda">Reemplaza todo lo que hay en este celular por lo que tenga el archivo.</p>
          <label class="secundario" style="display:inline-block;margin-top:6px">Elegir archivo de copia
            <input type="file" id="archivo-copia" accept="application/json,.json" hidden></label>
        </div>
        <p class="ayuda" style="text-align:center;margin-top:24px">Mis Ventas · todo se guarda solo en este celular</p>`,
    };
  },
};

// ───────── dibujar ─────────
function dibujar() {
  const v = VISTAS[estado.vista]();
  $("#titulo").textContent = v.titulo;
  $("#subtitulo").textContent = v.sub;
  $("#vista").innerHTML = v.html;
  document.querySelectorAll(".pestanas button").forEach((b) => b.toggleAttribute("aria-current", b.dataset.ir === estado.vista));
  document.querySelectorAll(".pestanas button[aria-current]").forEach((b) => b.setAttribute("aria-current", "page"));
}

function ir(vista) {
  estado.vista = vista; estado.editando = null;
  dibujar(); window.scrollTo(0, 0);
}

// ───────── acciones ─────────
document.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;

  if (d.ir) return ir(d.ir);
  if (d.agregar) { estado.carrito.set(d.agregar, (estado.carrito.get(d.agregar) ?? 0) + 1); return dibujar(); }
  if (d.menos) {
    const c = (estado.carrito.get(d.menos) ?? 0) - 1;
    c > 0 ? estado.carrito.set(d.menos, c) : estado.carrito.delete(d.menos);
    return dibujar();
  }
  if (d.vaciar !== undefined) { estado.carrito.clear(); return dibujar(); }
  if (d.medio && !d.gastoMedio) { estado.medio = d.medio; return dibujar(); }
  if (d.registrar !== undefined) {
    const carrito = [...estado.carrito].map(([id, cantidad]) => {
      const p = datos.productos.find((x) => x.id === id);
      return { productoId: id, nombre: p.nombre, precio: p.precio, costo: p.costo ?? null, cantidad };
    });
    try {
      const v = nuevaVenta(carrito, estado.medio);
      datos.ventas.push(v); guardar();
      estado.carrito.clear(); estado.medio = "efectivo";
      avisar(`Venta registrada: ${pesos(v.total)}`);
      navigator.vibrate?.(30);
    } catch (err) { avisar(err.message, true); }
    return dibujar();
  }
  if (d.borrarVenta) {
    const v = datos.ventas.find((x) => x.id === d.borrarVenta);
    if (v && confirm(`¿Borrar la venta de ${pesos(v.total)}? Úselo solo si se equivocó.`)) {
      datos.ventas = datos.ventas.filter((x) => x.id !== v.id); guardar(); avisar("Venta borrada");
    }
    return dibujar();
  }

  if (d.tipo) { estado.gasto.tipo = d.tipo; return marcar("[data-tipo]", d.tipo, "tipo"); }
  if (d.gastoMedio) { estado.gasto.medio = d.gastoMedio; return marcar("[data-gasto-medio]", d.gastoMedio, "gastoMedio"); }
  if (d.borrarGasto) {
    const g = datos.gastos.find((x) => x.id === d.borrarGasto);
    if (g && confirm(`¿Borrar el gasto "${g.descripcion}" de ${pesos(g.monto)}?`)) {
      datos.gastos = datos.gastos.filter((x) => x.id !== g.id); guardar(); avisar("Gasto borrado");
    }
    return dibujar();
  }

  if (d.periodo) { estado.periodo = d.periodo; return dibujar(); }

  if (d.editar) { estado.editando = d.editar; dibujar(); return $("#p-nombre")?.focus(); }
  if (d.cancelarEdicion !== undefined) { estado.editando = null; return dibujar(); }
  if (d.quitarProducto) {
    const p = datos.productos.find((x) => x.id === d.quitarProducto);
    if (p && confirm(`¿Quitar "${p.nombre}" de la lista? Las ventas que ya hizo no se borran.`)) {
      p.activo = false; estado.carrito.delete(p.id); estado.editando = null; guardar(); avisar("Producto quitado");
    }
    return dibujar();
  }

  if (d.exportar !== undefined) return exportar();
});

/** Cambia la opción marcada sin redibujar (para no borrar lo que ya escribió en el formulario). */
function marcar(selector, valor, campo) {
  document.querySelectorAll(selector).forEach((x) => x.setAttribute("aria-pressed", String(x.dataset[campo] === valor)));
}

document.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  if (e.target.id === "form-gasto") {
    try {
      const g = nuevoGasto({ descripcion: f.get("descripcion"), monto: f.get("monto"), ...estado.gasto });
      datos.gastos.push(g); guardar(); avisar(`Gasto guardado: ${pesos(g.monto)}`);
      dibujar();
    } catch (err) { avisar(err.message, true); }
  }
  if (e.target.id === "form-producto") {
    const nombre = String(f.get("nombre") ?? "").trim();
    const precio = leerPesos(f.get("precio"));
    const costo = leerPesos(f.get("costo"));
    if (!nombre) return avisar("Escriba el nombre del producto", true);
    if (!precio) return avisar("Escriba el precio de venta", true);
    const repetido = activos().find((p) => p.nombre.toLowerCase() === nombre.toLowerCase() && p.id !== estado.editando);
    if (repetido) return avisar("Ya hay un producto con ese nombre", true);
    if (estado.editando) Object.assign(datos.productos.find((p) => p.id === estado.editando), { nombre, precio, costo });
    else datos.productos.push({ id: nuevoId(), nombre, precio, costo, activo: true });
    avisar(estado.editando ? "Producto actualizado" : `${nombre} agregado`);
    estado.editando = null; guardar(); dibujar();
    if (!estado.editando) $("#p-nombre")?.focus();
  }
});

// Los campos de plata se ven con puntos de miles mientras se escriben.
document.addEventListener("input", (e) => {
  if (e.target.matches?.('input[inputmode="numeric"]')) {
    const n = leerPesos(e.target.value);
    e.target.value = n == null ? "" : new Intl.NumberFormat("es-CO").format(n);
  }
});

document.addEventListener("change", async (e) => {
  if (e.target.id !== "archivo-copia" || !e.target.files?.[0]) return;
  try {
    const nuevo = validarCopia(JSON.parse(await e.target.files[0].text()));
    const msg = `La copia tiene ${nuevo.productos.length} productos, ${nuevo.ventas.length} ventas y ${nuevo.gastos.length} gastos.\n\n¿Reemplazar lo que hay en este celular?`;
    if (confirm(msg)) { datos = nuevo; guardar(); avisar("Copia restaurada"); ir("resumen"); }
  } catch (err) { avisar(err.message || "No se pudo leer el archivo", true); }
  e.target.value = "";
});

async function exportar() {
  const nombre = `mis-ventas-${hoyClave()}.json`;
  const archivo = new File([JSON.stringify(datos, null, 1)], nombre, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [archivo] })) {
      await navigator.share({ files: [archivo], title: "Copia de Mis Ventas" });
    } else {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(archivo), download: nombre });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    localStorage.setItem("misventas.ultimaCopia", new Date().toISOString());
    avisar("Copia lista"); dibujar();
  } catch (err) {
    if (err?.name !== "AbortError") avisar("No se pudo hacer la copia", true);
  }
}

// ───────── arranque ─────────
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
ir(activos().length ? "vender" : "productos");
