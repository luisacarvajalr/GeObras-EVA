-- ===========================================
-- GeObras - Paso de las capas cargadas a las tablas del modelo
-- Ejecutar desde la carpeta DATOS:
--   cd ~/mv-geo/PF/DATOS
--   psql -U user -d geobras -f ../sql/03_poblar_tablas.sql
-- ===========================================

\pset pager off

-- 1. Municipios del Valle del Cauca (código de departamento 76)
INSERT INTO municipios (nombre, cod_dane, geom)
SELECT mpio_cnmbr, mpio_cdpmp, ST_Multi(geom)
FROM tmp_mgn_mpio
WHERE dpto_ccdgo = '76';

-- 2. Proyectos desde el inventario (CSV)
CREATE TEMP TABLE tmp_proyectos (
  codigo text, nombre text, municipio text, vereda text, fase text, tipo text,
  contrato text, valor numeric, estado text, poblacion integer,
  lat double precision, lon double precision
);
\copy tmp_proyectos FROM 'proyectos.csv' WITH (FORMAT csv, HEADER true, ENCODING 'UTF8')

INSERT INTO proyectos (codigo, nombre, contrato, tipo, fase, estado, valor, poblacion, vereda, geom)
SELECT codigo, nombre, NULLIF(contrato, ''), tipo, fase, estado, valor, poblacion, NULLIF(vereda, ''),
       CASE WHEN lat IS NOT NULL THEN ST_SetSRID(ST_MakePoint(lon, lat), 4326) END
FROM tmp_proyectos;

-- 3. Puntos GNSS asociados a su proyecto
INSERT INTO puntos_obra (proyecto_id, nombre, descripcion, elevacion, rms, geom)
SELECT p.id, g.nombre, NULLIF(g.descrip, ''), g.elev_m, g.rms_m, g.geom
FROM tmp_gnss_guabas g, proyectos p WHERE p.codigo = 'TR-02'
UNION ALL
SELECT p.id, g.nombre, NULLIF(g.descrip, ''), g.elev_m, g.rms_m, g.geom
FROM tmp_gnss_la_union g, proyectos p WHERE p.codigo = 'TR-14'
UNION ALL
SELECT p.id, g.nombre, NULLIF(g.descrip, ''), g.elev_m, g.rms_m, g.geom
FROM tmp_gnss_paila_arriba g, proyectos p WHERE p.codigo = 'TR-15'
UNION ALL
SELECT p.id, g.nombre, NULLIF(g.descrip, ''), g.elev_m, g.rms_m, g.geom
FROM tmp_gnss_puente_rojo g, proyectos p WHERE p.codigo = 'IN-01'
UNION ALL
SELECT p.id, g.nombre, NULLIF(g.descrip, ''), g.elev_m, g.rms_m, g.geom
FROM tmp_gnss_la_voragine g, proyectos p WHERE p.codigo = 'IN-02'
UNION ALL
SELECT p.id, g.nombre, NULLIF(g.descrip, ''), g.elev_m, g.rms_m, g.geom
FROM tmp_gnss_puente_palo g, proyectos p WHERE p.codigo = 'IN-03'
UNION ALL
SELECT p.id, g.nombre, NULLIF(g.descrip, ''), g.elev_m, g.rms_m, g.geom
FROM tmp_gnss_el_carmelo g, proyectos p WHERE p.codigo = 'IN-04';

-- 4. Proyectos internos sin coordenada: se ubican en el centro de sus puntos GNSS
UPDATE proyectos p
SET geom = (SELECT ST_Centroid(ST_Collect(ST_Force2D(o.geom)))
            FROM puntos_obra o WHERE o.proyecto_id = p.id)
WHERE p.geom IS NULL
  AND EXISTS (SELECT 1 FROM puntos_obra o WHERE o.proyecto_id = p.id);

-- 5. Municipio de cada proyecto: por ubicación (ST_Within) o, si no tiene, por nombre
UPDATE proyectos p
SET municipio_id = m.id
FROM municipios m
WHERE ST_Within(p.geom, m.geom);

UPDATE proyectos p
SET municipio_id = m.id
FROM tmp_proyectos t, municipios m
WHERE p.codigo = t.codigo AND p.municipio_id IS NULL
  AND upper(t.municipio) = m.nombre;

-- 6. Borrar las tablas de carga
DROP TABLE tmp_mgn_mpio, tmp_gnss_guabas, tmp_gnss_la_union, tmp_gnss_paila_arriba,
           tmp_gnss_la_voragine, tmp_gnss_puente_rojo, tmp_gnss_puente_palo, tmp_gnss_el_carmelo;

-- 7. Verificación
SELECT 'municipios' AS tabla, count(*) FROM municipios
UNION ALL SELECT 'proyectos', count(*) FROM proyectos
UNION ALL SELECT 'proyectos con ubicación', count(*) FROM proyectos WHERE geom IS NOT NULL
UNION ALL SELECT 'puntos_obra', count(*) FROM puntos_obra;

SELECT p.codigo, p.nombre, m.nombre AS municipio, count(o.id) AS puntos_gnss
FROM proyectos p
LEFT JOIN municipios m ON m.id = p.municipio_id
LEFT JOIN puntos_obra o ON o.proyecto_id = p.id
GROUP BY p.codigo, p.nombre, m.nombre
ORDER BY p.codigo;
