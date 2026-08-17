import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'panel' },
  {
    path: 'panel',
    loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  {
    path: 'historico',
    loadComponent: () => import('./features/historico/historico.component').then((m) => m.HistoricoComponent),
  },
  {
    path: 'prediccion',
    loadComponent: () => import('./features/prediccion/prediccion.component').then((m) => m.PrediccionComponent),
  },
  {
    path: 'municipios',
    loadComponent: () => import('./features/municipios/municipios.component').then((m) => m.MunicipiosComponent),
  },
  {
    path: 'temperatura',
    loadComponent: () => import('./features/temperatura/temperatura.component').then((m) => m.TemperaturaComponent),
  },
  {
    path: 'clasificacion',
    loadComponent: () =>
      import('./features/clasificacion/clasificacion.component').then((m) => m.ClasificacionComponent),
  },
  { path: '**', redirectTo: 'panel' },
];
