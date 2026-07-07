import { Component, ElementRef, Input, OnChanges, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { nivelToColor, formatFechaCorta } from '../../core/severity.util';

export interface StripePunto {
  fecha: string;
  valor: number;
}

@Component({
  selector: 'app-severity-stripes',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="stripes-wrap" #wrap>
      <div class="stripes" (mouseleave)="hoverIdx = null">
        @for (p of puntos; track p.fecha; let i = $index) {
          <div
            class="stripe"
            [style.background]="color(p.valor)"
            [style.flex]="1"
            (mouseenter)="hoverIdx = i"
          ></div>
        }
      </div>
      @if (hoverIdx !== null && puntos[hoverIdx]) {
        <div class="tip" [style.left.%]="tipLeft()">
          <span class="tip-fecha">{{ fechaLabel(puntos[hoverIdx].fecha) }}</span>
          <span class="tip-val">índice {{ puntos[hoverIdx].valor.toFixed(2) }}</span>
        </div>
      }
    </div>
  `,
  styles: [`
    .stripes-wrap { position: relative; width: 100%; }
    .stripes {
      display: flex;
      width: 100%;
      height: var(--stripe-height, 56px);
      border-radius: var(--radius-s);
      overflow: hidden;
      border: 1px solid var(--line);
    }
    .stripe {
      height: 100%;
      min-width: 1px;
      cursor: crosshair;
      transition: filter 0.1s ease;
    }
    .stripe:hover { filter: brightness(1.25); }
    .tip {
      position: absolute;
      top: -8px;
      transform: translate(-50%, -100%);
      background: var(--bg-panel-3);
      border: 1px solid var(--line-strong);
      border-radius: var(--radius-s);
      padding: 6px 10px;
      font-size: 12px;
      display: flex;
      flex-direction: column;
      gap: 2px;
      white-space: nowrap;
      pointer-events: none;
      z-index: 5;
    }
    .tip-fecha { font-family: var(--font-mono); color: var(--ink-dim); }
    .tip-val { color: var(--ink); font-weight: 600; }
  `],
})
export class SeverityStripesComponent implements OnChanges {
  @Input() puntos: StripePunto[] = [];
  @ViewChild('wrap') wrap?: ElementRef<HTMLDivElement>;

  hoverIdx: number | null = null;

  ngOnChanges(): void {
    this.hoverIdx = null;
  }

  color(v: number): string {
    return nivelToColor(v);
  }

  fechaLabel(f: string): string {
    return formatFechaCorta(f);
  }

  tipLeft(): number {
    if (this.hoverIdx === null || this.puntos.length === 0) return 50;
    return ((this.hoverIdx + 0.5) / this.puntos.length) * 100;
  }
}
