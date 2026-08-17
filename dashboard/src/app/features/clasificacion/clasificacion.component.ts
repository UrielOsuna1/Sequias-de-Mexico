import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DataService } from '../../core/data.service';
import { PrediccionMunicipioClasificacion, ResultadoClasificacion } from '../../core/models';

const NOMBRE_CLASE_COLOR: Record<number, string> = {
  0: '#2FB6A6', // Sin sequía
  1: '#F5D66B', // D0
  2: '#E5762E', // D1+
};

@Component({
  selector: 'app-clasificacion',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './clasificacion.component.html',
  styleUrl: './clasificacion.component.scss',
})
export class ClasificacionComponent implements OnInit {
  cargando = true;
  resultado?: ResultadoClasificacion;

  busqueda = '';
  soloEmpeoran = false;
  resultados: PrediccionMunicipioClasificacion[] = [];

  constructor(private data: DataService) {}

  ngOnInit(): void {
    this.data.getClasificacion().subscribe((r) => {
      this.resultado = r;
      this.cargando = false;
      this.filtrar();
    });
  }

  filtrar(): void {
    if (!this.resultado) return;
    const q = this.busqueda.trim().toLowerCase();
    let base = this.resultado.predicciones;

    if (this.soloEmpeoran) {
      base = base.filter((p) => p.clase_predicha > p.clase_actual);
    }
    if (q.length >= 2) {
      base = base.filter(
        (p) => p.municipio.toLowerCase().includes(q) || p.entidad.toLowerCase().includes(q)
      );
    }
    this.resultados = base.slice(0, 50);
  }

  color(clase: number): string {
    return NOMBRE_CLASE_COLOR[clase] ?? '#999';
  }

  get metricaMejorModelo() {
    if (!this.resultado) return undefined;
    return this.resultado.metricas[this.resultado.modelo_usado];
  }

  /** Total de municipios cuya predicción es peor que su estado actual. */
  get totalEnRiesgo(): number {
    if (!this.resultado) return 0;
    return this.resultado.predicciones.filter((p) => p.clase_predicha > p.clase_actual).length;
  }

  get totalMunicipios(): number {
    return this.resultado?.predicciones.length ?? 0;
  }

  /** Matriz de confusión con las etiquetas de clase ya resueltas, para la tabla. */
  get filasMatrizConfusion() {
    if (!this.resultado) return [];
    const nombres = Object.values(this.resultado.clases);
    return this.resultado.matriz_confusion.map((fila, i) => ({
      real: nombres[i],
      valores: fila,
    }));
  }

  get nombresClases(): string[] {
    return this.resultado ? Object.values(this.resultado.clases) : [];
  }
}
