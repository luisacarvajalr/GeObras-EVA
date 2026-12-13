-- ===========================================
-- GeObras - Ajustes para los ingresos del Sprint 2
-- 1) Columna de polígono para el "área afectada" de un reporte
-- 2) Nuevo método de ingreso 'area'
-- Ejecutar: psql -U user -d geobras -f ~/mv-geo/PF/sql/07_ingresos.sql
-- ===========================================
\pset pager off

-- Área afectada dibujada por el usuario (el punto del reporte queda dentro del área)
ALTER TABLE reportes ADD COLUMN IF NOT EXISTS area geometry(Polygon, 4326);
CREATE INDEX IF NOT EXISTS idx_reportes_area ON reportes USING GIST (area);

-- Métodos de ingreso permitidos
ALTER TABLE reportes DROP CONSTRAINT IF EXISTS reportes_metodo_ingreso_check;
ALTER TABLE reportes ADD CONSTRAINT reportes_metodo_ingreso_check
  CHECK (metodo_ingreso IN ('mapa', 'coordenadas', 'direccion', 'gps', 'area'));

-- Verificación
SELECT column_name, udt_name FROM information_schema.columns
WHERE table_name = 'reportes' AND column_name IN ('geom', 'area');
