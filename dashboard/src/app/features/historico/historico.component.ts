import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { SeriePunto } from '../../core/models';
import { nivelToColor, nivelToLabel, formatFechaCorta } from '../../core/severity.util';
import { SeverityStripesComponent, StripePunto } from '../../shared/severity-stripes/severity-stripes.component';
import { ForecastChartComponent } from '../../shared/line-chart/forecast-chart.component';

@Component({
  selector: 'app-historico',
  standalone: true,
  imports: [CommonModule, FormsModule, SeverityStripesComponent, ForecastChartComponent],
  templateUrl: './historico.component.html',
  styleUrl: './historico.component.scss',
})
export class HistoricoComponent implements OnInit {
  cargando = true;
  entidades: string[] = [];
  ambito = 'Nacional';

  private nacional: SeriePunto[] = [];
  private porEntidad: Record<string, SeriePunto[]> = {};

  serieActual: SeriePunto[] = [];
  puntosStripes: StripePunto[] = [];

  constructor(private data: DataService) {}

  ngOnInit(): void {
    this.data.getNacional().subscribe((serie) => {
      this.nacional = serie;
      this.actualizar();
      this.cargando = false;
    });
    this.data.getEntidades().subscribe((dict) => {
      this.porEntidad = dict;
      this.entidades = Object.keys(dict).sort();
    });
  }

  onCambioAmbito(): void {
    this.actualizar();
  }

  private actualizar(): void {
    const serie = this.ambito === 'Nacional' ? this.nacional : this.porEntidad[this.ambito] ?? [];
    this.serieActual = serie;
    this.puntosStripes = serie.map((p) => ({ fecha: p.fecha, valor: p.avg }));
  }

  get chartHistorico() {
    return this.serieActual.map((p) => ({ fecha: p.fecha, valor: p.avg }));
  }

  get max(): SeriePunto | undefined {
    if (!this.serieActual.length) return undefined;
    return this.serieActual.reduce((a, b) => (b.avg > a.avg ? b : a));
  }

  get promedio(): number {
    if (!this.serieActual.length) return 0;
    return this.serieActual.reduce((s, p) => s + p.avg, 0) / this.serieActual.length;
  }

  get pctTiempoEnSequia(): number {
    if (!this.serieActual.length) return 0;
    const enSequia = this.serieActual.filter((p) => p.avg >= 1).length;
    return (100 * enSequia) / this.serieActual.length;
  }

  color(v: number): string {
    return nivelToColor(v);
  }

  label(v: number): string {
    return nivelToLabel(v);
  }

  fechaCorta(f: string): string {
    return formatFechaCorta(f);
  }
}
