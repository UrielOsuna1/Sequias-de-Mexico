import {
  AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild,
} from '@angular/core';
import { Chart, registerables } from 'chart.js';
import { formatFechaCorta } from '../../core/severity.util';

Chart.register(...registerables);

export interface ChartSeriePunto {
  fecha: string;
  valor: number;
}

@Component({
  selector: 'app-forecast-chart',
  standalone: true,
  template: `<div class="chart-box"><canvas #canvas></canvas></div>`,
  styles: [`
    .chart-box { position: relative; width: 100%; height: var(--chart-height, 320px); }
    canvas { width: 100% !important; height: 100% !important; }
  `],
})
export class ForecastChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() historico: ChartSeriePunto[] = [];
  @Input() forecast: { fecha: string; valor: number; low: number; high: number }[] = [];

  @ViewChild('canvas') canvasRef!: ElementRef<HTMLCanvasElement>;
  private chart?: Chart;

  ngAfterViewInit(): void {
    this.render();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.chart) this.render();
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  private render(): void {
    if (!this.canvasRef) return;
    const labels = [...this.historico.map((p) => p.fecha), ...this.forecast.map((p) => p.fecha)];
    const historicoData = [
      ...this.historico.map((p) => p.valor),
      ...this.forecast.map(() => null),
    ];
    const forecastData = [
      ...this.historico.map(() => null),
      ...this.forecast.map((p) => p.valor),
    ];
    // Conecta el último punto histórico con el primero de pronóstico
    if (this.historico.length && this.forecast.length) {
      forecastData[this.historico.length - 1] = this.historico[this.historico.length - 1].valor;
    }
    const bandaAlta = [
      ...this.historico.map(() => null),
      ...this.forecast.map((p) => p.high),
    ];
    const bandaBaja = [
      ...this.historico.map(() => null),
      ...this.forecast.map((p) => p.low),
    ];

    this.chart?.destroy();
    const ctx = this.canvasRef.nativeElement.getContext('2d')!;
    this.chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Banda de incertidumbre',
            data: bandaAlta,
            borderWidth: 0,
            pointRadius: 0,
            backgroundColor: 'rgba(242, 169, 60, 0.12)',
            fill: '+1',
            order: 3,
          },
          {
            label: 'Banda inferior',
            data: bandaBaja,
            borderWidth: 0,
            pointRadius: 0,
            fill: false,
            order: 3,
          },
          {
            label: 'Histórico',
            data: historicoData,
            borderColor: '#2FB6A6',
            backgroundColor: 'rgba(47,182,166,0.08)',
            pointRadius: 0,
            borderWidth: 2,
            tension: 0.25,
            fill: false,
            order: 1,
          },
          {
            label: 'Pronóstico (estimado)',
            data: forecastData,
            borderColor: '#F2A93C',
            borderDash: [6, 4],
            pointRadius: 0,
            borderWidth: 2,
            tension: 0.25,
            fill: false,
            order: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            ticks: {
              color: '#7FA09C',
              maxTicksLimit: 10,
              callback: (val, idx) => formatFechaCorta(labels[idx] as string),
            },
            grid: { color: 'rgba(234,240,238,0.06)' },
          },
          y: {
            min: 0,
            max: 5,
            ticks: {
              color: '#7FA09C',
              stepSize: 1,
              callback: (v) => ['Sin sequía', 'D0', 'D1', 'D2', 'D3', 'D4'][v as number] ?? v,
            },
            grid: { color: 'rgba(234,240,238,0.06)' },
          },
        },
        plugins: {
          legend: {
            labels: {
              color: '#EAF0EE',
              filter: (item) => item.text === 'Histórico' || item.text === 'Pronóstico (estimado)',
            },
          },
          tooltip: {
            callbacks: {
              title: (items) => formatFechaCorta(labels[items[0].dataIndex] as string),
            },
          },
        },
      },
    });
  }
}
