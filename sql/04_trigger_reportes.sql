-- ===========================================
-- GeObras - Trigger de reportes y encuestas (como en el Taller 3)
-- Al insertar o modificar un reporte o encuesta, la base de datos:
--   1. Asigna el municipio donde cae el punto (ST_Within)
--   2. Asigna el proyecto más cercano si el usuario no lo eligió,
--      o lo recalcula si el administrador mueve el punto (operador <->)
--   3. Actualiza la fecha de modificación
-- Ejecutar: psql -U user -d geobras -f ~/mv-geo/PF/sql/04_trigger_reportes.sql
-- ===========================================

CREATE OR REPLACE FUNCTION fn_completar_ubicacion()
RETURNS TRIGGER AS $$
BEGIN
  -- 1. Municipio donde cae el punto
  SELECT m.id INTO NEW.municipio_id
  FROM municipios m
  WHERE ST_Within(NEW.geom, m.geom)
  LIMIT 1;

  -- 2. Proyecto más cercano (si no viene asignado o si se movió el punto)
  IF NEW.proyecto_id IS NULL
     OR (TG_OP = 'UPDATE' AND NOT ST_Equals(NEW.geom, OLD.geom)) THEN
    SELECT p.id INTO NEW.proyecto_id
    FROM proyectos p
    WHERE p.geom IS NOT NULL
    ORDER BY p.geom <-> NEW.geom
    LIMIT 1;
  END IF;

  -- 3. Fecha de modificación (solo la tabla reportes tiene esta columna)
  IF TG_TABLE_NAME = 'reportes' AND TG_OP = 'UPDATE' THEN
    NEW.fecha_modificacion := now();
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tg_reportes_ubicacion ON reportes;
CREATE TRIGGER tg_reportes_ubicacion
BEFORE INSERT OR UPDATE ON reportes
FOR EACH ROW EXECUTE PROCEDURE fn_completar_ubicacion();

DROP TRIGGER IF EXISTS tg_encuestas_ubicacion ON encuestas;
CREATE TRIGGER tg_encuestas_ubicacion
BEFORE INSERT OR UPDATE ON encuestas
FOR EACH ROW EXECUTE PROCEDURE fn_completar_ubicacion();
