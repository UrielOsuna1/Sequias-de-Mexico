"""
ETL - Monitor de Sequía en México
==================================

Fase 2 del proyecto: Extracción, Transformación y Carga (ETL).

FUENTE DE DATOS (Extracción)
-----------------------------
Los datos de origen provienen del monitoreo quincenal/mensual de sequía por
municipio en México (2003-2026), consolidado a partir de los reportes del
Monitor de Sequía de México (CONAGUA / SMN), y de la serie de temperatura
media nacional mensual usada para el modelo supervisado de temperatura.

Estos datos ya fueron consolidados desde los reportes originales (Excel
quincenales por municipio) en cuatro archivos JSON intermedios:
    - national.json    -> serie nacional agregada (1 valor por quincena)
    - entidades.json    -> serie por cada una de las 32 entidades
    - municipios.json   -> serie completa de 2,478 municipios (formato ancho)
    - temperatura.json  -> serie mensual de temperatura media nacional (°C)

Este script toma esos JSON como fuente de extracción y aplica un proceso
real de transformación (aplanado, limpieza de nulos y duplicados,
validación de tipos y rangos, generación de variables derivadas) y carga
en un almacén de datos relacional (SQLite), listo para ser consultado con
SQL y para alimentar el modelo de aprendizaje supervisado (Fase 3).

Ejecutar:
    python etl_sequias.py
"""

import json
import sqlite3
import logging
from pathlib import Path

import pandas as pd

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
log = logging.getLogger("etl_sequias")

# --------------------------------------------------------------------------
# Configuración de rutas
# --------------------------------------------------------------------------
DATA_DIR = Path(__file__).resolve().parent.parent / "data"
DB_PATH = Path(__file__).resolve().parent.parent / "sequias.db"

NIVEL_LABELS = {
    0: "Sin sequía",
    1: "D0 - Anormalmente seco",
    2: "D1 - Sequía moderada",
    3: "D2 - Sequía severa",
    4: "D3 - Sequía extrema",
    5: "D4 - Sequía excepcional",
}


# --------------------------------------------------------------------------
# 1) EXTRACCIÓN
# --------------------------------------------------------------------------
def extraer():
    """Lee los cuatro archivos JSON fuente y los deja como estructuras Python."""
    log.info("Extrayendo archivos fuente desde %s", DATA_DIR)

    with open(DATA_DIR / "national.json", encoding="utf-8") as f:
        nacional_raw = json.load(f)

    with open(DATA_DIR / "entidades.json", encoding="utf-8") as f:
        entidades_raw = json.load(f)

    with open(DATA_DIR / "municipios.json", encoding="utf-8") as f:
        municipios_raw = json.load(f)

    with open(DATA_DIR / "temperatura.json", encoding="utf-8") as f:
        temperatura_raw = json.load(f)

    log.info(
        "Extracción completa: %d registros nacionales, %d entidades, "
        "%d municipios x %d fechas, %d registros de temperatura",
        len(nacional_raw),
        len(entidades_raw),
        len(municipios_raw["municipios"]),
        len(municipios_raw["fechas"]),
        len(temperatura_raw),
    )
    return nacional_raw, entidades_raw, municipios_raw, temperatura_raw


# --------------------------------------------------------------------------
# 2) TRANSFORMACIÓN
# --------------------------------------------------------------------------
def transformar_nacional(nacional_raw):
    df = pd.DataFrame(nacional_raw)
    df["fecha"] = pd.to_datetime(df["fecha"], errors="coerce")

    n_antes = len(df)
    df = df.dropna(subset=["fecha", "avg"])
    df = df.drop_duplicates(subset=["fecha"])
    log.info("Nacional: %d -> %d registros tras limpiar nulos/duplicados", n_antes, len(df))

    df["avg"] = df["avg"].clip(0, 5)
    return df


def transformar_entidades(entidades_raw):
    filas = []
    for entidad, serie in entidades_raw.items():
        for punto in serie:
            filas.append({"entidad": entidad, **punto})
    df = pd.DataFrame(filas)
    df["fecha"] = pd.to_datetime(df["fecha"], errors="coerce")

    n_antes = len(df)
    df = df.dropna(subset=["fecha", "avg", "entidad"])
    df = df.drop_duplicates(subset=["entidad", "fecha"])
    log.info("Entidades: %d -> %d registros tras limpiar nulos/duplicados", n_antes, len(df))

    df["avg"] = df["avg"].clip(0, 5)
    return df


def transformar_municipios(municipios_raw):
    """
    Aplana el formato ancho (un municipio -> arreglo de niveles alineado a
    `fechas`) a formato largo (un registro por municipio y fecha), que es el
    formato funcional para cargarlo a una tabla relacional y para construir
    features de series de tiempo en el modelo supervisado.
    """
    fechas = pd.to_datetime(municipios_raw["fechas"])
    filas = []
    n_nulos_sentinela = 0

    for m in municipios_raw["municipios"]:
        niveles = m["s"]
        for fecha, nivel in zip(fechas, niveles):
            if nivel == -1:
                # -1 es el valor centinela usado en la fuente para "sin dato".
                # Se convierte explícitamente a nulo real (NaN) en vez de
                # dejarlo como -1, para no contaminar el modelo estadístico.
                n_nulos_sentinela += 1
                nivel = None
            filas.append(
                {
                    "cve_municipio": m["cve"],
                    "municipio": m["nombre"],
                    "entidad": m["entidad"],
                    "fecha": fecha,
                    "nivel": nivel,
                }
            )

    df = pd.DataFrame(filas)
    n_antes = len(df)

    log.info(
        "Municipios: %d registros con valor centinela -1 convertidos a nulo (%.3f%%)",
        n_nulos_sentinela,
        100 * n_nulos_sentinela / max(1, n_antes),
    )

    # Filas sin nivel (nulo real) se descartan del hecho principal: no aportan
    # información al modelo y distorsionarían promedios/entrenamiento.
    df_limpio = df.dropna(subset=["nivel"]).copy()
    df_limpio = df_limpio.drop_duplicates(subset=["cve_municipio", "fecha"])
    log.info(
        "Municipios: %d -> %d registros tras eliminar nulos y duplicados",
        n_antes,
        len(df_limpio),
    )

    df_limpio["nivel"] = df_limpio["nivel"].astype(int)
    # Validación de rango: el índice de severidad debe estar entre 0 (sin
    # sequía) y 5 (D4, excepcional). Cualquier valor fuera de rango se marca
    # como dato inválido y se descarta.
    rango_valido = df_limpio["nivel"].between(0, 5)
    n_invalidos = (~rango_valido).sum()
    if n_invalidos:
        log.warning("Municipios: %d registros con nivel fuera de rango, descartados", n_invalidos)
    df_limpio = df_limpio[rango_valido]

    df_limpio["nivel_label"] = df_limpio["nivel"].map(NIVEL_LABELS)
    df_limpio["anio"] = df_limpio["fecha"].dt.year
    df_limpio["mes"] = df_limpio["fecha"].dt.month

    return df_limpio


def transformar_temperatura(temperatura_raw):
    df = pd.DataFrame(temperatura_raw)
    df["fecha"] = pd.to_datetime(df["fecha"], errors="coerce")

    n_antes = len(df)
    df = df.dropna(subset=["fecha", "tempC"])
    df = df.drop_duplicates(subset=["fecha"])
    log.info("Temperatura: %d -> %d registros tras limpiar nulos/duplicados", n_antes, len(df))

    # Filtro de outliers evidentes (fuera del rango físicamente razonable
    # para una temperatura media mensual en México).
    rango_valido = df["tempC"].between(-10, 45)
    n_invalidos = (~rango_valido).sum()
    if n_invalidos:
        log.warning("Temperatura: %d registros fuera de rango físico, descartados", n_invalidos)
    df = df[rango_valido]

    df["anio"] = df["fecha"].dt.year
    df["mes"] = df["fecha"].dt.month
    return df


def construir_catalogo_municipios(municipios_raw):
    """Tabla de dimensión: catálogo único de municipios (cve, nombre, entidad)."""
    cat = pd.DataFrame(
        [{"cve_municipio": m["cve"], "municipio": m["nombre"], "entidad": m["entidad"]} for m in municipios_raw["municipios"]]
    )
    n_antes = len(cat)
    cat = cat.drop_duplicates(subset=["cve_municipio"])
    log.info("Catálogo de municipios: %d -> %d tras eliminar duplicados", n_antes, len(cat))
    return cat


# --------------------------------------------------------------------------
# 3) CARGA
# --------------------------------------------------------------------------
def cargar(dfs: dict):
    """Carga cada DataFrame transformado a una tabla en el almacén SQLite."""
    if DB_PATH.exists():
        DB_PATH.unlink()

    con = sqlite3.connect(DB_PATH)
    try:
        for nombre_tabla, df in dfs.items():
            df.to_sql(nombre_tabla, con, index=False, if_exists="replace")
            log.info("Cargado: tabla '%s' con %d filas", nombre_tabla, len(df))

        # Índices para acelerar las consultas típicas del dashboard y del
        # modelo (filtrar por municipio o por rango de fechas).
        con.execute("CREATE INDEX IF NOT EXISTS idx_lecturas_municipio ON lecturas_municipio(cve_municipio)")
        con.execute("CREATE INDEX IF NOT EXISTS idx_lecturas_fecha ON lecturas_municipio(fecha)")
        con.execute("CREATE INDEX IF NOT EXISTS idx_entidades_fecha ON lecturas_entidad(fecha, entidad)")
        con.commit()
    finally:
        con.close()

    log.info("Almacén de datos creado en: %s", DB_PATH)


# --------------------------------------------------------------------------
# Orquestación
# --------------------------------------------------------------------------
def main():
    nacional_raw, entidades_raw, municipios_raw, temperatura_raw = extraer()

    nacional = transformar_nacional(nacional_raw)
    entidades = transformar_entidades(entidades_raw)
    municipios = transformar_municipios(municipios_raw)
    temperatura = transformar_temperatura(temperatura_raw)
    catalogo = construir_catalogo_municipios(municipios_raw)

    cargar(
        {
            "serie_nacional": nacional,
            "lecturas_entidad": entidades,
            "lecturas_municipio": municipios,
            "temperatura_nacional": temperatura,
            "catalogo_municipios": catalogo,
        }
    )

    # Resumen final para el reporte de ETL
    log.info("=" * 60)
    log.info("RESUMEN DEL ETL")
    log.info("=" * 60)
    log.info("Serie nacional:        %d registros", len(nacional))
    log.info("Series por entidad:    %d registros (32 entidades)", len(entidades))
    log.info("Lecturas municipales:  %d registros (%d municipios)", len(municipios), catalogo.shape[0])
    log.info("Temperatura nacional:  %d registros", len(temperatura))


if __name__ == "__main__":
    main()
