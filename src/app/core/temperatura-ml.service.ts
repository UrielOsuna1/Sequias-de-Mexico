import { Injectable } from '@angular/core';
import {
  EjemploEntrenamiento,
  HistorialEpoca,
  PrediccionTemperatura,
  PuntoTemperatura,
  ResultadoEntrenamientoTemp,
} from './models';

function addMonths(fecha: string, n: number): string {
  const [y, m, d] = fecha.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + n, d));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * ALGORITMO DE APRENDIZAJE SUPERVISADO: Regresión lineal múltiple entrenada
 * con descenso de gradiente, implementada "desde cero" (sin librerías de ML).
 *
 * Tema: TEMPERATURA. A partir del historial mensual de temperatura media (°C)
 * se construyen ejemplos (x, y) donde "y" es la temperatura real observada
 * (la etiqueta/label conocida) y "x" son variables predictoras (features):
 *   x1 = sin(2π · mes / 12)   -> componente estacional
 *   x2 = cos(2π · mes / 12)   -> componente estacional
 *   x3 = tiempo normalizado    -> tendencia de largo plazo (calentamiento/enfriamiento)
 *
 * Es "supervisado" porque el modelo aprende comparando su predicción contra
 * la temperatura real de cada mes histórico (el error) y ajusta sus
 * parámetros (pesos w y sesgo b) para minimizarlo, iteración tras iteración.
 */
@Injectable({ providedIn: 'root' })
export class TemperaturaMlService {
  /** Convierte la serie cruda en ejemplos (features, etiqueta) para entrenar. */
  construirEjemplos(serie: PuntoTemperatura[]): EjemploEntrenamiento[] {
    const [anioBase] = serie[0].fecha.split('-').map(Number);
    const nAnios = serie.length / 12;
    return serie.map((p) => {
      const [anio, mes] = p.fecha.split('-').map(Number);
      const tAnios = anio - anioBase + (mes - 1) / 12;
      return {
        fecha: p.fecha,
        x: [Math.sin((2 * Math.PI * mes) / 12), Math.cos((2 * Math.PI * mes) / 12), tAnios / Math.max(1, nAnios)],
        y: p.tempC,
      };
    });
  }

  /**
   * Entrena el modelo con descenso de gradiente (batch gradient descent).
   * Divide los datos en entrenamiento (80%) y validación (20%, los meses más
   * recientes) para reportar qué tan bien generaliza el modelo a datos que
   * NUNCA vio durante el entrenamiento -- la prueba clave de todo algoritmo
   * de aprendizaje supervisado.
   */
  entrenar(
    ejemplos: EjemploEntrenamiento[],
    epocas = 3000,
    tasaAprendizaje = 0.08,
  ): ResultadoEntrenamientoTemp {
    const nTotal = ejemplos.length;
    const corte = Math.floor(nTotal * 0.8);
    const train = ejemplos.slice(0, corte);
    const val = ejemplos.slice(corte);

    const nFeatures = train[0].x.length;
    let pesos = new Array(nFeatures).fill(0);
    let sesgo = train.reduce((s, e) => s + e.y, 0) / train.length; // arranque razonable

    const historial: HistorialEpoca[] = [];
    const nEntrena = train.length;
    const pasoRegistro = Math.max(1, Math.floor(epocas / 60)); // ~60 puntos para la curva de aprendizaje

    for (let epoca = 1; epoca <= epocas; epoca++) {
      const gradW = new Array(nFeatures).fill(0);
      let gradB = 0;
      let sumaError2 = 0;

      for (const ej of train) {
        let pred = sesgo;
        for (let j = 0; j < nFeatures; j++) pred += pesos[j] * ej.x[j];
        const error = pred - ej.y;
        sumaError2 += error * error;
        for (let j = 0; j < nFeatures; j++) gradW[j] += error * ej.x[j];
        gradB += error;
      }

      for (let j = 0; j < nFeatures; j++) {
        pesos[j] -= (tasaAprendizaje * (2 / nEntrena) * gradW[j]);
      }
      sesgo -= tasaAprendizaje * (2 / nEntrena) * gradB;

      if (epoca % pasoRegistro === 0 || epoca === epocas) {
        historial.push({ epoca, costoEntrenamiento: sumaError2 / nEntrena });
      }
    }

    // Error final de entrenamiento
    const mseEntrenamiento = historial[historial.length - 1]?.costoEntrenamiento ?? 0;

    // Evaluación en el conjunto de validación (datos que el modelo no usó para aprender)
    let sumaError2Val = 0;
    const mediaYVal = val.reduce((s, e) => s + e.y, 0) / Math.max(1, val.length);
    let sumaTotalVal = 0;
    for (const ej of val) {
      let pred = sesgo;
      for (let j = 0; j < nFeatures; j++) pred += pesos[j] * ej.x[j];
      const error = pred - ej.y;
      sumaError2Val += error * error;
      sumaTotalVal += (ej.y - mediaYVal) ** 2;
    }
    const mseValidacion = val.length ? sumaError2Val / val.length : 0;
    const rmseValidacion = Math.sqrt(mseValidacion);
    const r2Validacion = sumaTotalVal > 0 ? 1 - sumaError2Val / sumaTotalVal : 0;

    return {
      pesos,
      sesgo,
      historial,
      epocas,
      tasaAprendizaje,
      mseEntrenamiento,
      mseValidacion,
      rmseValidacion,
      r2Validacion,
      nEntrenamiento: train.length,
      nValidacion: val.length,
    };
  }

  /** Re-entrena con TODOS los datos (ya validado el modelo) para proyectar meses futuros. */
  predecirFuturo(
    serie: PuntoTemperatura[],
    modelo: ResultadoEntrenamientoTemp,
    mesesFuturo: number,
  ): PrediccionTemperatura[] {
    const [anioBase] = serie[0].fecha.split('-').map(Number);
    const nAnios = serie.length / 12;
    const ultimaFecha = serie[serie.length - 1].fecha;

    const predicciones: PrediccionTemperatura[] = [];
    for (let h = 1; h <= mesesFuturo; h++) {
      const fecha = addMonths(ultimaFecha, h);
      const [anio, mes] = fecha.split('-').map(Number);
      const tAnios = anio - anioBase + (mes - 1) / 12;
      const x = [Math.sin((2 * Math.PI * mes) / 12), Math.cos((2 * Math.PI * mes) / 12), tAnios / Math.max(1, nAnios)];
      let pred = modelo.sesgo;
      for (let j = 0; j < x.length; j++) pred += modelo.pesos[j] * x[j];
      predicciones.push({ fecha, tempEstimada: pred });
    }
    return predicciones;
  }
}
