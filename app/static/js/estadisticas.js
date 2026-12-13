// GeObras - Consultas alfanuméricas del rol Administrador (Chart.js)

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

function iniciarEstadisticas(tendencia, tiempos, porPerfil) {
  // ---------- 1) Tendencia mensual por estado (líneas) ----------
  const nombreMes = m => MESES[parseInt(m.slice(5, 7), 10) - 1] + " " + m.slice(2, 4);
  const linea = (etiqueta, campo, color, punteada) => ({
    label: etiqueta, data: tendencia.map(f => f[campo]), borderColor: color, backgroundColor: color,
    tension: 0.25, borderWidth: punteada ? 2 : 3, borderDash: punteada ? [6, 4] : [], pointRadius: 3
  });
  new Chart(document.getElementById("grafico-tendencia"), {
    type: "line",
    data: {
      labels: tendencia.map(f => nombreMes(f.mes)),
      datasets: [
        linea("Total", "total", "#0F2233", true),
        linea("Recibido", "recibido", "#B8860B"),
        linea("En atención", "atencion", "#D8692A"),
        linea("Resuelto", "resuelto", "#2E8452")
      ]
    },
    options: {
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      scales: { y: { beginAtZero: true, title: { display: true, text: "Reportes creados en el mes" } } },
      plugins: { legend: { position: "bottom", labels: { usePointStyle: true } } }
    }
  });

  // ---------- 2) Tiempo promedio de atención por severidad (barras) ----------
  const COLOR_SEVERIDAD = { "Alta": "#C23B33", "Media": "#D8692A", "Baja": "#B8860B" };
  new Chart(document.getElementById("grafico-tiempos"), {
    type: "bar",
    data: {
      labels: tiempos.map(t => `Severidad ${t.severidad.toLowerCase()}`),
      datasets: [{ label: "Días promedio", data: tiempos.map(t => Number(t.dias)),
                   backgroundColor: tiempos.map(t => COLOR_SEVERIDAD[t.severidad]) }]
    },
    options: {
      maintainAspectRatio: false,
      indexAxis: "y",
      scales: { x: { beginAtZero: true, title: { display: true, text: "Días" } } },
      plugins: { legend: { display: false } }
    }
  });

  // ---------- 3) Actividad por perfil (barras horizontales apiladas) ----------
  new Chart(document.getElementById("grafico-perfiles"), {
    type: "bar",
    data: {
      labels: porPerfil.map(p => `${p.perfil} (${p.usuarios})`),
      datasets: [
        { label: "Reportes", data: porPerfil.map(p => p.reportes), backgroundColor: "#1663B5" },
        { label: "Encuestas", data: porPerfil.map(p => p.encuestas), backgroundColor: "#2E8452" }
      ]
    },
    options: {
      maintainAspectRatio: false,
      indexAxis: "y",
      scales: { x: { stacked: true, beginAtZero: true }, y: { stacked: true } },
      plugins: { legend: { position: "bottom" } }
    }
  });
}
