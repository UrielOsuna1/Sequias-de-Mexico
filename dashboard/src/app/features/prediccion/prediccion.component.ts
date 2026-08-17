import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { ForecastService } from '../../core/forecast.service';
import { SeriePunto, ResultadoPrediccion } from '../../core/models';
import { nivelToColor, riesgoFromValor, formatFechaCorta } from '../../core/severity.util';
import { ForecastChartComponent } from '../../shared/line-chart/forecast-chart.component';

@Component({
  selector: 'app-prediccion',
  standalone: true,
  imports: [CommonModule, FormsModule, ForecastChartComponent],
  templateUrl: './prediccion.component.html',
  styleUrl: './prediccion.component.scss',
})
export class PrediccionComponent implements OnInit {
  cargando = true;
  entidades: string[] = [];
  ambito = 'Nacional';
  horizonteAnios = 2;

  private nacional: SeriePunto[] = [];
  private porEntidad: Record<string, SeriePunto[]> = {};

  resultado?: ResultadoPrediccion;
  hitos: { etiqueta: string; fecha: string; valor: number; probSequia: number; probSevera: number }[] = [];

  constructor(private data: DataService, private forecastSvc: ForecastService) {}

  ngOnInit(): void {
    this.data.getNacional().subscribe((serie) => {
      this.nacional = serie;
      this.calcular();
      this.cargando = false;
    });
    this.data.getEntidades().subscribe((dict) => {
      this.porEntidad = dict;
      this.entidades = Object.keys(dict).sort();
    });
  }

  onCambio(): void {
    this.calcular();
  }

  private calcular(): void {
    const serie = this.ambito === 'Nacional' ? this.nacional : this.porEntidad[this.ambito] ?? [];
    if (!serie.length) return;
    const horizonMeses = this.horizonteAnios * 12;
    this.resultado = this.forecastSvc.predecir(serie, this.ambito, horizonMeses);

    const meses = [3, 6, 12, 24, 36].filter((m) => m <= horizonMeses);
    this.hitos = meses.map((m) => {
      const punto = this.resultado!.forecast[m - 1];
      return {
        etiqueta: m < 12 ? `+${m} meses` : `+${m / 12} año${m > 12 ? 's' : ''}`,
        fecha: punto.fecha,
        valor: punto.valor,
        probSequia: punto.probSequia,
        probSevera: punto.probSevera,
      };
    });
  }

  color(v: number): string {
    return nivelToColor(v);
  }

  riesgo(v: number) {
    return riesgoFromValor(v);
  }

  fechaCorta(f: string): string {
    return formatFechaCorta(f);
  }

  get chartHistorico() {
    return this.resultado ? this.resultado.historicoMensual.map((p) => ({ fecha: p.fecha, valor: p.avg })) : [];
  }

  get tendenciaDescripcion(): string {
    if (!this.resultado) return '';
    const b = this.resultado.pendienteAnual;
    if (Math.abs(b) < 0.03) return 'La tendencia de largo plazo es prácticamente estable.';
    return b > 0
      ? `La tendencia de largo plazo muestra un aumento aproximado de ${b.toFixed(2)} puntos de severidad por año.`
      : `La tendencia de largo plazo muestra una disminución aproximada de ${Math.abs(b).toFixed(2)} puntos de severidad por año.`;
  }
}
