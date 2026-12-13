// GeObras - Ingreso de información del rol Usuario
// Reportes por: clic en el mapa, coordenadas, dirección (Nominatim), GPS y área dibujada.
// Encuesta de campo con la ubicación del dispositivo.

const COLOR_ESTADO = { "Recibido": "#B8860B", "En atención": "#D8692A", "Resuelto": "#2E8452" };

// Preguntas de cada formato de encuesta
const PREGUNTAS = {
  Social: [
    { id: "familias_visitadas", texto: "Familias visitadas", numero: true },
    { id: "conocen_el_proyecto", texto: "¿La comunidad conoce el proyecto?", opciones: ["Sí", "No", "Parcialmente"] },
    { id: "inquietud_principal", texto: "Inquietud principal", opciones: ["Cortes de agua", "Empleo local", "Tarifas", "Accesos a predios"] }
  ],
  Ambiental: [
    { id: "manejo_escombros", texto: "Manejo de escombros", opciones: ["Adecuado", "Deficiente"] },
    { id: "fuente_hidrica_afectada", texto: "¿Hay fuente hídrica afectada?", opciones: ["Sí", "No"] },
    { id: "senalizacion", texto: "Señalización de la obra", opciones: ["Completa", "Incompleta"] }
  ],
  Aseguramiento: [
    { id: "prestador", texto: "Prestador del servicio", opciones: ["Junta de acción comunal", "Asociación de usuarios", "Empresa municipal"] },
    { id: "cobra_tarifa", texto: "¿Cobra tarifa?", opciones: ["Sí", "No"] },
    { id: "tiene_macromedidor", texto: "¿Tiene macromedidor?", opciones: ["Sí", "No"] }
  ]
};

// Evita que el texto escrito por un usuario se interprete como HTML
function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto == null ? "" : String(texto);
  return div.innerHTML;
}

async function enviarJson(url, datos) {
  const respuesta = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(datos)
  });
  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(cuerpo.error || "No se pudo guardar.");
  return cuerpo;
}

function mostrarResultado(caja, html, error) {
  caja.hidden = false;
  caja.className = "resultado" + (error ? " error" : "");
  caja.innerHTML = html;
}

function textoUbicacion(r) {
  const distancia = r.distancia_m == null ? "sin ubicación en el mapa" : `${Math.round(r.distancia_m)} m`;
  const etiqueta = r.elegido ? "Proyecto elegido" : "Proyecto más cercano";
  return `Municipio: <b>${escapar(r.municipio)}</b><br>` +
         `${etiqueta}: <b>${escapar(r.proyecto)}</b> – ${escapar(r.proyecto_nombre)} (${distancia})`;
}

function iniciarIngresos(mapa) {
  let pestana = "resumen";
  let metodo = null;
  let ubicacion = null;        // { lat, lon } del reporte
  let direccion = null;        // texto de Nominatim
  let vertices = [];           // vértices del área dibujada
  let ubicacionEncuesta = null;

  const pin = L.divIcon({ className: "pin-nuevo", html: "<span></span>", iconSize: [22, 22], iconAnchor: [11, 27] });
  const marcador = L.marker([0, 0], { icon: pin });
  const lineaArea = L.polyline([], { color: "#D8692A", dashArray: "6 4", weight: 2 });
  const poligonoArea = L.polygon([], { color: "#D8692A", weight: 2, fillOpacity: 0.25 });

  const cajaUbicacion = document.getElementById("ubicacion-reporte");
  const cajaResultado = document.getElementById("resultado-reporte");

  // ---------- Capa con los reportes del usuario ----------
  const capaMisReportes = L.layerGroup().addTo(mapa);
  mapa.controlCapas.addOverlay(capaMisReportes, "Mis reportes");

  async function cargarMisReportes() {
    const datos = await (await fetch("/api/mis_reportes")).json();
    capaMisReportes.clearLayers();
    datos.features.forEach(f => {
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      const color = COLOR_ESTADO[p.estado] || "#555";
      const popup = `<b>#${p.id} · ${escapar(p.tipo)}</b><br>${escapar(p.descripcion)}<br>` +
                    `<small>${escapar(p.estado)} · ${escapar(p.severidad)} · ${escapar(p.fecha)}<br>` +
                    `${escapar(p.municipio)} · ${escapar(p.proyecto)} · ingreso: ${escapar(p.metodo_ingreso)}</small>`;
      if (p.area) {
        L.geoJSON(p.area, { style: { color: color, weight: 2, fillOpacity: 0.2 } })
          .bindPopup(popup).addTo(capaMisReportes);
      }
      L.circleMarker([lat, lon], { radius: 6, color: "#fff", weight: 1.5, fillColor: color, fillOpacity: 1 })
        .bindPopup(popup).addTo(capaMisReportes);
    });
  }
  cargarMisReportes();

  // ---------- Pestañas del panel ----------
  document.querySelectorAll(".pestanas button").forEach(boton => {
    boton.addEventListener("click", () => {
      pestana = boton.dataset.pestana;
      document.querySelectorAll(".pestanas button").forEach(b => b.classList.toggle("activa", b === boton));
      document.querySelectorAll("[id^='pestana-']").forEach(s => { s.hidden = s.id !== "pestana-" + pestana; });
      limpiarSeleccion();
    });
  });

  // ---------- Métodos de ubicación del reporte ----------
  document.querySelectorAll(".metodos button").forEach(boton => {
    boton.addEventListener("click", () => {
      metodo = boton.dataset.metodo;
      document.querySelectorAll(".metodos button").forEach(b => b.classList.toggle("activo", b === boton));
      document.querySelectorAll(".detalle").forEach(d => { d.hidden = d.dataset.para !== metodo; });
      limpiarSeleccion();
    });
  });

  function limpiarSeleccion() {
    ubicacion = null; direccion = null; vertices = []; ubicacionEncuesta = null;
    marcador.remove(); lineaArea.remove(); poligonoArea.remove();
    cajaUbicacion.textContent = "Sin ubicación todavía";
    const cajaEnc = document.getElementById("ubicacion-encuesta");
    if (cajaEnc) cajaEnc.textContent = "Sin ubicación todavía";
  }

  function fijarUbicacion(lat, lon, texto) {
    ubicacion = { lat: lat, lon: lon };
    marcador.setLatLng([lat, lon]).addTo(mapa);
    cajaUbicacion.innerHTML = `${texto}<br><code>${lat.toFixed(5)}, ${lon.toFixed(5)}</code>`;
  }

  // 1) Clic en el mapa (también sirve para el área y para la encuesta)
  mapa.on("click", e => {
    const lat = e.latlng.lat, lon = e.latlng.lng;
    if (pestana === "reportar" && metodo === "mapa") {
      fijarUbicacion(lat, lon, "Ubicación marcada en el mapa");
    } else if (pestana === "reportar" && metodo === "area") {
      vertices.push([lat, lon]);
      poligonoArea.remove();
      lineaArea.setLatLngs(vertices).addTo(mapa);
      cajaUbicacion.textContent = `Área en dibujo: ${vertices.length} vértice(s)`;
    } else if (pestana === "encuesta") {
      fijarUbicacionEncuesta(lat, lon, "Ubicación marcada en el mapa");
    }
  });

  // 2) Coordenadas
  document.getElementById("ubicar-coordenadas").addEventListener("click", () => {
    const lat = parseFloat(document.getElementById("lat").value);
    const lon = parseFloat(document.getElementById("lon").value);
    if (isNaN(lat) || isNaN(lon) || lat < 3 || lat > 5.2 || lon < -77.7 || lon > -75.6) {
      cajaUbicacion.textContent = "Revisa las coordenadas: deben estar dentro del Valle del Cauca (latitud 3 a 5,2; longitud −77,7 a −75,6).";
      return;
    }
    fijarUbicacion(lat, lon, "Ubicación por coordenadas");
    mapa.flyTo([lat, lon], 14);
  });

  // 3) Dirección con Nominatim (OpenStreetMap)
  const listaResultados = document.getElementById("resultados-direccion");
  document.getElementById("buscar-direccion").addEventListener("click", async () => {
    const texto = document.getElementById("texto-direccion").value.trim();
    if (!texto) return;
    listaResultados.innerHTML = "<li>Buscando…</li>";
    const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=co" +
                "&accept-language=es&viewbox=-77.7,5.2,-75.6,3.0&bounded=1&q=" + encodeURIComponent(texto);
    try {
      const resultados = await (await fetch(url)).json();
      listaResultados.innerHTML = "";
      if (!resultados.length) {
        listaResultados.innerHTML = "<li>Sin resultados. Prueba con el municipio o la vereda.</li>";
        return;
      }
      resultados.forEach(r => {
        const item = document.createElement("li");
        item.innerHTML = `<button type="button">${escapar(r.display_name)}</button>`;
        item.querySelector("button").addEventListener("click", () => {
          const lat = parseFloat(r.lat), lon = parseFloat(r.lon);
          fijarUbicacion(lat, lon, escapar(r.display_name));
          direccion = r.display_name.slice(0, 200);
          mapa.flyTo([lat, lon], 15);
          listaResultados.innerHTML = "";
        });
        listaResultados.appendChild(item);
      });
    } catch (err) {
      listaResultados.innerHTML = "<li>No se pudo consultar Nominatim. Revisa la conexión a internet.</li>";
    }
  });

  // 4) GPS del dispositivo
  function pedirGps(alObtener, caja) {
    if (!navigator.geolocation) { caja.textContent = "Este navegador no permite usar la ubicación."; return; }
    caja.textContent = "Buscando tu ubicación…";
    navigator.geolocation.getCurrentPosition(
      pos => alObtener(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy),
      () => { caja.textContent = "No se pudo obtener la ubicación. Revisa el permiso del navegador o marca el punto en el mapa."; },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }
  document.getElementById("usar-gps").addEventListener("click", () => {
    pedirGps((lat, lon, precision) => {
      fijarUbicacion(lat, lon, `Ubicación del dispositivo (±${Math.round(precision)} m)`);
      mapa.flyTo([lat, lon], 15);
    }, cajaUbicacion);
  });

  // 5) Área afectada
  document.getElementById("terminar-area").addEventListener("click", () => {
    if (vertices.length < 3) { cajaUbicacion.textContent = "Marca al menos 3 vértices en el mapa."; return; }
    lineaArea.remove();
    poligonoArea.setLatLngs(vertices).addTo(mapa);
    cajaUbicacion.textContent = `Área lista: ${vertices.length} vértices`;
  });
  document.getElementById("borrar-area").addEventListener("click", limpiarSeleccion);

  // ---------- Enviar el reporte ----------
  document.getElementById("form-reporte").addEventListener("submit", async evento => {
    evento.preventDefault();
    const datos = {
      tipo: document.getElementById("tipo").value,
      severidad: document.getElementById("severidad").value,
      descripcion: document.getElementById("descripcion").value,
      metodo: metodo,
      direccion: direccion,
      proyecto: document.getElementById("proyecto-reporte").value
    };
    if (metodo === "area") {
      if (!mapa.hasLayer(poligonoArea)) {
        mostrarResultado(cajaResultado, "Dibuja el área y dale <b>Terminar área</b>.", true); return;
      }
      const anillo = vertices.map(v => [v[1], v[0]]);
      anillo.push(anillo[0]);
      datos.area = { type: "Polygon", coordinates: [anillo] };
    } else {
      if (!metodo || !ubicacion) {
        mostrarResultado(cajaResultado, "Primero elige cómo ubicar el reporte y marca la ubicación.", true); return;
      }
      datos.lat = ubicacion.lat; datos.lon = ubicacion.lon;
    }
    try {
      const r = await enviarJson("/api/reportes", datos);
      mostrarResultado(cajaResultado, `<b>Reporte #${r.id} guardado.</b><br>${textoUbicacion(r)}`);
      document.getElementById("form-reporte").reset();
      limpiarSeleccion();
      const conteo = document.getElementById("conteo-recibido");
      conteo.textContent = parseInt(conteo.textContent, 10) + 1;
      cargarMisReportes();
    } catch (err) {
      mostrarResultado(cajaResultado, escapar(err.message), true);
    }
  });

  // ---------- Encuesta de campo ----------
  const formEncuesta = document.getElementById("form-encuesta");
  if (!formEncuesta) return;   // el perfil no hace encuestas

  const cajaUbicEnc = document.getElementById("ubicacion-encuesta");
  const cajaResEnc = document.getElementById("resultado-encuesta");
  const selectFormato = document.getElementById("formato");
  const contPreguntas = document.getElementById("preguntas");

  function dibujarPreguntas() {
    contPreguntas.innerHTML = "";
    PREGUNTAS[selectFormato.value].forEach(p => {
      const campo = p.numero
        ? `<input id="p-${p.id}" type="number" min="0" required>`
        : `<select id="p-${p.id}">${p.opciones.map(o => `<option>${o}</option>`).join("")}</select>`;
      contPreguntas.insertAdjacentHTML("beforeend", `<label for="p-${p.id}">${p.texto}</label>${campo}`);
    });
  }
  selectFormato.addEventListener("change", dibujarPreguntas);
  dibujarPreguntas();

  function fijarUbicacionEncuesta(lat, lon, texto) {
    ubicacionEncuesta = { lat: lat, lon: lon };
    marcador.setLatLng([lat, lon]).addTo(mapa);
    cajaUbicEnc.innerHTML = `${texto}<br><code>${lat.toFixed(5)}, ${lon.toFixed(5)}</code>`;
  }

  document.getElementById("encuesta-gps").addEventListener("click", () => {
    pedirGps((lat, lon, precision) => {
      fijarUbicacionEncuesta(lat, lon, `Ubicación del dispositivo (±${Math.round(precision)} m)`);
      mapa.flyTo([lat, lon], 15);
    }, cajaUbicEnc);
  });

  formEncuesta.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (!ubicacionEncuesta) {
      mostrarResultado(cajaResEnc, "Falta la ubicación: usa el GPS o haz clic en el mapa.", true); return;
    }
    const respuestas = {};
    PREGUNTAS[selectFormato.value].forEach(p => {
      const valor = document.getElementById("p-" + p.id).value;
      respuestas[p.id] = p.numero ? parseInt(valor, 10) : valor;
    });
    const componente = document.getElementById("componente").value.trim();
    if (componente) respuestas.componente = componente;
    const obs = document.getElementById("observaciones").value.trim();
    if (obs) respuestas.observaciones = obs;
    try {
      const r = await enviarJson("/api/encuestas", {
        formato: selectFormato.value, respuestas: respuestas,
        proyecto: document.getElementById("proyecto-encuesta").value,
        lat: ubicacionEncuesta.lat, lon: ubicacionEncuesta.lon
      });
      mostrarResultado(cajaResEnc, `<b>Encuesta #${r.id} guardada.</b><br>${textoUbicacion(r)}`);
      L.marker([ubicacionEncuesta.lat, ubicacionEncuesta.lon],
               { icon: L.divIcon({ className: "pin-encuesta", iconSize: [14, 14] }) })
        .bindPopup(`Encuesta #${r.id} · ${escapar(selectFormato.value)}`).addTo(capaMisReportes);
      formEncuesta.reset();
      selectFormato.dispatchEvent(new Event("change"));
      limpiarSeleccion();
    } catch (err) {
      mostrarResultado(cajaResEnc, escapar(err.message), true);
    }
  });
}
