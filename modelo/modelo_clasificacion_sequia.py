"""
Modelo de Aprendizaje Supervisado - Clasificación de Severidad de Sequía
==========================================================================

Fase 3 del proyecto: Modelado Supervisado.

Objetivo de negocio
--------------------
Clasificar, para cada municipio y periodo, el nivel de severidad de sequía
esperado en la SIGUIENTE quincena, en tres categorías operativas (las mismas
que ya usa el dashboard para comunicar riesgo):

    0 -> Sin sequía          (nivel de severidad = 0)
    1 -> D0 Anormalmente seco (nivel de severidad = 1)
    2 -> D1+ Sequía moderada o peor (nivel de severidad >= 2)

Esto es un problema de CLASIFICACIÓN SUPERVISADA: el modelo aprende a partir
de ejemplos históricos donde la etiqueta (nivel real observado) SÍ se conoce,
y luego se evalúa qué tan bien predice sobre datos que no vio en el
entrenamiento (conjunto de prueba, separado temporalmente para simular una
predicción real hacia el futuro).

Features utilizadas (variables predictoras):
    - nivel_lag1, nivel_lag2, nivel_lag3: nivel de severidad de los 3
      periodos anteriores en el mismo municipio (autocorrelación / inercia
      de la sequía).
    - tendencia: diferencia entre el nivel más reciente y el de hace 3
      periodos (¿está empeorando o mejorando?).
    - mes_sin, mes_cos: codificación cíclica del mes calendario
      (estacionalidad).
    - entidad_cod: entidad federativa codificada (las condiciones de sequía
      varían mucho por región).

Se comparan dos algoritmos supervisados: Árbol de Decisión y Random Forest.

Ejecutar (requiere haber corrido antes etl_sequias.py):
    python modelo_clasificacion_sequia.py
"""

import sqlite3
import json
import logging
from pathlib import Path

import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder
from sklearn.metrics import (
    accuracy_score,
    precision_recall_fscore_support,
    confusion_matrix,
    classification_report,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
log = logging.getLogger("modelo_clasificacion")

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "sequias.db"
OUT_DIR = Path(__file__).resolve().parent
OUT_DIR.mkdir(exist_ok=True)

CLASES = {0: "Sin sequía", 1: "D0 · Anormalmente seco", 2: "D1+ · Moderada o peor"}


def nivel_a_clase(nivel: int) -> int:
    if nivel <= 0:
        return 0
    if nivel == 1:
        return 1
    return 2


# --------------------------------------------------------------------------
# 1) Cargar datos ya limpios desde el almacén (salida del ETL)
# --------------------------------------------------------------------------
def cargar_datos():
    log.info("Leyendo lecturas_municipio desde %s", DB_PATH)
    con = sqlite3.connect(DB_PATH)
    df = pd.read_sql(
        "SELECT cve_municipio, municipio, entidad, fecha, nivel FROM lecturas_municipio ORDER BY cve_municipio, fecha",
        con,
        parse_dates=["fecha"],
    )
    con.close()
    log.info("Registros cargados: %d", len(df))
    return df


# --------------------------------------------------------------------------
# 2) Ingeniería de variables (features) + etiqueta
# --------------------------------------------------------------------------
def construir_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.sort_values(["cve_municipio", "fecha"]).copy()

    g = df.groupby("cve_municipio")["nivel"]
    df["nivel_lag1"] = g.shift(1)
    df["nivel_lag2"] = g.shift(2)
    df["nivel_lag3"] = g.shift(3)
    df["tendencia"] = df["nivel_lag1"] - df["nivel_lag3"]

    mes = df["fecha"].dt.month
    df["mes_sin"] = np.sin(2 * np.pi * mes / 12)
    df["mes_cos"] = np.cos(2 * np.pi * mes / 12)

    le = LabelEncoder()
    df["entidad_cod"] = le.fit_transform(df["entidad"])

    df["clase"] = df["nivel"].apply(nivel_a_clase)

    antes = len(df)
    df = df.dropna(subset=["nivel_lag1", "nivel_lag2", "nivel_lag3"])
    log.info("Filas descartadas por no tener histórico previo (lags): %d", antes - len(df))

    return df, le


FEATURES = ["nivel_lag1", "nivel_lag2", "nivel_lag3", "tendencia", "mes_sin", "mes_cos", "entidad_cod"]


# --------------------------------------------------------------------------
# 2.1) Features para predecir el SIGUIENTE periodo de cada municipio
#      (usa los últimos 3 niveles conocidos de cada municipio como lags)
# --------------------------------------------------------------------------
def construir_features_siguiente_periodo(df: pd.DataFrame, label_encoder: LabelEncoder) -> pd.DataFrame:
    ultimos = (
        df.sort_values(["cve_municipio", "fecha"])
        .groupby("cve_municipio")
        .tail(3)
        .groupby("cve_municipio")
        .agg(
            municipio=("municipio", "last"),
            entidad=("entidad", "last"),
            ultima_fecha=("fecha", "last"),
            niveles=("nivel", lambda s: list(s)),
        )
        .reset_index()
    )
    # Se requieren 3 lecturas previas para construir los 3 lags
    ultimos = ultimos[ultimos["niveles"].apply(len) == 3]

    ultimos["nivel_lag1"] = ultimos["niveles"].apply(lambda v: v[-1])
    ultimos["nivel_lag2"] = ultimos["niveles"].apply(lambda v: v[-2])
    ultimos["nivel_lag3"] = ultimos["niveles"].apply(lambda v: v[-3])
    ultimos["tendencia"] = ultimos["nivel_lag1"] - ultimos["nivel_lag3"]

    siguiente_mes = (ultimos["ultima_fecha"] + pd.Timedelta(days=16)).dt.month
    ultimos["mes_sin"] = np.sin(2 * np.pi * siguiente_mes / 12)
    ultimos["mes_cos"] = np.cos(2 * np.pi * siguiente_mes / 12)
    ultimos["entidad_cod"] = label_encoder.transform(ultimos["entidad"])

    return ultimos.drop(columns=["niveles"])


# --------------------------------------------------------------------------
# 3) Separación temporal train/test (simula predecir el futuro real)
# --------------------------------------------------------------------------
def separar_train_test(df: pd.DataFrame, frac_test=0.2):
    fecha_corte = df["fecha"].quantile(1 - frac_test, interpolation="nearest")
    train = df[df["fecha"] < fecha_corte]
    test = df[df["fecha"] >= fecha_corte]
    log.info(
        "Corte temporal en %s -> train: %d filas (hasta %s), test: %d filas (desde %s)",
        fecha_corte.date(), len(train), train["fecha"].max().date(), len(test), test["fecha"].min().date(),
    )
    return train, test


# --------------------------------------------------------------------------
# 4) Entrenamiento y evaluación
# --------------------------------------------------------------------------
def entrenar_y_evaluar(train, test):
    X_train, y_train = train[FEATURES], train["clase"]
    X_test, y_test = test[FEATURES], test["clase"]

    modelos = {
        "Árbol de Decisión": DecisionTreeClassifier(max_depth=8, min_samples_leaf=50, random_state=42),
        "Random Forest": RandomForestClassifier(n_estimators=150, max_depth=12, min_samples_leaf=30, random_state=42, n_jobs=-1),
    }

    resultados = {}
    reporte_txt = []
    reporte_txt.append("REPORTE DE EVALUACIÓN - MODELO SUPERVISADO DE CLASIFICACIÓN")
    reporte_txt.append("Clasificación de severidad de sequía por municipio (3 clases)")
    reporte_txt.append("=" * 70)
    reporte_txt.append(f"Registros de entrenamiento: {len(train):,}")
    reporte_txt.append(f"Registros de prueba (no vistos):        {len(test):,}")
    reporte_txt.append(f"Features: {', '.join(FEATURES)}")
    reporte_txt.append(f"Clases: {CLASES}")
    reporte_txt.append("")

    for nombre, modelo in modelos.items():
        log.info("Entrenando %s ...", nombre)
        modelo.fit(X_train, y_train)
        y_pred = modelo.predict(X_test)

        acc = accuracy_score(y_test, y_pred)
        precision, recall, f1, _ = precision_recall_fscore_support(y_test, y_pred, average="macro", zero_division=0)
        cm = confusion_matrix(y_test, y_pred)

        resultados[nombre] = {"modelo": modelo, "y_pred": y_pred, "acc": acc, "f1": f1, "cm": cm}

        log.info("%s -> accuracy=%.4f, precision_macro=%.4f, recall_macro=%.4f, f1_macro=%.4f",
                  nombre, acc, precision, recall, f1)

        reporte_txt.append(f"--- {nombre} ---")
        reporte_txt.append(f"Accuracy global:        {acc:.4f}")
        reporte_txt.append(f"Precisión (macro avg):  {precision:.4f}")
        reporte_txt.append(f"Recall (macro avg):     {recall:.4f}")
        reporte_txt.append(f"F1-score (macro avg):   {f1:.4f}")
        reporte_txt.append("")
        reporte_txt.append("Reporte por clase:")
        reporte_txt.append(
            classification_report(y_test, y_pred, target_names=list(CLASES.values()), zero_division=0)
        )
        reporte_txt.append("Matriz de confusión (filas=real, columnas=predicho):")
        reporte_txt.append(str(cm))
        reporte_txt.append("")

    # Importancia de variables del mejor modelo (Random Forest)
    rf = resultados["Random Forest"]["modelo"]
    importancias = sorted(zip(FEATURES, rf.feature_importances_), key=lambda x: -x[1])
    reporte_txt.append("Importancia de variables (Random Forest):")
    for feat, imp in importancias:
        reporte_txt.append(f"  {feat:15s} {imp:.4f}")

    texto_final = "\n".join(reporte_txt)
    (OUT_DIR / "reporte_evaluacion.txt").write_text(texto_final, encoding="utf-8")
    log.info("Reporte de evaluación guardado en %s", OUT_DIR / "reporte_evaluacion.txt")

    return resultados


# --------------------------------------------------------------------------
# 5) Gráfica de matriz de confusión (para el documento / dashboard)
# --------------------------------------------------------------------------
def graficar_matriz_confusion(cm, nombre_modelo, path):
    fig, ax = plt.subplots(figsize=(6, 5))
    im = ax.imshow(cm, cmap="Blues")
    ax.set_xticks(range(len(CLASES)))
    ax.set_yticks(range(len(CLASES)))
    ax.set_xticklabels(CLASES.values(), rotation=30, ha="right")
    ax.set_yticklabels(CLASES.values())
    ax.set_xlabel("Predicho")
    ax.set_ylabel("Real")
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            ax.text(j, i, f"{cm[i, j]:,}", ha="center", va="center",
                     color="white" if cm[i, j] > cm.max() / 2 else "black", fontsize=9)
    fig.colorbar(im, ax=ax, shrink=0.8)
    fig.tight_layout()
    fig.savefig(path, dpi=150)
    plt.close(fig)
    log.info("Matriz de confusión guardada en %s", path)


# --------------------------------------------------------------------------
# 6) Exportar resultados a JSON para el dashboard (Angular)
# --------------------------------------------------------------------------
def exportar_json(resultados, df_con_features, label_encoder, dashboard_data_dir: Path):
    """
    Genera clasificacion.json con:
      - metricas: accuracy/precision/recall/f1 de cada modelo evaluado
      - importancia_variables: del Random Forest
      - matriz_confusion: la del mejor modelo (Random Forest)
      - predicciones: clase predicha para el SIGUIENTE periodo, por municipio,
        usando el mejor modelo entrenado con todo el histórico disponible.
    """
    mejor_nombre = max(resultados.items(), key=lambda kv: kv[1]["f1"])[0]
    mejor_modelo = resultados[mejor_nombre]["modelo"]
    log.info("Exportando a JSON usando el mejor modelo: %s", mejor_nombre)

    metricas = {
        nombre: {
            "accuracy": round(r["acc"], 4),
            "f1_macro": round(r["f1"], 4),
        }
        for nombre, r in resultados.items()
    }

    rf = resultados["Random Forest"]["modelo"]
    importancia_variables = [
        {"variable": feat, "importancia": round(float(imp), 4)}
        for feat, imp in sorted(zip(FEATURES, rf.feature_importances_), key=lambda x: -x[1])
    ]

    cm = resultados[mejor_nombre]["cm"].tolist()

    # Predicción del siguiente periodo por municipio
    siguiente = construir_features_siguiente_periodo(df_con_features, label_encoder)
    X_siguiente = siguiente[FEATURES]
    clases_predichas = mejor_modelo.predict(X_siguiente)
    probas = mejor_modelo.predict_proba(X_siguiente)

    predicciones = []
    for i, (_, fila) in enumerate(siguiente.iterrows()):
        clase_predicha = int(clases_predichas[i])
        predicciones.append(
            {
                "cve_municipio": fila["cve_municipio"],
                "municipio": fila["municipio"],
                "entidad": fila["entidad"],
                "ultima_fecha_conocida": fila["ultima_fecha"].strftime("%Y-%m-%d"),
                "clase_actual": int(fila["nivel_lag1"]),
                "clase_predicha": clase_predicha,
                "clase_predicha_label": CLASES[clase_predicha],
                "confianza": round(float(probas[i][clase_predicha]), 4),
            }
        )

    salida = {
        "generado": pd.Timestamp.now().strftime("%Y-%m-%d %H:%M"),
        "modelo_usado": mejor_nombre,
        "clases": CLASES,
        "metricas": metricas,
        "importancia_variables": importancia_variables,
        "matriz_confusion": cm,
        "predicciones": predicciones,
    }

    dashboard_data_dir.mkdir(parents=True, exist_ok=True)
    destino = dashboard_data_dir / "clasificacion.json"
    with open(destino, "w", encoding="utf-8") as f:
        json.dump(salida, f, ensure_ascii=False)
    log.info("clasificacion.json exportado en %s (%d municipios)", destino, len(predicciones))


def main():
    df = cargar_datos()
    df, label_encoder = construir_features(df)
    train, test = separar_train_test(df)
    resultados = entrenar_y_evaluar(train, test)

    for nombre, r in resultados.items():
        slug = nombre.lower().replace(" ", "_").replace("á", "a").replace("é", "e")
        graficar_matriz_confusion(r["cm"], nombre, OUT_DIR / f"matriz_confusion_{slug}.png")

    dashboard_data_dir = BASE_DIR / "dashboard" / "public" / "assets" / "data"
    exportar_json(resultados, df, label_encoder, dashboard_data_dir)

    log.info("Listo. Mejor modelo por F1 macro: %s",
              max(resultados.items(), key=lambda kv: kv[1]["f1"])[0])


if __name__ == "__main__":
    main()
