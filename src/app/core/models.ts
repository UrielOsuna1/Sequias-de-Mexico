/**
 * Punto mensual/quincenal de la serie de severidad de sequía.
 * `avg` es el índice promedio de severidad (0 = sin sequía, 5 = D4 excepcional)
 * calculado sobre todos los municipios del ámbito (nación / estado).
 */
export interface SeriePunto {
  fecha: string; // 'YYYY-MM-DD'
  avg: number; // 0..5
  pctD0plus: number; // % de municipios con al menos D0
  pctD1plus: number; // % de municipios con al menos D1 (sequía moderada+)
  n: number; // número de municipios que componen el dato
}

export interface MunicipioMeta {
  cve: string;
  nombre: string;
  entidad: string;
}

export interface MunicipioData extends MunicipioMeta {
  s: number[]; // nivel por fecha, alineado con fechas[]; -1 = sin dato
}

export interface MunicipiosDataset {
  fechas: string[];
  municipios: MunicipioData[];
}

export interface ForecastPunto {
  fecha: string;
  valor: number; // valor central estimado 0..5
  low: number;
  high: number;
  probSequia: number; // 0..1, probabilidad de estar en D0+
  probSevera: number; // 0..1, probabilidad de estar en D1+ (moderada o peor)
}

export interface ResultadoPrediccion {
  historicoMensual: SeriePunto[];
  forecast: ForecastPunto[];
  pendienteAnual: number; // cambio del índice de severidad por año (tendencia)
  residualStd: number;
  ambito: string;
}

/** Punto mensual de temperatura media (°C) usado como dataset del algoritmo de aprendizaje supervisado. */
export interface PuntoTemperatura {
  fecha: string; // 'YYYY-MM-DD'
  tempC: number;
}

/** Un punto ya transformado en variables (features) + etiqueta (label), listo para entrenar. */
export interface EjemploEntrenamiento {
  fecha: string;
  x: number[]; // [sin(mes), cos(mes), tiempoNormalizado]
  y: number; // tempC (etiqueta real, conocida) -> por eso es aprendizaje SUPERVISADO
}

export interface HistorialEpoca {
  epoca: number;
  costoEntrenamiento: number;
}

export interface ResultadoEntrenamientoTemp {
  pesos: number[]; // w para cada feature
  sesgo: number; // b
  historial: HistorialEpoca[];
  epocas: number;
  tasaAprendizaje: number;
  mseEntrenamiento: number;
  mseValidacion: number;
  rmseValidacion: number;
  r2Validacion: number;
  nEntrenamiento: number;
  nValidacion: number;
}

export interface PrediccionTemperatura {
  fecha: string;
  tempEstimada: number;
}

export const NIVEL_COLORS = ['var(--d-none)', 'var(--d0)', 'var(--d1)', 'var(--d2)', 'var(--d3)', 'var(--d4)'];
export const NIVEL_COLORS_HEX = ['#2FB6A6', '#F5D66B', '#F2A93C', '#E5762E', '#C7401F', '#7A1E13'];
export const NIVEL_LABELS = [
  'Sin sequía',
  'D0 · Anormalmente seco',
  'D1 · Sequía moderada',
  'D2 · Sequía severa',
  'D3 · Sequía extrema',
  'D4 · Sequía excepcional',
];
