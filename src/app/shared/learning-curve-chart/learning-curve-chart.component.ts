import {
  AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild,
} from '@angular/core';
import { Chart, registerables } from 'chart.js';
import { HistorialEpoca } from '../../core/models';

Chart.register(...registerables);

@Component({
  selector: 'app-learning-curve-chart',
  standalone: true,
  template: `<div class="chart-box"><canvas #canvas></canvas></div>`,
  styles: [`
    .chart-box { position: relative; width: 100%; height: var(--chart-height, 220px); }
    canvas { width: 100% !important; height: 100% !important; }
  `],
})
export class LearningCurveChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() historial: HistorialEpoca[] = [];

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
    this.chart?.destroy();
    const ctx = this.canvasRef.nativeElement.getContext('2d')!;
    this.chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: this.historial.map((h) => h.epoca),
        datasets: [
          {
            label: 'Costo (MSE) en entrenamiento',
            data: this.historial.map((h) => h.costoEntrenamiento),
            borderColor: '#E5762E',
            backgroundColor: 'rgba(229,118,46,0.08)',
            pointRadius: 0,
            borderWidth: 2,
            tension: 0.15,
            fill: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: {
            title: { display: true, text: 'Época de entrenamiento', color: '#7FA09C' },
            ticks: { color: '#7FA09C', maxTicksLimit: 8 },
            grid: { color: 'rgba(234,240,238,0.06)' },
          },
          y: {
            title: { display: true, text: 'Error (MSE)', color: '#7FA09C' },
            ticks: { color: '#7FA09C' },
            grid: { color: 'rgba(234,240,238,0.06)' },
          },
        },
        plugins: {
          legend: { labels: { color: '#EAF0EE' } },
        },
      },
    });
  }
}
