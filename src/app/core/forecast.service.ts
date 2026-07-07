import { Injectable } from '@angular/core';
import { ForecastPunto, ResultadoPrediccion, SeriePunto } from './models';

/** Aproximación de la función error (Abramowitz-Stegun) para la CDF normal. */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741;
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const t = 1 / (1 + p * x);
  const y = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return sign * y;
}

function normalCdf(x: number, mean: number, std: number): number {
  if (std <= 1e-6) return x >= mean ? 1 : 0;
  return 0.5 * (1 + erf((x - mean) / (std * Math.SQRT2)));
}

function addMonths(fecha: string, n: number): string {
  const [y, m] = fecha.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}-01`;
}

@Injectable({ providedIn: 'root' })
export class ForecastService {
  /**
   * Reduce una serie quincenal/irregular a un promedio mensual limpio,
   * necesario antes de ajustar tendencia y estacionalidad.
   */
  private aMensual(serie: SeriePunto[]): { fecha: string; valor: number; anio: number; mes: number }[] {
    const grupos = new Map<string, number[]>();
    for (const p of serie) {
      const key = p.fecha.slice(0, 7); // YYYY-MM
      if (!grupos.has(key)) grupos.set(key, []);
      grupos.get(key)!.push(p.avg);
    }
    const claves = Array.from(grupos.keys()).sort();
    return claves.map((key) => {
      const vals = grupos.get(key)!;
      const [anio, mes] = key.split('-').map(Number);
      return { fecha: `${key}-01`, valor: vals.reduce((a, b) => a + b, 0) / vals.length, anio, mes };
    });
  }

  /**
   * Genera una predicción estadística basada en:
   * 1) Tendencia lineal (regresión mínimos cuadrados) sobre la serie mensual.
   * 2) Estacionalidad promedio por mes calendario (residuo medio de cada mes).
   * 3) Banda de incertidumbre y probabilidad de sequía a partir de la
   *    desviación estándar residual, asumiendo una distribución normal.
   *
   * Esto es una estimación estadística, no una predicción meteorológica ni
   * un modelo climático: extrapola patrones pasados y debe leerse como tal.
   */
  predecir(serieCruda: SeriePunto[], ambito: string, horizonMeses: number): ResultadoPrediccion {
    const mensual = this.aMensual(serieCruda);
    const n = mensual.length;
    const x0 = mensual[0].anio + (mensual[0].mes - 1) / 12;
    const xs = mensual.map((p) => p.anio + (p.mes - 1) / 12 - x0);
    const ys = mensual.map((p) => p.valor);

    // Regresión lineal simple (mínimos cuadrados)
    const meanX = xs.reduce((a, b) => a + b, 0) / n;
    const meanY = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    for (let i = 0; i < n; i++) {
      num += (xs[i] - meanX) * (ys[i] - meanY);
      den += (xs[i] - meanX) ** 2;
    }
    const b = den === 0 ? 0 : num / den;
    const a = meanY - b * meanX;

    // Estacionalidad: residuo medio por mes calendario
    const residuosPorMes: number[][] = Array.from({ length: 12 }, () => []);
    for (let i = 0; i < n; i++) {
      const tendencia = a + b * xs[i];
      residuosPorMes[mensual[i].mes - 1].push(ys[i] - tendencia);
    }
    const estacional = residuosPorMes.map((arr) =>
      arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0
    );
    // Centrar la estacionalidad para que no desplace la tendencia global
    const mediaEstacional = estacional.reduce((s, v) => s + v, 0) / 12;
    const estacionalCentrada = estacional.map((v) => v - mediaEstacional);

    // Desviación estándar del residuo final (para banda de incertidumbre)
    let sqSum = 0;
    for (let i = 0; i < n; i++) {
      const tendencia = a + b * xs[i];
      const estIdx = mensual[i].mes - 1;
      const pred = tendencia + estacionalCentrada[estIdx];
      sqSum += (ys[i] - pred) ** 2;
    }
    const residualStd = Math.sqrt(sqSum / Math.max(1, n - 2));

    const ultimaFecha = mensual[n - 1].fecha;
    const forecast: ForecastPunto[] = [];
    for (let h = 1; h <= horizonMeses; h++) {
      const fechaFutura = addMonths(ultimaFecha, h);
      const [fy, fm] = fechaFutura.split('-').map(Number);
      const xFut = fy + (fm - 1) / 12 - x0;
      const tendencia = a + b * xFut;
      const valor = Math.max(0, Math.min(5, tendencia + estacionalCentrada[fm - 1]));
      const low = Math.max(0, valor - 1.28 * residualStd);
      const high = Math.min(5, valor + 1.28 * residualStd);
      const probSequia = 1 - normalCdf(1, valor, residualStd);
      const probSevera = 1 - normalCdf(2, valor, residualStd);
      forecast.push({ fecha: fechaFutura, valor, low, high, probSequia, probSevera });
    }

    const historicoMensual: SeriePunto[] = mensual.map((p) => ({
      fecha: p.fecha,
      avg: p.valor,
      pctD0plus: 0,
      pctD1plus: 0,
      n: 0,
    }));

    return {
      historicoMensual,
      forecast,
      pendienteAnual: b,
      residualStd,
      ambito,
    };
  }
}
