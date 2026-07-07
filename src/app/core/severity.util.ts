import { NIVEL_COLORS_HEX, NIVEL_LABELS } from './models';

/** Interpola linealmente entre dos colores hex. */
function lerpColor(a: string, b: string, t: number): string {
  const ah = parseInt(a.slice(1), 16);
  const bh = parseInt(b.slice(1), 16);
  const ar = (ah >> 16) & 0xff, ag = (ah >> 8) & 0xff, ab = ah & 0xff;
  const br = (bh >> 16) & 0xff, bg = (bh >> 8) & 0xff, bb = bh & 0xff;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

/** Convierte un valor continuo de severidad (0..5) a un color hex interpolado. */
export function nivelToColor(valor: number): string {
  const v = Math.max(0, Math.min(5, valor));
  const idx = Math.floor(v);
  const t = v - idx;
  if (idx >= 5) return NIVEL_COLORS_HEX[5];
  return lerpColor(NIVEL_COLORS_HEX[idx], NIVEL_COLORS_HEX[idx + 1], t);
}

/** Etiqueta descriptiva más cercana para un valor continuo de severidad. */
export function nivelToLabel(valor: number): string {
  const idx = Math.max(0, Math.min(5, Math.round(valor)));
  return NIVEL_LABELS[idx];
}

export interface NivelRiesgo {
  label: string;
  color: string;
}

/** Clasificación de riesgo a futuro usada en la pantalla de Predicción. */
export function riesgoFromValor(valor: number): NivelRiesgo {
  if (valor < 0.5) return { label: 'Muy bajo', color: NIVEL_COLORS_HEX[0] };
  if (valor < 1.25) return { label: 'Bajo', color: NIVEL_COLORS_HEX[1] };
  if (valor < 2.25) return { label: 'Moderado', color: NIVEL_COLORS_HEX[2] };
  if (valor < 3.25) return { label: 'Alto', color: NIVEL_COLORS_HEX[3] };
  return { label: 'Muy alto', color: NIVEL_COLORS_HEX[4] };
}

export function formatFechaCorta(fecha: string): string {
  const [y, m] = fecha.split('-');
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${meses[parseInt(m, 10) - 1]} ${y}`;
}
