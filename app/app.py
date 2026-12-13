"""
GeObras - Aplicación web (Flask)
Inicio de sesión con roles (Usuario / Administrador), geovisor
e ingreso de reportes y encuestas de campo.

Ejecutar en la máquina virtual:
    cd ~/mv-geo/PF/app
    python3 app.py
y abrir http://localhost:5000
"""
import json
import os
from functools import wraps

import psycopg2
import psycopg2.extras
from flask import (Flask, render_template, request, redirect, url_for, flash, abort,
                   jsonify)
from flask_login import (LoginManager, UserMixin, login_user, logout_user,
                         login_required, current_user)
from werkzeug.security import check_password_hash

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("GEOBRAS_SECRET", "geobras-clave-academica-2026")

# Conexión a PostgreSQL/PostGIS. Dentro de la máquina virtual el puerto es 5432.
DB = {
    "host": os.environ.get("GEOBRAS_DB_HOST", "localhost"),
    "port": os.environ.get("GEOBRAS_DB_PORT", "5432"),
    "dbname": os.environ.get("GEOBRAS_DB_NAME", "geobras"),
    "user": os.environ.get("GEOBRAS_DB_USER", "user"),
    "password": os.environ.get("GEOBRAS_DB_PASSWORD", "user"),
}
# Servicio WMS de GeoServer (espacio de trabajo geobras)
WMS = os.environ.get("GEOBRAS_WMS", "http://localhost:8082/geoserver/geobras/wms")


def consultar(sql, parametros=None, uno=False):
    """Ejecuta un SELECT y devuelve las filas como diccionarios."""
    conexion = psycopg2.connect(**DB)
    try:
        with conexion.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cursor:
            cursor.execute(sql, parametros)
            return cursor.fetchone() if uno else cursor.fetchall()
    finally:
        conexion.close()


def ejecutar(sql, parametros=None):
    """Ejecuta un INSERT/UPDATE/DELETE, guarda los cambios y devuelve la fila de RETURNING."""
    conexion = psycopg2.connect(**DB)
    try:
        with conexion.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cursor:
            cursor.execute(sql, parametros)
            fila = cursor.fetchone() if cursor.description else None
        conexion.commit()
        return fila
    finally:
        conexion.close()


# Listas usadas en los formularios
TIPOS_REPORTE = ["Daño o fuga", "Avance o atraso de obra", "Queja de la comunidad",
                 "Afectación ambiental", "Riesgo o emergencia"]
SEVERIDADES = ["Baja", "Media", "Alta"]
METODOS = ["mapa", "coordenadas", "direccion", "gps", "area"]
ESTADOS = ["Recibido", "En atención", "Resuelto"]
FORMATOS = ["Social", "Ambiental", "Aseguramiento"]


# ---------------------------------------------------------------
# Inicio de sesión (Flask-Login)
# ---------------------------------------------------------------
login_manager = LoginManager(app)
login_manager.login_view = "login"
login_manager.login_message = "Inicia sesión para continuar."
login_manager.login_message_category = "aviso"


class Usuario(UserMixin):
    def __init__(self, fila):
        self.id = fila["id"]
        self.nombre = fila["nombre"]
        self.correo = fila["correo"]
        self.rol = fila["rol"]
        self.perfil = fila["perfil"]

    @property
    def es_admin(self):
        return self.rol == "Administrador"

    @property
    def puede_encuestar(self):
        """Las encuestas de campo las hacen los líderes de área y los administradores."""
        return self.es_admin or self.perfil.startswith("Líder")

    @property
    def formato_sugerido(self):
        for formato in FORMATOS:
            if formato.lower() in self.perfil.lower():
                return formato
        return FORMATOS[0]


@login_manager.user_loader
def cargar_usuario(usuario_id):
    fila = consultar("SELECT id, nombre, correo, rol, perfil FROM usuarios WHERE id = %s",
                     (usuario_id,), uno=True)
    return Usuario(fila) if fila else None


def solo_admin(vista):
    """Permite entrar solo a usuarios con rol Administrador."""
    @wraps(vista)
    def envoltura(*args, **kwargs):
        if not current_user.is_authenticated:
            return login_manager.unauthorized()
        if not current_user.es_admin:
            abort(403)
        return vista(*args, **kwargs)
    return envoltura


@app.template_filter("millones")
def millones(valor):
    """Valor en pesos mostrado en millones: 3383617005 -> $ 3.384 M"""
    if valor is None:
        return "—"
    return f"$ {valor / 1000000:,.0f} M".replace(",", ".")


@app.template_filter("miles")
def miles(numero):
    if numero is None:
        return "—"
    return f"{numero:,}".replace(",", ".")


def ir_al_panel():
    return redirect(url_for("admin" if current_user.es_admin else "usuario"))


# ---------------------------------------------------------------
# Rutas
# ---------------------------------------------------------------
@app.route("/")
def inicio():
    if current_user.is_authenticated:
        return ir_al_panel()
    return redirect(url_for("login"))


@app.route("/login", methods=["GET", "POST"])
def login():
    if current_user.is_authenticated:
        return ir_al_panel()
    if request.method == "POST":
        correo = request.form.get("correo", "").strip().lower()
        clave = request.form.get("clave", "")
        fila = consultar("""SELECT id, nombre, correo, rol, perfil, contrasena_hash
                            FROM usuarios WHERE lower(correo) = %s""", (correo,), uno=True)
        if fila and check_password_hash(fila["contrasena_hash"], clave):
            login_user(Usuario(fila))
            return ir_al_panel()
        flash("Correo o contraseña incorrectos.", "error")
    return render_template("login.html")


@app.route("/logout")
@login_required
def logout():
    logout_user()
    flash("Cerraste sesión.", "ok")
    return redirect(url_for("login"))


@app.route("/usuario")
@login_required
def usuario():
    # Reportes del usuario que inició sesión, por estado
    filas = consultar("""SELECT estado, count(*) AS n FROM reportes
                         WHERE usuario_id = %s GROUP BY estado""", (current_user.id,))
    mis_reportes = {f["estado"]: f["n"] for f in filas}
    proyectos = consultar("SELECT codigo, nombre FROM proyectos ORDER BY codigo")
    return render_template("usuario.html", mis_reportes=mis_reportes, wms=WMS,
                           tipos=TIPOS_REPORTE, severidades=SEVERIDADES, formatos=FORMATOS,
                           proyectos=proyectos)


@app.route("/admin")
@solo_admin
def admin():
    estados = {f["estado"]: f["n"] for f in
               consultar("SELECT estado, count(*) AS n FROM reportes GROUP BY estado")}
    roles = {f["rol"]: f["n"] for f in
             consultar("SELECT rol, count(*) AS n FROM usuarios GROUP BY rol")}
    proyectos = consultar("SELECT count(*) AS total, count(geom) AS ubicados FROM proyectos", uno=True)
    ubicados = consultar("""SELECT codigo, nombre FROM proyectos
                            WHERE geom IS NOT NULL ORDER BY codigo""")
    return render_template("admin.html", estados=estados, roles=roles, proyectos=proyectos,
                           wms=WMS, tipos=TIPOS_REPORTE, severidades=SEVERIDADES,
                           lista_estados=ESTADOS, ubicados=ubicados)


# ---------------------------------------------------------------
# API de ingreso de información (responde en JSON)
# ---------------------------------------------------------------
def punto_valido(datos):
    """Lee lat/lon del formulario y revisa que caigan dentro del Valle del Cauca."""
    try:
        lat, lon = float(datos.get("lat")), float(datos.get("lon"))
    except (TypeError, ValueError):
        return None, "Falta la ubicación del reporte."
    dentro = consultar("""SELECT EXISTS (SELECT 1 FROM municipios
                          WHERE ST_Within(ST_SetSRID(ST_MakePoint(%s, %s), 4326), geom)) AS ok""",
                       (lon, lat), uno=True)
    if not dentro["ok"]:
        return None, "La ubicación está fuera del Valle del Cauca."
    return (lon, lat), None


def proyecto_elegido(datos):
    """Proyecto que eligió quien reporta. None = el trigger asigna el más cercano."""
    codigo = (datos.get("proyecto") or "").strip()
    if not codigo:
        return None, None
    fila = consultar("SELECT id FROM proyectos WHERE codigo = %s", (codigo,), uno=True)
    if not fila:
        return None, "El proyecto elegido no existe."
    return fila["id"], None


def resumen_ubicacion(tabla, registro_id):
    """Municipio y proyecto más cercano que asignó el trigger."""
    return consultar(f"""SELECT t.id, m.nombre AS municipio, p.codigo AS proyecto,
                                p.nombre AS proyecto_nombre,
                                round(ST_Distance(t.geom::geography, p.geom::geography)) AS distancia_m
                         FROM {tabla} t
                         LEFT JOIN municipios m ON m.id = t.municipio_id
                         LEFT JOIN proyectos p ON p.id = t.proyecto_id
                         WHERE t.id = %s""", (registro_id,), uno=True)


@app.route("/api/reportes", methods=["POST"])
@login_required
def crear_reporte():
    datos = request.get_json(silent=True) or {}
    tipo, severidad = datos.get("tipo"), datos.get("severidad")
    metodo = datos.get("metodo")
    descripcion = (datos.get("descripcion") or "").strip()
    direccion = (datos.get("direccion") or "").strip()[:200] or None
    if tipo not in TIPOS_REPORTE or severidad not in SEVERIDADES or metodo not in METODOS:
        return jsonify(error="Revisa el tipo, la severidad y el método de ingreso."), 400
    if len(descripcion) < 5:
        return jsonify(error="Escribe una descripción corta de la novedad."), 400
    # Si quien reporta elige el proyecto, el trigger lo respeta; si no, asigna el más cercano
    proyecto_id, error = proyecto_elegido(datos)
    if error:
        return jsonify(error=error), 400

    if metodo == "area":
        # Polígono dibujado en el mapa: el punto del reporte se ubica dentro del área
        area = datos.get("area")
        if not area or area.get("type") != "Polygon" or len(area["coordinates"][0]) < 4:
            return jsonify(error="Dibuja un área de al menos tres vértices."), 400
        area_txt = json.dumps(area)
        fila = consultar("""SELECT ST_X(p) AS lon, ST_Y(p) AS lat FROM
                            (SELECT ST_PointOnSurface(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)) AS p) s""",
                         (area_txt,), uno=True)
        punto, error = punto_valido(fila)
        if error:
            return jsonify(error=error), 400
        nuevo = ejecutar("""INSERT INTO reportes (usuario_id, tipo, severidad, descripcion, direccion,
                                                  metodo_ingreso, proyecto_id, area, geom)
                            VALUES (%s, %s, %s, %s, %s, 'area', %s,
                                    ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326),
                                    ST_PointOnSurface(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)))
                            RETURNING id""",
                         (current_user.id, tipo, severidad, descripcion, direccion, proyecto_id,
                          area_txt, area_txt))
    else:
        punto, error = punto_valido(datos)
        if error:
            return jsonify(error=error), 400
        nuevo = ejecutar("""INSERT INTO reportes (usuario_id, tipo, severidad, descripcion, direccion,
                                                  metodo_ingreso, proyecto_id, geom)
                            VALUES (%s, %s, %s, %s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326))
                            RETURNING id""",
                         (current_user.id, tipo, severidad, descripcion, direccion, metodo,
                          proyecto_id, *punto))
    respuesta = resumen_ubicacion("reportes", nuevo["id"])
    respuesta["elegido"] = proyecto_id is not None
    return jsonify(respuesta), 201


@app.route("/api/encuestas", methods=["POST"])
@login_required
def crear_encuesta():
    if not current_user.puede_encuestar:
        abort(403)
    datos = request.get_json(silent=True) or {}
    formato = datos.get("formato")
    respuestas = datos.get("respuestas") or {}
    if formato not in FORMATOS or not isinstance(respuestas, dict) or not respuestas:
        return jsonify(error="Completa el formato y las respuestas de la encuesta."), 400
    punto, error = punto_valido(datos)
    if error:
        return jsonify(error=error), 400
    proyecto_id, error = proyecto_elegido(datos)
    if error:
        return jsonify(error=error), 400
    nuevo = ejecutar("""INSERT INTO encuestas (usuario_id, formato, respuestas, proyecto_id, geom)
                        VALUES (%s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326))
                        RETURNING id""",
                     (current_user.id, formato, json.dumps(respuestas, ensure_ascii=False),
                      proyecto_id, *punto))
    respuesta = resumen_ubicacion("encuestas", nuevo["id"])
    respuesta["elegido"] = proyecto_id is not None
    return jsonify(respuesta), 201


@app.route("/api/mis_reportes")
@login_required
def mis_reportes():
    """Reportes del usuario en GeoJSON, para dibujarlos en el mapa."""
    filas = consultar("""SELECT r.id, r.tipo, r.severidad, r.estado, r.descripcion, r.metodo_ingreso,
                                to_char(r.fecha_creacion, 'YYYY-MM-DD HH24:MI') AS fecha,
                                m.nombre AS municipio, p.codigo AS proyecto,
                                ST_AsGeoJSON(r.geom)::json AS punto,
                                ST_AsGeoJSON(r.area)::json AS area
                         FROM reportes r
                         LEFT JOIN municipios m ON m.id = r.municipio_id
                         LEFT JOIN proyectos p ON p.id = r.proyecto_id
                         WHERE r.usuario_id = %s ORDER BY r.fecha_creacion""", (current_user.id,))
    elementos = []
    for f in filas:
        propiedades = {k: v for k, v in f.items() if k not in ("punto", "area")}
        propiedades["area"] = f["area"]
        elementos.append({"type": "Feature", "geometry": f["punto"], "properties": propiedades})
    return jsonify(type="FeatureCollection", features=elementos)



# ---------------------------------------------------------------
# Visualizaciones y consultas del rol Usuario
# ---------------------------------------------------------------
@app.route("/api/reportes")
@login_required
def todos_los_reportes():
    """Todos los reportes (sin datos de quién reportó) para el mapa de calor y el clúster."""
    filas = consultar("""SELECT r.id, r.tipo, r.severidad, r.estado,
                                to_char(r.fecha_creacion, 'YYYY-MM-DD') AS fecha,
                                m.nombre AS municipio, p.codigo AS proyecto,
                                ST_AsGeoJSON(r.geom)::json AS geometria
                         FROM reportes r
                         LEFT JOIN municipios m ON m.id = r.municipio_id
                         LEFT JOIN proyectos p ON p.id = r.proyecto_id""")
    return jsonify(type="FeatureCollection", features=[
        {"type": "Feature", "geometry": f.pop("geometria"), "properties": f} for f in filas])


@app.route("/api/proyectos")
@login_required
def proyectos_geojson():
    """Proyectos con ubicación, para el mapa temático por estado e inversión."""
    filas = consultar("""SELECT p.codigo, p.nombre, p.tipo, p.fase, p.estado,
                                p.valor::float AS valor, p.poblacion, m.nombre AS municipio,
                                (SELECT count(*) FROM reportes r WHERE r.proyecto_id = p.id) AS reportes,
                                ST_AsGeoJSON(p.geom)::json AS geometria
                         FROM proyectos p LEFT JOIN municipios m ON m.id = p.municipio_id
                         WHERE p.geom IS NOT NULL ORDER BY p.codigo""")
    return jsonify(type="FeatureCollection", features=[
        {"type": "Feature", "geometry": f.pop("geometria"), "properties": f} for f in filas])


@app.route("/consultas")
@login_required
def consultas():
    # 1) Reportes por tipo y estado (gráfico de barras)
    por_tipo = consultar("""SELECT tipo,
                                   count(*) FILTER (WHERE estado = 'Recibido') AS recibido,
                                   count(*) FILTER (WHERE estado = 'En atención') AS atencion,
                                   count(*) FILTER (WHERE estado = 'Resuelto') AS resuelto
                            FROM reportes GROUP BY tipo ORDER BY count(*) DESC""")
    # 2) Tabla resumen por municipio y por proyecto
    por_municipio = consultar("""
        SELECT m.nombre AS nombre,
               (SELECT count(*) FROM proyectos p WHERE p.municipio_id = m.id) AS proyectos,
               count(r.id) AS total,
               count(r.id) FILTER (WHERE r.estado = 'Recibido') AS recibido,
               count(r.id) FILTER (WHERE r.estado = 'En atención') AS atencion,
               count(r.id) FILTER (WHERE r.estado = 'Resuelto') AS resuelto
        FROM municipios m LEFT JOIN reportes r ON r.municipio_id = m.id
        GROUP BY m.id
        HAVING count(r.id) > 0 OR (SELECT count(*) FROM proyectos p WHERE p.municipio_id = m.id) > 0
        ORDER BY total DESC, nombre""")
    por_proyecto = consultar("""
        SELECT p.codigo, p.nombre, m.nombre AS municipio,
               count(r.id) AS total,
               count(r.id) FILTER (WHERE r.estado = 'Recibido') AS recibido,
               count(r.id) FILTER (WHERE r.estado = 'En atención') AS atencion,
               count(r.id) FILTER (WHERE r.estado = 'Resuelto') AS resuelto
        FROM proyectos p
        JOIN reportes r ON r.proyecto_id = p.id
        LEFT JOIN municipios m ON m.id = p.municipio_id
        GROUP BY p.id, m.nombre ORDER BY total DESC""")
    # 3) Listado de proyectos (se filtra en el navegador)
    proyectos = consultar("""SELECT p.codigo, p.nombre, p.tipo, p.fase, p.estado, p.valor, p.poblacion,
                                    m.nombre AS municipio, p.geom IS NOT NULL AS ubicado
                             FROM proyectos p LEFT JOIN municipios m ON m.id = p.municipio_id
                             ORDER BY p.codigo""")
    return render_template("consultas.html", por_tipo=por_tipo, por_municipio=por_municipio,
                           por_proyecto=por_proyecto, proyectos=proyectos)



# ---------------------------------------------------------------
# Rol Administrador: modificar y eliminar reportes
# ---------------------------------------------------------------
@app.route("/api/admin/reportes")
@solo_admin
def admin_reportes():
    """Todos los reportes con quién los hizo, para gestionarlos."""
    filas = consultar("""SELECT r.id, r.tipo, r.severidad, r.estado, r.descripcion, r.metodo_ingreso,
                                to_char(r.fecha_creacion, 'YYYY-MM-DD HH24:MI') AS fecha,
                                to_char(r.fecha_modificacion, 'YYYY-MM-DD HH24:MI') AS modificado,
                                u.nombre AS usuario, u.perfil, m.nombre AS municipio,
                                p.codigo AS proyecto, ST_Y(r.geom) AS lat, ST_X(r.geom) AS lon,
                                ST_AsGeoJSON(r.area)::json AS area
                         FROM reportes r
                         JOIN usuarios u ON u.id = r.usuario_id
                         LEFT JOIN municipios m ON m.id = r.municipio_id
                         LEFT JOIN proyectos p ON p.id = r.proyecto_id
                         ORDER BY r.fecha_creacion DESC""")
    return jsonify(filas)


@app.route("/api/admin/reportes/<int:reporte_id>", methods=["PUT"])
@solo_admin
def admin_editar_reporte(reporte_id):
    """Edita un reporte. Si llegan lat/lon, lo mueve: el trigger recalcula municipio y proyecto."""
    datos = request.get_json(silent=True) or {}
    tipo, severidad, estado = datos.get("tipo"), datos.get("severidad"), datos.get("estado")
    descripcion = (datos.get("descripcion") or "").strip()
    if tipo not in TIPOS_REPORTE or severidad not in SEVERIDADES or estado not in ESTADOS:
        return jsonify(error="Revisa el tipo, la severidad y el estado."), 400
    if len(descripcion) < 5:
        return jsonify(error="La descripción es muy corta."), 400
    if datos.get("lat") is not None and datos.get("lon") is not None:
        punto, error = punto_valido(datos)
        if error:
            return jsonify(error=error), 400
        fila = ejecutar("""UPDATE reportes SET tipo = %s, severidad = %s, estado = %s, descripcion = %s,
                                  geom = ST_SetSRID(ST_MakePoint(%s, %s), 4326)
                           WHERE id = %s RETURNING id""",
                        (tipo, severidad, estado, descripcion, *punto, reporte_id))
    else:
        fila = ejecutar("""UPDATE reportes SET tipo = %s, severidad = %s, estado = %s, descripcion = %s
                           WHERE id = %s RETURNING id""",
                        (tipo, severidad, estado, descripcion, reporte_id))
    if not fila:
        return jsonify(error="El reporte no existe."), 404
    return jsonify(resumen_ubicacion("reportes", reporte_id))


@app.route("/api/admin/reportes/<int:reporte_id>", methods=["DELETE"])
@solo_admin
def admin_eliminar_reporte(reporte_id):
    fila = ejecutar("DELETE FROM reportes WHERE id = %s RETURNING id", (reporte_id,))
    if not fila:
        return jsonify(error="El reporte no existe."), 404
    return jsonify(eliminado=reporte_id)


@app.route("/api/admin/eliminar_periodo", methods=["POST"])
@solo_admin
def admin_eliminar_periodo():
    """Primero cuenta los reportes del periodo; solo borra si llega confirmar = true."""
    datos = request.get_json(silent=True) or {}
    desde, hasta, estado = datos.get("desde"), datos.get("hasta"), datos.get("estado") or None
    if not desde or not hasta or desde > hasta:
        return jsonify(error="Revisa las fechas del periodo."), 400
    if estado and estado not in ESTADOS:
        return jsonify(error="Estado no válido."), 400
    condicion = """fecha_creacion >= %s::date AND fecha_creacion < %s::date + 1
                   AND (%s::text IS NULL OR estado = %s)"""
    parametros = (desde, hasta, estado, estado)
    if not datos.get("confirmar"):
        fila = consultar(f"SELECT count(*) AS n FROM reportes WHERE {condicion}", parametros, uno=True)
        return jsonify(encontrados=fila["n"])
    fila = ejecutar(f"""WITH borrados AS (DELETE FROM reportes WHERE {condicion} RETURNING id)
                        SELECT count(*) AS n FROM borrados""", parametros)
    return jsonify(eliminados=fila["n"])


# ---------------------------------------------------------------
# Rol Administrador: visualizaciones espaciales
# ---------------------------------------------------------------
@app.route("/api/admin/influencia")
@solo_admin
def admin_influencia():
    """Reportes y encuestas dentro de un radio alrededor de un proyecto (ST_DWithin)."""
    codigo = request.args.get("proyecto", "")
    try:
        radio = max(100, min(int(request.args.get("radio", 1000)), 20000))
    except ValueError:
        return jsonify(error="Radio no válido."), 400
    proyecto = consultar("""SELECT id, codigo, nombre, ST_Y(geom) AS lat, ST_X(geom) AS lon,
                                   ST_AsGeoJSON(ST_Buffer(geom::geography, %s)::geometry, 6)::json AS area
                            FROM proyectos WHERE codigo = %s AND geom IS NOT NULL""",
                         (radio, codigo), uno=True)
    if not proyecto:
        return jsonify(error="Proyecto sin ubicación."), 404
    reportes = consultar("""SELECT r.id, r.tipo, r.estado, r.severidad,
                                   to_char(r.fecha_creacion, 'YYYY-MM-DD') AS fecha,
                                   ST_Y(r.geom) AS lat, ST_X(r.geom) AS lon,
                                   round(ST_Distance(r.geom::geography, p.geom::geography)) AS distancia_m
                            FROM reportes r, proyectos p
                            WHERE p.id = %s
                              AND ST_DWithin(r.geom::geography, p.geom::geography, %s)
                            ORDER BY distancia_m""", (proyecto["id"], radio))
    encuestas = consultar("""SELECT count(*) AS n FROM encuestas e, proyectos p
                             WHERE p.id = %s AND ST_DWithin(e.geom::geography, p.geom::geography, %s)""",
                          (proyecto["id"], radio), uno=True)
    return jsonify(proyecto=proyecto, radio=radio, reportes=reportes, encuestas=encuestas["n"])


@app.route("/api/admin/pendientes_municipio")
@solo_admin
def admin_pendientes_municipio():
    """Coropletas: reportes pendientes (recibidos + en atención) por municipio."""
    filas = consultar("""SELECT m.nombre,
                                count(r.id) FILTER (WHERE r.estado IN ('Recibido', 'En atención')) AS pendientes,
                                count(r.id) AS total,
                                ST_AsGeoJSON(ST_SimplifyPreserveTopology(m.geom, 0.002), 5)::json AS geometria
                         FROM municipios m LEFT JOIN reportes r ON r.municipio_id = m.id
                         GROUP BY m.id ORDER BY m.nombre""")
    return jsonify(type="FeatureCollection", features=[
        {"type": "Feature", "geometry": f.pop("geometria"), "properties": f} for f in filas])


# ---------------------------------------------------------------
# Rol Administrador: consultas alfanuméricas
# ---------------------------------------------------------------
@app.route("/admin/estadisticas")
@solo_admin
def estadisticas():
    # 1) Usuarios más activos y actividad por perfil
    usuarios = consultar("""SELECT * FROM (
                                SELECT u.nombre, u.rol, u.perfil,
                                       (SELECT count(*) FROM reportes r WHERE r.usuario_id = u.id) AS reportes,
                                       (SELECT count(*) FROM encuestas e WHERE e.usuario_id = u.id) AS encuestas
                                FROM usuarios u) t
                            ORDER BY reportes + encuestas DESC, nombre""")
    por_perfil = consultar("""SELECT * FROM (
                                  SELECT u.perfil, count(*) AS usuarios,
                                         (SELECT count(*) FROM reportes r JOIN usuarios x ON x.id = r.usuario_id
                                          WHERE x.perfil = u.perfil) AS reportes,
                                         (SELECT count(*) FROM encuestas e JOIN usuarios x ON x.id = e.usuario_id
                                          WHERE x.perfil = u.perfil) AS encuestas
                                  FROM usuarios u WHERE u.rol = 'Usuario' GROUP BY u.perfil) t
                              ORDER BY reportes + encuestas DESC""")
    # 2) Tendencia mensual por estado
    tendencia = consultar("""SELECT to_char(date_trunc('month', fecha_creacion), 'YYYY-MM') AS mes,
                                    count(*) FILTER (WHERE estado = 'Recibido') AS recibido,
                                    count(*) FILTER (WHERE estado = 'En atención') AS atencion,
                                    count(*) FILTER (WHERE estado = 'Resuelto') AS resuelto,
                                    count(*) AS total
                             FROM reportes GROUP BY 1 ORDER BY 1""")
    # 3) Tiempo promedio de atención (días entre el reporte y su solución)
    tiempos = consultar("""SELECT severidad, count(*) AS resueltos,
                                  round(avg(EXTRACT(EPOCH FROM fecha_modificacion - fecha_creacion) / 86400)::numeric, 1) AS dias
                           FROM reportes WHERE estado = 'Resuelto'
                           GROUP BY severidad ORDER BY array_position(ARRAY['Alta', 'Media', 'Baja'], severidad)""")
    tiempos_tipo = consultar("""SELECT tipo, count(*) AS resueltos,
                                       round(avg(EXTRACT(EPOCH FROM fecha_modificacion - fecha_creacion) / 86400)::numeric, 1) AS dias
                                FROM reportes WHERE estado = 'Resuelto'
                                GROUP BY tipo ORDER BY dias DESC""")
    return render_template("estadisticas.html", usuarios=usuarios, por_perfil=por_perfil,
                           tendencia=tendencia, tiempos=tiempos, tiempos_tipo=tiempos_tipo)


@app.errorhandler(403)
def prohibido(error):
    return render_template("error.html", codigo=403,
                           mensaje="Esta sección es solo para administradores."), 403


@app.errorhandler(404)
def no_encontrado(error):
    return render_template("error.html", codigo=404,
                           mensaje="La página que buscas no existe."), 404


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
