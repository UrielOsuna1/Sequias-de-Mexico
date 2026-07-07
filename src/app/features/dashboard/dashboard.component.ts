import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DataService } from '../../core/data.service';
import { SeriePunto } from '../../core/models';
import { nivelToColor, nivelToLabel, formatFechaCorta } from '../../core/severity.util';
import { SeverityStripesComponent, StripePunto } from '../../shared/severity-stripes/severity-stripes.component';

interface EstadoRanking {
  nombre: string;
  valor: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, SeverityStripesComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  cargando = true;
  puntosNacional: StripePunto[] = [];
  actual?: SeriePunto;
  anterior?: SeriePunto;
  haceUnAnio?: SeriePunto;
  ranking: EstadoRanking[] = [];

  constructor(private data: DataService) {}

  ngOnInit(): void {
    this.data.getNacional().subscribe((serie) => {
      this.puntosNacional = serie.map((p) => ({ fecha: p.fecha, valor: p.avg }));
      this.actual = serie[serie.length - 1];
      this.anterior = serie[serie.length - 2];
      const fechaObjetivo = this.actual ? this.restarUnAnio(this.actual.fecha) : '';
      this.haceUnAnio = serie.find((p) => p.fecha >= fechaObjetivo);
      this.cargando = false;
    });

    this.data.getEntidades().subscribe((entidades) => {
      const filas: EstadoRanking[] = Object.entries(entidades).map(([nombre, serie]) => {
        const ultimo = serie[serie.length - 1];
        return { nombre, valor: ultimo ? ultimo.avg : 0 };
      });
      this.ranking = filas.sort((a, b) => b.valor - a.valor).slice(0, 8);
    });
  }

  private restarUnAnio(fecha: string): string {
    const [y, m, d] = fecha.split('-').map(Number);
    return `${y - 1}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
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

  get tendenciaTexto(): string {
    if (!this.actual || !this.haceUnAnio) return '';
    const dif = this.actual.avg - this.haceUnAnio.avg;
    if (Math.abs(dif) < 0.15) return 'estable respecto al año anterior';
    return dif > 0 ? 'en aumento respecto al año anterior' : 'en descenso respecto al año anterior';
  }

  get tendenciaSigno(): 'up' | 'down' | 'flat' {
    if (!this.actual || !this.haceUnAnio) return 'flat';
    const dif = this.actual.avg - this.haceUnAnio.avg;
    if (Math.abs(dif) < 0.15) return 'flat';
    return dif > 0 ? 'up' : 'down';
  }
}
