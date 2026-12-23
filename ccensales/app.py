"""Aplicación web. Ejecución: python -m ccensales.app"""
import threading
from contextlib import closing

from flask import Flask, jsonify, render_template, request, send_file

from . import excel, ine

MAX_MUNICIPIOS = 500


def crear_app(bd=ine.BD):
    app = Flask(__name__)
    app.json.sort_keys = False
    cerrojo = threading.Lock()

    @app.errorhandler(ine.ErrorINE)
    def error_ine(e):
        return jsonify(error=str(e)), 503

    @app.errorhandler(ValueError)
    def error_valor(e):
        return jsonify(error=str(e)), 400

    def peticion():
        datos = request.get_json(silent=True)
        if not isinstance(datos, dict):
            raise ValueError("Petición no válida.")
        return datos

    def lista(datos, campo):
        valores = datos.get(campo)
        if not isinstance(valores, list) or not valores or not all(isinstance(v, str) for v in valores):
            raise ValueError("Indica al menos un municipio.")
        if len(valores) > MAX_MUNICIPIOS:
            raise ValueError(f"El máximo es de {MAX_MUNICIPIOS} municipios por consulta.")
        return valores

    def consultar(conexion):
        datos = peticion()
        info = ine.estado(conexion)
        anio = datos.get("anio", info["anios"][0])
        if anio not in info["anios"]:
            raise ValueError("No hay datos para ese año.")
        return ine.secciones(conexion, lista(datos, "codigos"), anio), anio, info["descarga"]

    @app.get("/")
    def inicio():
        return render_template("index.html")

    @app.get("/api/estado")
    def estado():
        with closing(ine.conectar(bd)) as c:
            return jsonify(ine.estado(c))

    @app.post("/api/actualizar")
    def actualizar():
        if not cerrojo.acquire(blocking=False):
            return jsonify(error="Ya hay una descarga en curso."), 409
        try:
            ine.actualizar(bd)
        finally:
            cerrojo.release()
        return estado()

    @app.post("/api/buscar")
    def buscar():
        textos = lista(peticion(), "municipios")
        with closing(ine.conectar(bd)) as c:
            salida = []
            for texto in textos:
                exacta, candidatos = ine.buscar(c, texto)
                salida.append({"texto": texto, "exacta": exacta, "candidatos": candidatos})
            return jsonify(salida)

    @app.post("/api/secciones")
    def secciones():
        with closing(ine.conectar(bd)) as c:
            municipios, anio, _ = consultar(c)
            return jsonify(anio=anio, municipios=municipios)

    @app.post("/api/excel")
    def descargar_excel():
        with closing(ine.conectar(bd)) as c:
            municipios, anio, descarga = consultar(c)
        return send_file(excel.crear(municipios, anio, descarga), as_attachment=True,
                         download_name=f"secciones_censales_{anio}.xlsx",
                         mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")

    return app


if __name__ == "__main__":
    crear_app().run(host="127.0.0.1", port=5000)
