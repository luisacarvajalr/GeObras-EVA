# GeObras-EVA – Geovisor de obras de agua potable y saneamiento básico

Plataforma web para reportar novedades y hacer seguimiento a las obras de agua potable y saneamiento básico de **Vallecaucana de Aguas S.A. E.S.P.** en los municipios del Valle del Cauca.

Proyecto final del curso **Geoinformación en la Web** – Especialización en Geomática, Universidad del Valle, año 2026.

**Video de sustentación:** https://drive.google.com/drive/folders/1-tu0rPDATFYVpY7SIZFT7b2WyoZIpsda?usp=sharing

## Temática

Gestión, seguimiento y reporte de novedades de obras de acueducto, alcantarillado y plantas de tratamiento (PTAR). La comunidad y los equipos de campo reportan información georreferenciada, y la supervisión la revisa, corrige y analiza en mapas, tablas y gráficos.

## Roles

| Rol | Perfiles | Qué hace |
|---|---|---|
| Usuario | Comunidad, fontanero, líder social, líder ambiental, líder de aseguramiento | Reporta novedades y diligencia encuestas de campo |
| Administrador | Director técnico, apoyo a la supervisión, contratista/interventor | Revisa, corrige, cambia el estado y analiza los reportes |

## Tecnologías (código libre)

- **Base de datos:** PostgreSQL + PostGIS
- **Servidor de mapas:** GeoServer (WMS)
- **Servidor de aplicación:** Python + Flask + Flask-Login
- **Cliente web:** HTML, CSS, JavaScript, Leaflet, Chart.js
- **Geocodificación:** Nominatim (OpenStreetMap)
- **Entorno:** OSGeoLive 17 en VirtualBox

Arquitectura cliente-servidor: navegador → Flask y GeoServer → PostgreSQL/PostGIS.

## Estructura del repositorio

| Carpeta | Contenido |
|---|---|
| `app/` | Aplicación web en Flask: rutas, plantillas HTML, estilos y geovisor Leaflet |
| `sql/` | Scripts en orden: tablas, carga de capas, poblado, trigger, datos de ejemplo, ajuste de usuarios e ingreso por área |
| `sld/` | Estilos SLD de las capas publicadas en GeoServer |
| `datos/` | Fuentes de datos (los archivos no se suben, ver sección Datos) |
| `docs/` | Memoria, diagramas (ER y UML) y presentación |

## Datos

- **Municipios:** DANE, Marco Geoestadístico Nacional 2025, nivel municipio (`MGN_ADM_MPIO_GRAFICO`), filtrado al Valle del Cauca (42 municipios).
- **Proyectos:** inventario de 43 proyectos de Vallecaucana de Aguas, con autorización para uso académico.
- **Puntos de obra:** levantamientos GNSS de 7 proyectos (1.091 puntos).
- **Usuarios, reportes y encuestas:** datos ficticios (Ley 1581 de 2012).

Los shapefiles no están en el repositorio por su tamaño y porque son información de la empresa.

## Cómo ejecutarlo (OSGeoLive 17)

1. **Base de datos.** Crear la base `geobras` con PostGIS y ejecutar los scripts en orden (el 02 y el 03 se ejecutan desde la carpeta de datos):

   ```
   psql -U user -d geobras -f sql/01_crear_tablas.sql
   bash sql/02_cargar_capas.sh
   psql -U user -d geobras -f sql/03_poblar_tablas.sql
   psql -U user -d geobras -f sql/04_trigger_reportes.sql
   psql -U user -d geobras -f sql/05_datos_ejemplo.sql
   psql -U user -d geobras -f sql/06_ajuste_usuarios.sql
   psql -U user -d geobras -f sql/07_ingresos.sql
   psql -U user -d geobras -c "ALTER DATABASE geobras SET timezone TO 'America/Bogota';"
   ```

2. **GeoServer.** Espacio de trabajo `geobras`, almacén PostGIS `geobras_pg` (puerto 5432), capas `municipios`, `proyectos` y `puntos_obra` con los estilos de `sld/`, y grupo `geobras_mapa`.

3. **Aplicación.** Requiere Flask, psycopg2 y Flask-Login (`sudo apt install python3-flask-login`):

   ```
   cd app
   python3 app.py
   ```

   Abrir `http://localhost:5000`.

## Cuentas de prueba

Usuarios ficticios. Contraseña de todos: `geobras2026`

| Correo | Rol · Perfil |
|---|---|
| `admin@geobras.co` | Administrador · Director técnico |
| `supervision@geobras.co` | Administrador · Apoyo a la supervisión |
| `comunidad@ejemplo.co` | Usuario · Comunidad |
| `lcarmona@social.eva.gov.co` | Usuario · Líder social |
| `leonidas@aseguramiento.eva.gov.co` | Usuario · Líder de aseguramiento |

## Metodología

Scrum + Kanban (Scrumban) con sprints cortos (milestones) y [tablero en GitHub Projects](https://github.com/users/luisacarvajalr/projects/2). Cada requisito es una issue que se cierra con el commit del código y los pantallazos de la prueba.

## Estado

- **Sprint 1 terminado:** base de datos con PostGIS y trigger, capas publicadas en GeoServer, inicio de sesión por roles y geovisor base.
- **Sprint 2 terminado:** cinco formas de ingresar reportes (clic en el mapa, coordenadas, dirección, GPS y área dibujada), encuesta de campo para los líderes, mapa de calor, clúster, mapa temático y consultas con gráficos y tablas.
- **Sprint 3 terminado:** panel del administrador para editar, mover y eliminar reportes, eliminar por periodo, área de influencia de un proyecto, coropletas de pendientes y estadísticas. Probado el 16 de diciembre en un computador de la oficina.
- **Sprints 4 y 5 terminados:** memoria del proyecto, video de sustentación y README final.

Entregado el 19 de diciembre de 2026.

## Autora

Luisa Fernanda Carvajal R. – Ingeniera Topográfica
