import {
  AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild,
} from '@angular/core';
import { Chart, registerables } from 'chart.js';
import { formatFechaCorta } from '../../core/severity.util';

Chart.register(...registerables);

export interface PuntoChartTemp {
  fecha: string;
  valor: number;
}

@Component({
  selector: 'app-temperature-chart',
  standalone: true,
  template: `<div class="chart-box"><canvas #canvas></canvas></div>`,
  styles: [`
    .chart-box { position: relative; width: 100%; height: var(--chart-height, 320px); }
    canvas { width: 100% !important; height: 100% !important; }
  `],
})
export class TemperatureChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() historico: PuntoChartTemp[] = [];
  @Input() prediccion: PuntoChartTemp[] = [];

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
    const labels = [...this.historico.map((p) => p.fecha), ...this.prediccion.map((p) => p.fecha)];
    const historicoData: (number | null)[] = [
      ...this.historico.map((p) => p.valor),
      ...this.prediccion.map(() => null),
    ];
    const prediccionData: (number | null)[] = [
      ...this.historico.map(() => null),
      ...this.prediccion.map((p) => p.valor),
    ];
    if (this.historico.length && this.prediccion.length) {
      prediccionData[this.historico.length - 1] = this.historico[this.historico.length - 1].valor;
    }

    this.chart?.destroy();
    const ctx = this.canvasRef.nativeElement.getContext('2d')!;
    this.chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Histórico (datos reales)',
            data: historicoData,
            borderColor: '#2FB6A6',
            backgroundColor: 'rgba(47,182,166,0.08)',
            pointRadius: 0,
            borderWidth: 2,
            tension: 0.25,
            fill: false,
          },
          {
            label: 'Predicción del modelo',
            data: prediccionData,
            borderColor: '#F2A93C',
            borderDash: [6, 4],
            pointRadius: 0,
            borderWidth: 2,
            tension: 0.25,
            fill: false,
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
            ticks: {
              color: '#7FA09C',
              callback: (v) => `${v}°C`,
            },
            grid: { color: 'rgba(234,240,238,0.06)' },
          },
        },
        plugins: {
          legend: { labels: { color: '#EAF0EE' } },
          tooltip: {
            callbacks: {
              title: (items) => formatFechaCorta(labels[items[0].dataIndex] as string),
              label: (item) => `${item.dataset.label}: ${(item.raw as number).toFixed(1)}°C`,
            },
          },
        },
      },
    });
  }
}
