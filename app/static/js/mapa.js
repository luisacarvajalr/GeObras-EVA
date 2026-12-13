// GeObras - Geovisor base
// Mapa base de OpenStreetMap + capas WMS publicadas en GeoServer (espacio de trabajo geobras)

function crearMapa(idDiv, urlWms) {
  const mapa = L.map(idDiv);

  // Mapa base
  const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(mapa);

  // Opciones comunes para las capas WMS
  function capaWms(nombre) {
    return L.tileLayer.wms(urlWms, {
      layers: "geobras:" + nombre,
      format: "image/png",
      transparent: true,
      version: "1.1.1",
      attribution: "GeoServer GeObras"
    });
  }

  const municipios = capaWms("municipios").addTo(mapa);
  const puntosObra = capaWms("puntos_obra").addTo(mapa);
  const proyectos = capaWms("proyectos").addTo(mapa);

  // Control de capas y escala
  // El control queda guardado en el mapa para agregarle capas después
  mapa.controlCapas = L.control.layers(
    { "OpenStreetMap": osm },
    { "Municipios (DANE)": municipios, "Puntos de obra GNSS": puntosObra, "Proyectos": proyectos },
    { collapsed: false }
  ).addTo(mapa);
  L.control.scale({ imperial: false }).addTo(mapa);

  // Vista inicial: Valle del Cauca
  mapa.fitBounds([[3.09, -77.55], [5.05, -75.71]]);
  return mapa;
}
