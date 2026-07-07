# Monitor de Sequía · México

Aplicación Angular para explorar el histórico de sequía por municipio en México
(2003–2023) y obtener una **predicción estadística** (tendencia + estacionalidad)
de la severidad esperada en los próximos 1 a 3 años.

## Datos

Los datos provienen de los reportes quincenales de sequía por municipio que
subiste (`Proyecto_Sequia.zip`). Se consolidaron 820,000+ lecturas en tres
archivos ya procesados dentro de `public/assets/data/`:

- `national.json` — serie nacional agregada.
- `entidades.json` — series por las 32 entidades.
- `municipios.json` — serie completa para 2,471 municipios (se carga solo al
  entrar a la pantalla "Municipios", por su tamaño).

## Pantallas

1. **Panel** — estado nacional actual + franja histórica de severidad (2003–2023).
2. **Histórico** — serie completa por estado o nacional, con gráfico y resumen.
3. **Predicción** — proyección estadística a 1/2/3 años, con banda de
   incertidumbre y probabilidad de sequía, explicando cómo se calculó.
4. **Municipios** — buscador para ver el histórico y una proyección a 12 meses
   de cualquier municipio.

### Sobre la "predicción"

No es un modelo meteorológico ni climático. Es una regresión lineal sobre la
tendencia histórica combinada con la estacionalidad promedio por mes del año,
con bandas de incertidumbre calculadas a partir de la dispersión de los
errores del propio modelo. Se explica esto directamente en la pantalla de
Predicción para que quede claro que es una estimación, no una certeza.

## Cómo correrla

```bash
npm install
npm start        # http://localhost:4200
```

Para generar una build de producción:

```bash
npm run build
```

Los archivos quedan en `dist/sequia-app/browser`. Puedes servirlos con
cualquier servidor estático (o subirlos a Netlify, Vercel, GitHub Pages, etc.).

## Actualizar los datos

Si consigues archivos más recientes de CONAGUA, puedes regenerar los tres
JSON de `public/assets/data/` reprocesando los Excel con un script similar
al usado para este proyecto (aplanar por municipio y fecha, mapear
D0–D4/"anormalmente seco"/"moderada"/... a un índice 0–5, y agregar por
estado y a nivel nacional).
