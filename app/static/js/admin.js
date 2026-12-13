// GeObras - Funciones del rol Administrador
// Modificar (editar, mover, cambiar estado) y eliminar reportes; área de influencia
// de un proyecto (ST_DWithin) y coropletas de reportes pendientes por municipio.

const COLOR_ESTADO = { "Recibido": "#B8860B", "En atención": "#D8692A", "Resuelto": "#2E8452" };

function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto == null ? "" : String(texto);
  return div.innerHTML;
}

async function pedirJson(url, metodo, datos) {
  const opciones = { method: metodo || "GET" };
  if (datos) {
    opciones.headers = { "Content-Type": "application/json" };
    opciones.body = JSON.stringify(datos);
  }
  const respuesta = await fetch(url, opciones);
  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(cuerpo.error || "No se pudo completar la operación.");
  return cuerpo;
}

function mostrar(caja, html, error) {
  caja.hidden = false;
  caja.className = "resultado" + (error ? " error" : "");
  caja.innerHTML = html;
}

function iniciarAdmin(mapa) {
  let reportes = [];          // lista que llega de /api/admin/reportes
  let seleccionado = null;    // reporte abierto en el editor
  let nuevaUbicacion = null;  // { lat, lon } cuando se mueve el reporte
  const marcadores = {};

  // ---------- Pestañas ----------
  document.querySelectorAll(".pestanas button").forEach(boton => {
    boton.addEventListener("click", () => activarPestana(boton.dataset.pestana));
  });
  function activarPestana(nombre) {
    document.querySelectorAll(".pestanas button").forEach(b => b.classList.toggle("activa", b.dataset.pestana === nombre));
    document.querySelectorAll("[id^='pestana-']").forEach(s => { s.hidden = s.id !== "pestana-" + nombre; });
    if (nombre !== "influencia") capaInfluencia.clearLayers();
  }

  // ---------- Capa con todos los reportes ----------
  const capaReportes = L.layerGroup().addTo(mapa);
  mapa.controlCapas.addOverlay(capaReportes, "Todos los reportes");
  const pin = L.divIcon({ className: "pin-nuevo", html: "<span></span>", iconSize: [22, 22], iconAnchor: [11, 27] });
  const marcadorMover = L.marker([0, 0], { icon: pin, draggable: true });
  const capaArea = L.layerGroup().addTo(mapa);

  async function cargarReportes() {
    reportes = await pedirJson("/api/admin/reportes");
    capaReportes.clearLayers();
    reportes.forEach(r => {
      marcadores[r.id] = L.circleMarker([r.lat, r.lon], {
        radius: 5, color: "#fff", weight: 1, fillOpacity: 0.9, fillColor: COLOR_ESTADO[r.estado]
      }).bindTooltip(`#${r.id} · ${escapar(r.tipo)}`).on("click", () => {
        activarPestana("gestion");
        seleccionar(r.id, false);
      }).addTo(capaReportes);
    });
    actualizarIndicadores();
    dibujarLista();
    if (seleccionado) {
      const sigue = reportes.find(r => r.id === seleccionado.id);
      if (sigue) seleccionar(sigue.id, false); else cerrarEditor();
    }
  }

  function actualizarIndicadores() {
    const cuenta = estado => reportes.filter(r => r.estado === estado).length;
    document.getElementById("ind-recibido").textContent = cuenta("Recibido");
    document.getElementById("ind-atencion").textContent = cuenta("En atención");
    document.getElementById("ind-resuelto").textContent = cuenta("Resuelto");
  }

  // ---------- Lista filtrable ----------
  const lista = document.getElementById("lista-reportes");
  const filtroEstado = document.getElementById("filtro-estado");
  const filtroTexto = document.getElementById("filtro-texto");
  filtroEstado.addEventListener("change", dibujarLista);
  filtroTexto.addEventListener("input", dibujarLista);

  function dibujarLista() {
    const texto = filtroTexto.value.trim().toLowerCase();
    const visibles = reportes.filter(r =>
      (!filtroEstado.value || r.estado === filtroEstado.value) &&
      (!texto || `#${r.id} ${r.tipo} ${r.municipio} ${r.proyecto} ${r.usuario}`.toLowerCase().includes(texto)));
    document.getElementById("conteo-lista").textContent = `${visibles.length} de ${reportes.length} reportes`;
    lista.innerHTML = "";
    visibles.slice(0, 150).forEach(r => {
      const item = document.createElement("li");
      item.innerHTML = `<button type="button" class="${seleccionado && seleccionado.id === r.id ? "activo" : ""}">
          <span class="punto" style="background:${COLOR_ESTADO[r.estado]}"></span>
          <b>#${r.id}</b> ${escapar(r.tipo)}
          <small>${escapar(r.estado)} · ${escapar(r.municipio)} · ${escapar(r.fecha.slice(0, 10))}</small>
        </button>`;
      item.querySelector("button").addEventListener("click", () => seleccionar(r.id, true));
      lista.appendChild(item);
    });
  }

  // ---------- Editor de un reporte ----------
  const editor = document.getElementById("editor");
  const cajaResultado = document.getElementById("ed-resultado");

  function seleccionar(id, volar) {
    if (seleccionado && marcadores[seleccionado.id]) {
      marcadores[seleccionado.id].setStyle({ radius: 5, weight: 1, color: "#fff" });
    }
    seleccionado = reportes.find(r => r.id === id);
    if (!seleccionado) return;
    cancelarMover();
    editor.hidden = false;
    cajaResultado.hidden = true;
    document.getElementById("ed-confirmar").hidden = true;
    document.getElementById("ed-id").textContent = "#" + seleccionado.id;
    document.getElementById("ed-info").innerHTML =
      `${escapar(seleccionado.usuario)} (${escapar(seleccionado.perfil)}) · ${escapar(seleccionado.fecha)}<br>` +
      `Ingreso: ${escapar(seleccionado.metodo_ingreso)} · Modificado: ${escapar(seleccionado.modificado)}`;
    document.getElementById("ed-tipo").value = seleccionado.tipo;
    document.getElementById("ed-severidad").value = seleccionado.severidad;
    document.getElementById("ed-estado").value = seleccionado.estado;
    document.getElementById("ed-descripcion").value = seleccionado.descripcion;
    document.getElementById("ed-ubicacion").innerHTML =
      `${escapar(seleccionado.municipio)} · proyecto más cercano <b>${escapar(seleccionado.proyecto)}</b>`;
    const m = marcadores[seleccionado.id];
    m.setStyle({ radius: 10, weight: 3, color: "#0F2233" }).bringToFront();
    capaArea.clearLayers();
    if (seleccionado.area) L.geoJSON(seleccionado.area, { style: { color: "#D8692A", weight: 2, fillOpacity: 0.2 } }).addTo(capaArea);
    if (volar) mapa.flyTo([seleccionado.lat, seleccionado.lon], Math.max(mapa.getZoom(), 13));
    dibujarLista();
  }

  function cerrarEditor() {
    seleccionado = null;
    editor.hidden = true;
    capaArea.clearLayers();
    cancelarMover();
  }

  // Mover: el administrador arrastra el pin a la nueva ubicación
  const botonMover = document.getElementById("ed-mover");
  botonMover.addEventListener("click", () => {
    if (mapa.hasLayer(marcadorMover)) { cancelarMover(); return; }
    marcadorMover.setLatLng([seleccionado.lat, seleccionado.lon]).addTo(mapa);
    botonMover.textContent = "Cancelar movimiento";
    document.getElementById("ed-ubicacion").innerHTML = "Arrastra el pin naranja a la nueva ubicación y guarda.";
  });
  marcadorMover.on("dragend", () => {
    const p = marcadorMover.getLatLng();
    nuevaUbicacion = { lat: p.lat, lon: p.lng };
    document.getElementById("ed-ubicacion").innerHTML =
      `Nueva ubicación: <code>${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}</code>`;
  });
  function cancelarMover() {
    nuevaUbicacion = null;
    marcadorMover.remove();
    botonMover.textContent = "Mover en el mapa";
  }

  document.getElementById("form-editar").addEventListener("submit", async evento => {
    evento.preventDefault();
    const datos = {
      tipo: document.getElementById("ed-tipo").value,
      severidad: document.getElementById("ed-severidad").value,
      estado: document.getElementById("ed-estado").value,
      descripcion: document.getElementById("ed-descripcion").value
    };
    if (nuevaUbicacion) { datos.lat = nuevaUbicacion.lat; datos.lon = nuevaUbicacion.lon; }
    try {
      const r = await pedirJson(`/api/admin/reportes/${seleccionado.id}`, "PUT", datos);
      const movido = nuevaUbicacion ? " y movido" : "";
      await cargarReportes();
      mostrar(cajaResultado, `<b>Reporte #${r.id} actualizado${movido}.</b><br>` +
        `Municipio: <b>${escapar(r.municipio)}</b><br>Proyecto más cercano: <b>${escapar(r.proyecto)}</b> (${Math.round(r.distancia_m)} m)`);
    } catch (err) {
      mostrar(cajaResultado, escapar(err.message), true);
    }
  });

  // Eliminar un reporte (con confirmación en la misma página)
  document.getElementById("ed-eliminar").addEventListener("click", () => {
    document.getElementById("ed-confirmar").hidden = false;
  });
  document.getElementById("ed-no").addEventListener("click", () => {
    document.getElementById("ed-confirmar").hidden = true;
  });
  document.getElementById("ed-si").addEventListener("click", async () => {
    const id = seleccionado.id;
    try {
      await pedirJson(`/api/admin/reportes/${id}`, "DELETE");
      cerrarEditor();
      await cargarReportes();
      const aviso = document.getElementById("aviso-lista");
      mostrar(aviso, `<b>Reporte #${id} eliminado.</b>`);
      setTimeout(() => { aviso.hidden = true; }, 5000);
    } catch (err) {
      mostrar(cajaResultado, escapar(err.message), true);
    }
  });

  // ---------- Eliminar por periodo ----------
  const perConfirmar = document.getElementById("per-confirmar");
  const perAcepto = document.getElementById("per-acepto");
  const perEliminar = document.getElementById("per-eliminar");
  const perResultado = document.getElementById("per-resultado");
  function datosPeriodo() {
    return {
      desde: document.getElementById("per-desde").value,
      hasta: document.getElementById("per-hasta").value,
      estado: document.getElementById("per-estado").value
    };
  }
  document.getElementById("per-buscar").addEventListener("click", async () => {
    perResultado.hidden = true;
    try {
      const r = await pedirJson("/api/admin/eliminar_periodo", "POST", datosPeriodo());
      const d = datosPeriodo();
      document.getElementById("per-texto").innerHTML =
        `Se encontraron <b>${r.encontrados}</b> reportes ${d.estado ? "en estado <b>" + escapar(d.estado) + "</b> " : ""}` +
        `creados entre el ${escapar(d.desde)} y el ${escapar(d.hasta)}.`;
      perConfirmar.hidden = r.encontrados === 0;
      if (r.encontrados === 0) mostrar(perResultado, "No hay reportes en ese periodo.");
      perAcepto.checked = false;
      perEliminar.disabled = true;
      perEliminar.textContent = `Eliminar ${r.encontrados} reportes`;
    } catch (err) {
      mostrar(perResultado, escapar(err.message), true);
    }
  });
  perAcepto.addEventListener("change", () => { perEliminar.disabled = !perAcepto.checked; });
  perEliminar.addEventListener("click", async () => {
    try {
      const r = await pedirJson("/api/admin/eliminar_periodo", "POST", { ...datosPeriodo(), confirmar: true });
      perConfirmar.hidden = true;
      mostrar(perResultado, `<b>${r.eliminados} reportes eliminados.</b>`);
      await cargarReportes();
    } catch (err) {
      mostrar(perResultado, escapar(err.message), true);
    }
  });

  // ---------- Área de influencia (ST_DWithin) ----------
  const capaInfluencia = L.layerGroup().addTo(mapa);
  const infResultado = document.getElementById("inf-resultado");
  document.getElementById("inf-calcular").addEventListener("click", async () => {
    const codigo = document.getElementById("inf-proyecto").value;
    const radio = document.getElementById("inf-radio").value;
    try {
      const d = await pedirJson(`/api/admin/influencia?proyecto=${encodeURIComponent(codigo)}&radio=${radio}`);
      capaInfluencia.clearLayers();
      const zona = L.geoJSON(d.proyecto.area, {
        style: { color: "#1663B5", weight: 2, dashArray: "6 4", fillColor: "#1663B5", fillOpacity: 0.08 }
      }).addTo(capaInfluencia);
      L.circleMarker([d.proyecto.lat, d.proyecto.lon], { radius: 8, color: "#fff", weight: 2, fillColor: "#1663B5", fillOpacity: 1 })
        .bindTooltip(d.proyecto.codigo, { permanent: true, direction: "right" }).addTo(capaInfluencia);
      d.reportes.forEach(r => {
        L.circleMarker([r.lat, r.lon], { radius: 9, color: COLOR_ESTADO[r.estado], weight: 3, fill: false })
          .bindPopup(`<b>#${r.id} · ${escapar(r.tipo)}</b><br>${escapar(r.estado)} · ${r.distancia_m} m del proyecto`)
          .addTo(capaInfluencia);
      });
      mapa.fitBounds(zona.getBounds(), { padding: [30, 30] });

      const porEstado = estado => d.reportes.filter(r => r.estado === estado).length;
      infResultado.hidden = false;
      infResultado.innerHTML = `
        <p class="ubicacion"><b>${escapar(d.proyecto.codigo)}</b> – ${escapar(d.proyecto.nombre)}<br>
        Radio: ${d.radio.toLocaleString("es-CO")} m</p>
        <ul class="conteo">
          <li>Reportes en el área <b>${d.reportes.length}</b></li>
          <li><span class="punto recibido"></span>Recibidos <b>${porEstado("Recibido")}</b></li>
          <li><span class="punto atencion"></span>En atención <b>${porEstado("En atención")}</b></li>
          <li><span class="punto resuelto"></span>Resueltos <b>${porEstado("Resuelto")}</b></li>
          <li>Encuestas de campo <b>${d.encuestas}</b></li>
        </ul>
        <p class="ayuda">Más cercanos: ${d.reportes.slice(0, 5).map(r => `#${r.id} (${r.distancia_m} m)`).join(", ") || "ninguno"}</p>`;
    } catch (err) {
      mostrar(infResultado, escapar(err.message), true);
    }
  });

  // ---------- Coropletas de reportes pendientes por municipio ----------
  const CLASES = [
    { min: 0, max: 0, color: "#FFF5EB", texto: "0" },
    { min: 1, max: 2, color: "#FDD0A2", texto: "1 a 2" },
    { min: 3, max: 5, color: "#FDAE6B", texto: "3 a 5" },
    { min: 6, max: 9, color: "#F16913", texto: "6 a 9" },
    { min: 10, max: Infinity, color: "#A63603", texto: "10 o más" }
  ];
  const colorClase = n => CLASES.find(c => n >= c.min && n <= c.max).color;
  let coropletas = null;
  const botonPendientes = document.getElementById("pen-mostrar");
  botonPendientes.addEventListener("click", async () => {
    if (coropletas && mapa.hasLayer(coropletas)) {
      mapa.removeLayer(coropletas);
      botonPendientes.textContent = "Mostrar coropletas";
      return;
    }
    if (!coropletas) {
      const datos = await pedirJson("/api/admin/pendientes_municipio");
      coropletas = L.geoJSON(datos, {
        style: f => ({ color: "#7A4A2A", weight: 0.8, fillColor: colorClase(f.properties.pendientes), fillOpacity: 0.8 }),
        onEachFeature: (f, capa) => capa.bindTooltip(
          `<b>${escapar(f.properties.nombre)}</b><br>Pendientes: ${f.properties.pendientes} de ${f.properties.total}`, { sticky: true })
      });
      mapa.controlCapas.addOverlay(coropletas, "Pendientes por municipio");
      const leyenda = document.getElementById("pen-leyenda");
      leyenda.innerHTML = "<p><b>Reportes pendientes</b></p><ul>" +
        CLASES.map(c => `<li><span class="cuadro" style="background:${c.color}"></span>${c.texto}</li>`).join("") + "</ul>";
      const top = datos.features.map(f => f.properties).sort((a, b) => b.pendientes - a.pendientes).slice(0, 5);
      const cajaTop = document.getElementById("pen-top");
      cajaTop.innerHTML = "<h2>Municipios con más pendientes</h2><ul class='conteo'>" +
        top.map(p => `<li>${escapar(p.nombre)} <b>${p.pendientes}</b></li>`).join("") + "</ul>";
    }
    coropletas.addTo(mapa);
    capaReportes.eachLayer(c => c.bringToFront());   // los puntos quedan encima de los polígonos
    mapa.fitBounds(coropletas.getBounds());
    botonPendientes.textContent = "Ocultar coropletas";
    document.getElementById("pen-leyenda").hidden = false;
    document.getElementById("pen-top").hidden = false;
  });

  cargarReportes();
}
