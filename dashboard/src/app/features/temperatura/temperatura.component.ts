import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { TemperaturaMlService } from '../../core/temperatura-ml.service';
import {
  EjemploEntrenamiento,
  PrediccionTemperatura,
  PuntoTemperatura,
  ResultadoEntrenamientoTemp,
} from '../../core/models';
import { formatFechaCorta } from '../../core/severity.util';
import { TemperatureChartComponent } from '../../shared/temperature-chart/temperature-chart.component';
import { LearningCurveChartComponent } from '../../shared/learning-curve-chart/learning-curve-chart.component';

@Component({
  selector: 'app-temperatura',
  standalone: true,
  imports: [CommonModule, FormsModule, TemperatureChartComponent, LearningCurveChartComponent],
  templateUrl: './temperatura.component.html',
  styleUrl: './temperatura.component.scss',
})
export class TemperaturaComponent implements OnInit {
  cargando = true;
  entrenando = false;

  epocas = 3000;
  tasaAprendizaje = 0.08;
  horizonteMeses = 24;

  private serie: PuntoTemperatura[] = [];
  private ejemplos: EjemploEntrenamiento[] = [];

  modelo?: ResultadoEntrenamientoTemp;
  predicciones: PrediccionTemperatura[] = [];

  constructor(private data: DataService, private ml: TemperaturaMlService) {}

  ngOnInit(): void {
    this.data.getTemperatura().subscribe((serie) => {
      this.serie = serie;
      this.ejemplos = this.ml.construirEjemplos(serie);
      this.cargando = false;
      this.entrenar();
    });
  }

  entrenar(): void {
    if (!this.ejemplos.length) return;
    this.entrenando = true;
    // setTimeout para que la UI muestre el estado "entrenando" antes del cálculo síncrono
    setTimeout(() => {
      this.modelo = this.ml.entrenar(this.ejemplos, this.epocas, this.tasaAprendizaje);
      this.predicciones = this.ml.predecirFuturo(this.serie, this.modelo, this.horizonteMeses);
      this.entrenando = false;
    }, 30);
  }

  fechaCorta(f: string): string {
    return formatFechaCorta(f);
  }

  get chartHistorico() {
    return this.serie.map((p) => ({ fecha: p.fecha, valor: p.tempC }));
  }

  get chartPrediccion() {
    return this.predicciones.map((p) => ({ fecha: p.fecha, valor: p.tempEstimada }));
  }

  get ecuacion(): string {
    if (!this.modelo) return '';
    const [w1, w2, w3] = this.modelo.pesos;
    const signo = (v: number) => (v >= 0 ? '+' : '−');
    return (
      `temp ≈ ${this.modelo.sesgo.toFixed(2)} ` +
      `${signo(w1)} ${Math.abs(w1).toFixed(2)}·sin(mes) ` +
      `${signo(w2)} ${Math.abs(w2).toFixed(2)}·cos(mes) ` +
      `${signo(w3)} ${Math.abs(w3).toFixed(2)}·tiempo`
    );
  }

  get hitosFuturos() {
    const meses = [1, 3, 6, 12, 24].filter((m) => m <= this.horizonteMeses);
    return meses.map((m) => this.predicciones[m - 1]);
  }
}
