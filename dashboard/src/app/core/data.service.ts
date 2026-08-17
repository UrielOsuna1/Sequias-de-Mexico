import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay, map } from 'rxjs';
import { MunicipiosDataset, PuntoTemperatura, ResultadoClasificacion, SeriePunto } from './models';

@Injectable({ providedIn: 'root' })
export class DataService {
  private national$?: Observable<SeriePunto[]>;
  private entidades$?: Observable<Record<string, SeriePunto[]>>;
  private municipios$?: Observable<MunicipiosDataset>;
  private temperatura$?: Observable<PuntoTemperatura[]>;
  private clasificacion$?: Observable<ResultadoClasificacion>;

  constructor(private http: HttpClient) {}

  getNacional(): Observable<SeriePunto[]> {
    if (!this.national$) {
      this.national$ = this.http
        .get<SeriePunto[]>('assets/data/national.json')
        .pipe(shareReplay(1));
    }
    return this.national$;
  }

  getEntidades(): Observable<Record<string, SeriePunto[]>> {
    if (!this.entidades$) {
      this.entidades$ = this.http
        .get<Record<string, SeriePunto[]>>('assets/data/entidades.json')
        .pipe(shareReplay(1));
    }
    return this.entidades$;
  }

  getNombresEntidades(): Observable<string[]> {
    return this.getEntidades().pipe(map((d) => Object.keys(d).sort()));
  }

  /** Dataset municipal: se carga bajo demanda porque es el más pesado (~2.5 MB). */
  getMunicipios(): Observable<MunicipiosDataset> {
    if (!this.municipios$) {
      this.municipios$ = this.http
        .get<MunicipiosDataset>('assets/data/municipios.json')
        .pipe(shareReplay(1));
    }
    return this.municipios$;
  }

  /** Serie mensual de temperatura media nacional, usada como dataset del algoritmo de aprendizaje supervisado. */
  getTemperatura(): Observable<PuntoTemperatura[]> {
    if (!this.temperatura$) {
      this.temperatura$ = this.http
        .get<PuntoTemperatura[]>('assets/data/temperatura.json')
        .pipe(shareReplay(1));
    }
    return this.temperatura$;
  }

  /**
   * Resultado del modelo de clasificación supervisada (Fase 3, Python), con
   * la predicción de severidad del siguiente periodo por municipio y las
   * métricas de evaluación del modelo. Generado por
   * modelo/modelo_clasificacion_sequia.py.
   */
  getClasificacion(): Observable<ResultadoClasificacion> {
    if (!this.clasificacion$) {
      this.clasificacion$ = this.http
        .get<ResultadoClasificacion>('assets/data/clasificacion.json')
        .pipe(shareReplay(1));
    }
    return this.clasificacion$;
  }
}
