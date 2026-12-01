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
  MEDIOS, MINIMO_POR_DEFECTO, TIPOS_GASTO, ajustarStock, borrarEntrada, borrarGasto, borrarVenta, claveDia, datosVacios,
  inventario, leerPesos, nuevaVenta, nuevoGasto, nuevoId, pesos, porMes, registrarEntrada, registrarVenta, resumen, validarCopia,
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
  gasto: { medio: "efectivo", tipo: "personal" },
  entrada: { medio: "efectivo" },
  periodo: "hoy",
  editando: null,            // id del producto que se edita
};

let tAviso;
function avisar(texto, error = false) {
  const a = $("#aviso");
  a.textContent = texto; a.classList.toggle("error", error); a.classList.add("ver");
  clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove("ver"), 1800);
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
          const quedan = (p.stock ?? 0) - c;
          const aviso = quedan <= 0 ? `<span class="quedan agotado">${quedan < 0 ? "Revise el inventario" : "Agotado"}</span>`
            : `<span class="quedan${quedan <= (p.minimo ?? MINIMO_POR_DEFECTO) ? " pocos" : ""}">Quedan ${quedan}</span>`;
          return `<button class="producto${c ? " lleva" : ""}${quedan <= 0 && !c ? " sin" : ""}" data-agregar="${p.id}" aria-label="Agregar ${esc(p.nombre)}">
            ${c ? `<span class="cuenta num">${c}</span>` : ""}
            <span class="nombre">${esc(p.nombre)}</span><span class="precio num">${pesos(p.precio)}</span>${aviso}</button>`;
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
        <p class="nota">¿Compró mercancía para vender? Anótela en <button class="enlace" data-ir="productos">Inventario → Entrada de mercancía</button>: suma las unidades y anota este gasto sola.</p>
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
              <small>${new Date(x.fecha).toLocaleDateString("es-CO", { day: "numeric", month: "short" })} · ${x.entradaId ? "Entrada de mercancía" : TIPOS_GASTO[x.tipo]} · <span class="etiqueta ${x.medio}">${MEDIOS[x.medio]}</span></small></div>
            <span class="monto gasto num">−${pesos(x.monto)}</span>
            <button class="icono" data-borrar-gasto="${x.id}" aria-label="Borrar este gasto">✕</button>
          </li>`).join("")}</ul>` : `<p class="vacio">Sin gastos este mes.</p>`}</div>`,
    };
  },

  resumen() {
    const r = resumen(datos, estado.periodo);
    const nombres = { hoy: "Hoy", semana: "Esta semana", mes: "Este mes", mesAnterior: "Mes pasado", anio: "Este año", todo: "Todo" };
    const ultimo = new Date(r.hasta.getTime() - 1);
    const primera = [...datos.ventas, ...datos.gastos].map((x) => x.fecha).sort()[0];
    const sub = estado.periodo === "hoy" ? fechaLarga(r.desde)
      : estado.periodo === "todo" ? (primera ? `Desde el ${new Date(primera).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" })}` : "Todavía no hay movimientos")
      : estado.periodo === "anio" ? `Año ${r.desde.getFullYear()}`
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
        <p class="ayuda">Lo que vendió por ese medio menos lo que gastó por ese medio.</p>
        <table class="cuentas">${fila("En mercancía (lo que tiene para vender, a costo)", pesos(inventario(datos).valorTotal))}</table></div>

        <h2>Ganancia</h2>
        <div class="tarjeta"><table class="cuentas">
          ${fila("Ganancia de lo vendido", pesos(r.ganancia))}
        </table>
        <p class="ayuda">${r.unidadesSinCosto
          ? `Hay ${r.unidadesSinCosto} unidad${r.unidadesSinCosto === 1 ? "" : "es"} vendida${r.unidadesSinCosto === 1 ? "" : "s"} de productos sin costo: no cuentan. Póngale el costo en Productos.`
          : "Precio de venta menos lo que le costó cada producto."}</p></div>

        ${["anio", "todo"].includes(estado.periodo) ? (() => {
          const m = porMes(datos, estado.periodo);
          if (!m.filas.length) return "";
          const nombreMes = (k) => { const [y, mm] = k.split("-"); const t = new Date(+y, +mm - 1, 1).toLocaleDateString("es-CO", { month: "short", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1); };
          return `<h2>Mes a mes</h2>
          <div class="tarjeta"><table class="mes-a-mes num">
            <thead><tr><th>Mes</th><th>Vendió</th><th>Gastó</th><th>Quedó</th></tr></thead>
            <tbody>${m.filas.map((f) => `<tr><td>${nombreMes(f.mes)}</td><td>${pesos(f.vendio)}</td><td class="${f.gasto ? "gasto" : ""}">${pesos(f.gasto)}</td><td class="${f.queda < 0 ? "neg" : ""}">${pesos(f.queda)}</td></tr>`).join("")}</tbody>
            <tfoot><tr><td>Total</td><td>${pesos(m.total.vendio)}</td><td class="gasto">${pesos(m.total.gasto)}</td><td class="${m.total.queda < 0 ? "neg" : ""}">${pesos(m.total.queda)}</td></tr></tfoot>
          </table></div>`;
        })() : ""}

        ${r.masVendidos.length ? `<h2>Lo que más vendió</h2>
        <div class="tarjeta"><table class="cuentas">
          ${r.masVendidos.map((p) => fila(`${esc(p.nombre)} <small style="color:var(--suave)">× ${p.cantidad}</small>`, pesos(p.total))).join("")}
        </table></div>` : ""}`,
    };
  },

  productos() {
    const ed = datos.productos.find((p) => p.id === estado.editando);
    const inv = inventario(datos);
    const lista = activos();
    const ultimas = datos.entradas.slice(-8).reverse();
    const ESTADO = { revisar: "Revise", agotado: "Agotado", pocos: "Quedan pocos", bien: "" };
    return {
      titulo: "Inventario", sub: "Lo que tiene para vender",
      html: `
        <div class="tarjeta resumen-inv">
          <div><small>Plata en mercancía</small><strong class="num">${pesos(inv.valorTotal)}</strong></div>
          <div><small>Por comprar</small><strong class="num${inv.porComprar ? " alerta" : ""}">${inv.porComprar}</strong></div>
        </div>

        ${lista.length ? `
        <h2>Entrada de mercancía</h2>
        <form class="tarjeta" id="form-entrada" autocomplete="off">
          <label for="e-prod">¿Qué compró?</label>
          <select id="e-prod" name="producto">${lista.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join("")}</select>
          <div class="fila">
            <div><label for="e-cant">Unidades</label><input id="e-cant" name="cantidad" inputmode="numeric" placeholder="0" required></div>
            <div><label for="e-total">Pagó en total</label><input id="e-total" name="total" inputmode="numeric" placeholder="$ 0" required></div>
          </div>
          <p class="ayuda" id="e-unidad">El costo de cada una se calcula solo.</p>
          <label>Pagó con</label>
          <div class="medios" style="margin-top:0">${Object.entries(MEDIOS).map(([k, t]) => `<button type="button" data-entrada-medio="${k}" data-medio="${k}" aria-pressed="${estado.entrada.medio === k}">${t}</button>`).join("")}</div>
          <button class="principal" type="submit">Guardar entrada</button>
          <p class="ayuda">Suma las unidades al inventario y anota sola el gasto de mercancía.</p>
        </form>` : ""}

        <h2>Lo que hay (${lista.length} producto${lista.length === 1 ? "" : "s"})</h2>
        <div class="tarjeta">${inv.filas.length ? `<ul class="registro">${inv.filas.map((f) => `
          <li>
            <div class="que">${esc(f.nombre)}
              <small class="num">${f.costo != null ? `${pesos(f.costo)} c/u · ${pesos(f.valor)} en mercancía` : "Sin costo todavía"}${ESTADO[f.estado] ? ` · <span class="estado ${f.estado}">${ESTADO[f.estado]}</span>` : ""}</small></div>
            <span class="stock num ${f.estado}">${f.stock}</span>
            <button class="icono" data-editar="${f.id}" aria-label="Cambiar ${esc(f.nombre)}">✎</button>
          </li>`).join("")}</ul>` : `<p class="vacio">Agregue lo que vende: chocolatinas, papas, dulces…</p>`}</div>

        <h2 id="h-producto">${ed ? `Cambiar ${esc(ed.nombre)}` : "Producto nuevo"}</h2>
        <form class="tarjeta" id="form-producto" autocomplete="off">
          <label for="p-nombre">Nombre</label>
          <input id="p-nombre" name="nombre" value="${esc(ed?.nombre)}" placeholder="Ej. Chocolatina Jet" required>
          <div class="fila">
            <div><label for="p-precio">Precio de venta</label>
              <input id="p-precio" name="precio" inputmode="numeric" value="${ed ? ed.precio : ""}" placeholder="$ 0" required></div>
            <div><label for="p-costo">Le cuesta c/u <small style="font-weight:400;color:var(--suave)">(opcional)</small></label>
              <input id="p-costo" name="costo" inputmode="numeric" value="${ed?.costo ?? ""}" placeholder="$ 0"></div>
          </div>
          <div class="fila">
            <div><label for="p-stock">${ed ? "Unidades que hay" : "¿Cuántas tiene ya?"}</label>
              <input id="p-stock" name="stock" inputmode="numeric" value="${ed ? Math.max(ed.stock ?? 0, 0) : ""}" placeholder="0"></div>
            <div><label for="p-minimo">Avisar cuando queden</label>
              <input id="p-minimo" name="minimo" inputmode="numeric" value="${ed?.minimo ?? MINIMO_POR_DEFECTO}"></div>
          </div>
          <p class="ayuda">${ed ? "Cambie las unidades solo si contó y no cuadra (se perdió, se regaló…). Las compras van en Entrada de mercancía." : "El costo se calcula solo cuando anote una entrada de mercancía."}</p>
          <button class="principal" type="submit">${ed ? "Guardar cambios" : "Agregar producto"}</button>
          ${ed ? `<p style="display:flex;justify-content:space-between;margin:10px 0 0">
            <button type="button" class="icono" data-cancelar-edicion>Cancelar</button>
            <button type="button" class="icono peligro" data-quitar-producto="${ed.id}">Ya no lo vendo</button></p>` : ""}
        </form>

        ${ultimas.length ? `<h2>Últimas entradas</h2>
        <div class="tarjeta"><ul class="registro">${ultimas.map((e) => `
          <li>
            <div class="que">${e.cantidad} ${esc(e.nombre)}
              <small>${new Date(e.fecha).toLocaleDateString("es-CO", { day: "numeric", month: "short" })} · ${pesos(e.costoUnidad)} c/u · <span class="etiqueta ${e.medio}">${MEDIOS[e.medio]}</span></small></div>
            <span class="monto gasto num">−${pesos(e.costoTotal)}</span>
            <button class="icono" data-borrar-entrada="${e.id}" aria-label="Borrar esta entrada">✕</button>
          </li>`).join("")}</ul></div>` : ""}`,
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
          <p class="ayuda">Guarda un archivo con todos los productos, el inventario, las ventas y los gastos (${n} registros). Guárdelo en <b>Archivos → iCloud Drive</b> o mándeselo por WhatsApp.</p>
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
  if (d.medio && !d.gastoMedio && !d.entradaMedio) { estado.medio = d.medio; return dibujar(); }
  if (d.registrar !== undefined) {
    const carrito = [...estado.carrito].map(([id, cantidad]) => {
      const p = datos.productos.find((x) => x.id === id);
      return { productoId: id, nombre: p.nombre, precio: p.precio, costo: p.costo ?? null, cantidad };
    });
    try {
      const v = nuevaVenta(carrito, estado.medio);
      registrarVenta(datos, v); guardar();
      estado.carrito.clear(); estado.medio = "efectivo";
      avisar(`Venta registrada: ${pesos(v.total)}`);
      navigator.vibrate?.(30);
    } catch (err) { avisar(err.message, true); }
    return dibujar();
  }
  if (d.borrarVenta) {
    const v = datos.ventas.find((x) => x.id === d.borrarVenta);
    if (v && confirm(`¿Borrar la venta de ${pesos(v.total)}? Úselo solo si se equivocó. Los productos vuelven al inventario.`)) {
      borrarVenta(datos, v.id); guardar(); avisar("Venta borrada");
    }
    return dibujar();
  }

  if (d.tipo) { estado.gasto.tipo = d.tipo; return marcar("[data-tipo]", d.tipo, "tipo"); }
  if (d.entradaMedio) { estado.entrada.medio = d.entradaMedio; return marcar("[data-entrada-medio]", d.entradaMedio, "entradaMedio"); }
  if (d.borrarEntrada) {
    const e = datos.entradas.find((x) => x.id === d.borrarEntrada);
    if (e && confirm(`¿Borrar la entrada de ${e.cantidad} ${e.nombre} (${pesos(e.costoTotal)})? Se quitan esas unidades y su gasto.`)) {
      borrarEntrada(datos, e.id); guardar(); avisar("Entrada borrada");
    }
    return dibujar();
  }
  if (d.gastoMedio) { estado.gasto.medio = d.gastoMedio; return marcar("[data-gasto-medio]", d.gastoMedio, "gastoMedio"); }
  if (d.borrarGasto) {
    const g = datos.gastos.find((x) => x.id === d.borrarGasto);
    const extra = g?.entradaId ? " También se quitan esas unidades del inventario." : "";
    if (g && confirm(`¿Borrar el gasto "${g.descripcion}" de ${pesos(g.monto)}?${extra}`)) {
      borrarGasto(datos, g.id); guardar(); avisar("Gasto borrado");
    }
    return dibujar();
  }

  if (d.periodo) { estado.periodo = d.periodo; return dibujar(); }

  if (d.editar) { estado.editando = d.editar; dibujar(); $("#h-producto")?.scrollIntoView({ behavior: "smooth" }); return; }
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
  if (e.target.id === "form-entrada") {
    try {
      const en = registrarEntrada(datos, { productoId: f.get("producto"), cantidad: f.get("cantidad"), costoTotal: f.get("total"), medio: estado.entrada.medio });
      guardar(); avisar(`${en.cantidad} ${en.nombre} · ${pesos(en.costoUnidad)} c/u`);
      dibujar();
    } catch (err) { avisar(err.message, true); }
    return;
  }
  if (e.target.id === "form-producto") {
    const nombre = String(f.get("nombre") ?? "").trim();
    const precio = leerPesos(f.get("precio"));
    const costo = leerPesos(f.get("costo"));
    const stock = leerPesos(f.get("stock")) ?? 0;
    const minimo = leerPesos(f.get("minimo")) ?? MINIMO_POR_DEFECTO;
    if (!nombre) return avisar("Escriba el nombre del producto", true);
    if (!precio) return avisar("Escriba el precio de venta", true);
    const repetido = activos().find((p) => p.nombre.toLowerCase() === nombre.toLowerCase() && p.id !== estado.editando);
    if (repetido) return avisar("Ya hay un producto con ese nombre", true);
    if (estado.editando) {
      const p = datos.productos.find((x) => x.id === estado.editando);
      Object.assign(p, { nombre, precio, costo, minimo });
      if (stock !== Math.max(p.stock ?? 0, 0)) ajustarStock(datos, p.id, stock);
    } else datos.productos.push({ id: nuevoId(), nombre, precio, costo, stock, minimo, activo: true });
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
  if (e.target.id === "e-cant" || e.target.id === "e-total") {
    const c = leerPesos($("#e-cant").value), t = leerPesos($("#e-total").value);
    $("#e-unidad").textContent = c && t ? `Cada una le cuesta ${pesos(Math.round(t / c))}.` : "El costo de cada una se calcula solo.";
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
