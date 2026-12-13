// GeObras - Consultas alfanuméricas del rol Usuario
// Gráfico de barras (Chart.js), tabla resumen y listado filtrable de proyectos.

function iniciarConsultas(porTipo) {
  // ---------- Gráfico de barras apiladas por estado ----------
  new Chart(document.getElementById("grafico-tipos"), {
    type: "bar",
    data: {
      // Etiquetas largas en dos líneas
      labels: porTipo.map(f => f.tipo.split(" ").reduce((lineas, palabra) => {
        const ultima = lineas[lineas.length - 1];
        if (ultima && (ultima + " " + palabra).length <= 12) lineas[lineas.length - 1] = ultima + " " + palabra;
        else lineas.push(palabra);
        return lineas;
      }, [])),
      datasets: [
        { label: "Recibido", data: porTipo.map(f => f.recibido), backgroundColor: "#B8860B" },
        { label: "En atención", data: porTipo.map(f => f.atencion), backgroundColor: "#D8692A" },
        { label: "Resuelto", data: porTipo.map(f => f.resuelto), backgroundColor: "#2E8452" }
      ]
    },
    options: {
      maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true, title: { display: true, text: "Reportes" } } },
      plugins: { legend: { position: "bottom" } }
    }
  });

  // ---------- Tabla resumen: por municipio o por proyecto ----------
  document.querySelectorAll(".selector button").forEach(boton => {
    boton.addEventListener("click", () => {
      document.querySelectorAll(".selector button").forEach(b => b.classList.toggle("activo", b === boton));
      document.getElementById("tabla-municipio").hidden = boton.dataset.tabla !== "municipio";
      document.getElementById("tabla-proyecto").hidden = boton.dataset.tabla !== "proyecto";
    });
  });

  // ---------- Listado filtrable de proyectos ----------
  const filas = [...document.querySelectorAll("#tabla-proyectos tbody tr")];
  const filtros = ["f-texto", "f-tipo", "f-estado", "f-municipio"].map(id => document.getElementById(id));

  function filtrar() {
    const [texto, tipo, estado, municipio] = filtros.map(f => f.value.trim().toLowerCase());
    let visibles = 0;
    filas.forEach(fila => {
      const ok = (!texto || fila.textContent.toLowerCase().includes(texto)) &&
                 (!tipo || fila.dataset.tipo.toLowerCase() === tipo) &&
                 (!estado || fila.dataset.estado.toLowerCase() === estado) &&
                 (!municipio || fila.dataset.municipio.toLowerCase() === municipio);
      fila.hidden = !ok;
      if (ok) visibles++;
    });
    document.getElementById("conteo-proyectos").textContent = `${visibles} de ${filas.length} proyectos`;
  }
  filtros.forEach(f => f.addEventListener("input", filtrar));
  filtrar();
}
