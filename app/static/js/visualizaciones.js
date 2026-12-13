// GeObras - Visualizaciones espaciales del rol Usuario
// Mapa de calor y clúster de reportes, y mapa temático de proyectos por estado e inversión.

const COLOR_ESTADO_PROYECTO = {
  "En ejecución": "#1663B5",
  "Contratado": "#7B3294",
  "En proceso": "#B8860B",
  "En formulación": "#B8860B",
  "Terminado": "#2E8452",
  "Por confirmar": "#8A8A8A"
};

function radioPorInversion(valor) {
  // Símbolo proporcional: el área del círculo crece con la inversión
  return valor ? 4 + 3 * Math.sqrt(valor / 1e9) : 4;
}

function formatoMillones(valor) {
  return valor ? "$ " + Math.round(valor / 1e6).toLocaleString("es-CO") + " M" : "sin dato";
}

function iniciarVisualizaciones(mapa) {
  let datosReportes = null, datosProyectos = null;

  async function reportes() {
    if (!datosReportes) datosReportes = await (await fetch("/api/reportes")).json();
    return datosReportes;
  }
  async function proyectos() {
    if (!datosProyectos) datosProyectos = await (await fetch("/api/proyectos")).json();
    return datosProyectos;
  }

  // ---------- 1) Mapa de calor ----------
  const PESO = { "Baja": 0.4, "Media": 0.7, "Alta": 1 };
  const calor = L.heatLayer([], { radius: 25, blur: 20, maxZoom: 11, minOpacity: 0.35 });

  // ---------- 2) Clúster de reportes ----------
  const cluster = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 50 });

  // ---------- 3) Mapa temático de proyectos ----------
  const tematico = L.layerGroup();
  const capasProyecto = {};

  const cargadas = new Set();   // cada capa se llena una sola vez

  async function cargar(nombre) {
    if (cargadas.has(nombre)) return;
    cargadas.add(nombre);
    if (nombre === "calor") {
      const datos = await reportes();
      calor.setLatLngs(datos.features.map(f => {
        const [lon, lat] = f.geometry.coordinates;
        return [lat, lon, PESO[f.properties.severidad] || 0.5];
      }));
    }
    if (nombre === "cluster") {
      const datos = await reportes();
      cluster.addLayers(datos.features.map(f => {
        const p = f.properties;
        const [lon, lat] = f.geometry.coordinates;
        return L.circleMarker([lat, lon], {
          radius: 6, color: "#fff", weight: 1.5, fillOpacity: 1,
          fillColor: COLOR_ESTADO[p.estado] || "#555"
        }).bindPopup(`<b>#${p.id} · ${escapar(p.tipo)}</b><br>${escapar(p.estado)} · ${escapar(p.severidad)}` +
                     `<br><small>${escapar(p.fecha)} · ${escapar(p.municipio)} · ${escapar(p.proyecto)}</small>`);
      }));
    }
    if (nombre === "tematico") {
      const datos = await proyectos();
      // Los círculos grandes van primero para que los pequeños queden encima
      datos.features
        .sort((a, b) => (b.properties.valor || 0) - (a.properties.valor || 0))
        .forEach(f => {
          const p = f.properties;
          const [lon, lat] = f.geometry.coordinates;
          const capa = L.circleMarker([lat, lon], {
            radius: radioPorInversion(p.valor), color: "#fff", weight: 1.5, fillOpacity: 0.85,
            fillColor: COLOR_ESTADO_PROYECTO[p.estado] || "#8A8A8A"
          }).bindPopup(`<b>${escapar(p.codigo)}</b> ${escapar(p.nombre)}<br>` +
                       `${escapar(p.tipo)} · ${escapar(p.estado)} · ${escapar(p.fase)}<br>` +
                       `Inversión: ${formatoMillones(p.valor)}<br>` +
                       `Población: ${p.poblacion ? p.poblacion.toLocaleString("es-CO") : "sin dato"}<br>` +
                       `Municipio: ${escapar(p.municipio)} · Reportes: ${p.reportes}`);
          capasProyecto[p.codigo] = capa;
          tematico.addLayer(capa);
        });
    }
  }

  const capas = { calor: calor, cluster: cluster, tematico: tematico };
  mapa.controlCapas.addOverlay(calor, "Mapa de calor de reportes");
  mapa.controlCapas.addOverlay(cluster, "Clúster de reportes");
  mapa.controlCapas.addOverlay(tematico, "Proyectos por estado e inversión");

  // Los datos se cargan la primera vez que se prende cada capa
  mapa.on("overlayadd", e => {
    const nombre = Object.keys(capas).find(k => capas[k] === e.layer);
    if (nombre) cargar(nombre);
  });

  // ---------- Botones del panel ----------
  const botones = document.querySelectorAll("[data-capa]");
  const leyenda = document.getElementById("leyenda-tematico");

  function actualizarBotones() {
    botones.forEach(b => b.classList.toggle("activo", mapa.hasLayer(capas[b.dataset.capa])));
    if (leyenda) leyenda.hidden = !mapa.hasLayer(tematico);
  }
  botones.forEach(boton => {
    boton.addEventListener("click", async () => {
      const capa = capas[boton.dataset.capa];
      if (mapa.hasLayer(capa)) {
        mapa.removeLayer(capa);
      } else {
        await cargar(boton.dataset.capa);
        capa.addTo(mapa);
      }
      actualizarBotones();
    });
  });
  mapa.on("layeradd layerremove", actualizarBotones);

  // ---------- Ir a un proyecto desde el listado de Consultas (?proyecto=TR-15) ----------
  const codigo = new URLSearchParams(window.location.search).get("proyecto");
  if (codigo) {
    cargar("tematico").then(() => {
      const capa = capasProyecto[codigo];
      if (!capa) return;
      tematico.addTo(mapa);
      actualizarBotones();
      mapa.flyTo(capa.getLatLng(), 14);
      mapa.once("moveend", () => capa.openPopup());
    });
  }
}
