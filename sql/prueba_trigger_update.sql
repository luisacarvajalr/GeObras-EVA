-- ===========================================
-- GeObras - Prueba del trigger al MODIFICAR un reporte
-- Se ejecuta dentro de una transacción con ROLLBACK: muestra el resultado
-- y deja los datos de ejemplo como estaban.
-- Ejecutar después de 05_datos_ejemplo.sql
-- ===========================================
\pset pager off
BEGIN;

\echo '--- ANTES ---'
SELECT r.id, r.estado, m.nombre AS municipio, p.codigo AS proyecto,
       r.fecha_creacion, r.fecha_modificacion
FROM reportes r
JOIN municipios m ON m.id = r.municipio_id
JOIN proyectos p ON p.id = r.proyecto_id
WHERE r.id = 1;

-- 1) El administrador cambia el estado
UPDATE reportes SET estado = 'En atención' WHERE id = 1;

-- 2) El administrador mueve el reporte a otro sitio (vereda Paila Arriba, Bugalagrande)
UPDATE reportes SET geom = ST_SetSRID(ST_MakePoint(-76.0400, 4.2410), 4326) WHERE id = 1;

\echo '--- DESPUÉS ---'
SELECT r.id, r.estado, m.nombre AS municipio, p.codigo AS proyecto,
       r.fecha_creacion, r.fecha_modificacion
FROM reportes r
JOIN municipios m ON m.id = r.municipio_id
JOIN proyectos p ON p.id = r.proyecto_id
WHERE r.id = 1;

ROLLBACK;
