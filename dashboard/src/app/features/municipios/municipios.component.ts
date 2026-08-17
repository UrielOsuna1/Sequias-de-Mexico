import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { ForecastService } from '../../core/forecast.service';
import { MunicipioData, SeriePunto } from '../../core/models';
import { nivelToColor, nivelToLabel, riesgoFromValor, formatFechaCorta } from '../../core/severity.util';
import { SeverityStripesComponent, StripePunto } from '../../shared/severity-stripes/severity-stripes.component';
import { ForecastChartComponent } from '../../shared/line-chart/forecast-chart.component';

@Component({
  selector: 'app-municipios',
  standalone: true,
  imports: [CommonModule, FormsModule, SeverityStripesComponent, ForecastChartComponent],
  templateUrl: './municipios.component.html',
  styleUrl: './municipios.component.scss',
})
export class MunicipiosComponent implements OnInit {
  cargando = true;
  busqueda = '';
  fechas: string[] = [];
  private todos: MunicipioData[] = [];
  resultados: MunicipioData[] = [];
  seleccionado?: MunicipioData;

  puntosStripes: StripePunto[] = [];
  serieMunicipio: SeriePunto[] = [];
  forecastMunicipio: ReturnType<ForecastService['predecir']> | undefined;

  constructor(private data: DataService, private forecastSvc: ForecastService) {}

  ngOnInit(): void {
    this.data.getMunicipios().subscribe((ds) => {
      this.fechas = ds.fechas;
      this.todos = ds.municipios.sort((a, b) => a.nombre.localeCompare(b.nombre));
      this.cargando = false;
    });
  }

  onBuscar(): void {
    const q = this.busqueda.trim().toLowerCase();
    if (q.length < 2) {
      this.resultados = [];
      return;
    }
    this.resultados = this.todos
      .filter((m) => m.nombre.toLowerCase().includes(q) || m.entidad.toLowerCase().includes(q))
      .slice(0, 30);
  }

  seleccionar(m: MunicipioData): void {
    this.seleccionado = m;
    this.resultados = [];
    this.busqueda = `${m.nombre}, ${m.entidad}`;

    const serie: SeriePunto[] = [];
    for (let i = 0; i < this.fechas.length; i++) {
      const nivel = m.s[i];
      if (nivel === -1) continue;
      serie.push({ fecha: this.fechas[i], avg: nivel, pctD0plus: 0, pctD1plus: 0, n: 1 });
    }
    this.serieMunicipio = serie;
    this.puntosStripes = serie.map((p) => ({ fecha: p.fecha, valor: p.avg }));
    this.forecastMunicipio = serie.length >= 12 ? this.forecastSvc.predecir(serie, m.nombre, 12) : undefined;
  }

  limpiar(): void {
    this.seleccionado = undefined;
    this.busqueda = '';
    this.resultados = [];
  }

  color(v: number): string {
    return nivelToColor(v);
  }

  label(v: number): string {
    return nivelToLabel(v);
  }

  riesgo(v: number) {
    return riesgoFromValor(v);
  }

  fechaCorta(f: string): string {
    return formatFechaCorta(f);
  }

  get ultimoDato(): SeriePunto | undefined {
    return this.serieMunicipio[this.serieMunicipio.length - 1];
  }

  get proyeccion12m() {
    return this.forecastMunicipio?.forecast[11];
  }

  get chartHistoricoMunicipio() {
    return this.forecastMunicipio
      ? this.forecastMunicipio.historicoMensual.map((p) => ({ fecha: p.fecha, valor: p.avg }))
      : [];
  }
}
