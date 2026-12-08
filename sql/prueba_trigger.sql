\pset pager off
-- Prueba: un reporte cerca de la PTAP Paila Arriba (Bugalagrande) sin indicar proyecto ni municipio
INSERT INTO reportes (tipo, severidad, descripcion, metodo_ingreso, geom)
VALUES ('Daño o fuga', 'Alta', 'Prueba del trigger: fuga en la aducción', 'mapa',
        ST_SetSRID(ST_MakePoint(-76.0400, 4.2410), 4326));

SELECT r.id, r.tipo, r.severidad, r.estado, m.nombre AS municipio, p.codigo, p.nombre AS proyecto_mas_cercano,
       round(ST_Distance(r.geom::geography, p.geom::geography)) AS distancia_m
FROM reportes r
JOIN municipios m ON m.id = r.municipio_id
JOIN proyectos p ON p.id = r.proyecto_id;
