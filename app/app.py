"""
GeObras - Aplicación web (Flask)
Inicio de sesión con roles (Usuario / Administrador) y geovisor base.

Ejecutar en la máquina virtual:
    cd ~/mv-geo/PF/app
    python3 app.py
y abrir http://localhost:5000
"""
import os
from functools import wraps

import psycopg2
import psycopg2.extras
from flask import Flask, render_template, request, redirect, url_for, flash, abort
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
    return render_template("usuario.html", mis_reportes=mis_reportes, wms=WMS)


@app.route("/admin")
@solo_admin
def admin():
    estados = {f["estado"]: f["n"] for f in
               consultar("SELECT estado, count(*) AS n FROM reportes GROUP BY estado")}
    roles = {f["rol"]: f["n"] for f in
             consultar("SELECT rol, count(*) AS n FROM usuarios GROUP BY rol")}
    proyectos = consultar("SELECT count(*) AS total, count(geom) AS ubicados FROM proyectos", uno=True)
    return render_template("admin.html", estados=estados, roles=roles,
                           proyectos=proyectos, wms=WMS)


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
