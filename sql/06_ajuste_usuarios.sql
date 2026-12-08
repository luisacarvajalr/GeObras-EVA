-- ===========================================
-- GeObras - Ajuste de usuarios de prueba
-- Correo genérico para la comunidad, líderes de cada área técnica y nombres de los administradores.
-- Nombres ficticios (Ley 1581 de 2012). La contraseña sigue siendo geobras2026.
-- Ejecutar: psql -U user -d geobras -f ~/mv-geo/PF/sql/06_ajuste_usuarios.sql
-- ===========================================
\pset pager off

UPDATE usuarios SET correo = 'comunidad@ejemplo.co'
WHERE correo = 'marta@ejemplo.co';

UPDATE usuarios SET nombre = 'Leidy Carmona', correo = 'lcarmona@social.eva.gov.co', perfil = 'Líder social'
WHERE correo = 'paola@ejemplo.co';

UPDATE usuarios SET nombre = 'Angela Osorio', correo = 'angela@ambiental.eva.gov.co', perfil = 'Líder ambiental'
WHERE correo = 'andres@ejemplo.co';

UPDATE usuarios SET nombre = 'Leónidas Fonseca', correo = 'leonidas@aseguramiento.eva.gov.co', perfil = 'Líder de aseguramiento'
WHERE correo = 'camila@ejemplo.co';

-- Administradores: director técnico y apoyo a la supervisión
UPDATE usuarios SET nombre = 'Diego Calderón'
WHERE correo = 'admin@geobras.co';

UPDATE usuarios SET nombre = 'Luisa Carvajal'
WHERE correo = 'supervision@geobras.co';

-- Verificación
SELECT id, nombre, correo, rol, perfil FROM usuarios ORDER BY id;
