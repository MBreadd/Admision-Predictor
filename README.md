# Admisión en datos · UNMSM

Web independiente para explorar los cortes históricos de San Marcos, comparar carreras y simular un corte de primera opción. El histórico actual va de **2023-II a 2025-II**.

## Ejecutar en local

Con Node.js 20 o superior, ejecuta este comando desde la carpeta del proyecto.

```bash
npm run dev
```

Abre [localhost:3000](http://localhost:3000/).

## Datos y modelo

- [historico.json](public/datos/historico.json) contiene las cifras agregadas por carrera, sede y proceso.
- [modelo.json](public/datos/modelo.json) contiene el Random Forest ya entrenado y sus métricas. La versión actual simula **2026-I**.
- [modelo.js](public/js/modelo.js) calcula las variables de los dos procesos anteriores y usa el bosque para estimar el corte en el navegador.
- [comprobacion.json](public/datos/comprobacion.json) permite verificar que JavaScript reproduzca las predicciones de Python.

En la prueba de 2025-II, el modelo se alejó del corte real por **83,8 puntos en promedio**. Usar el último corte como estimación dio un error promedio de **82,8 puntos**.

## Añadir 2026-I y 2026-II

1. En el proyecto de análisis, incorpora los CSV reales con el bloque «Añadimos procesos 2026-I y 2026-II» de `02_limpieza/02_limpieza.ipynb`. Revisa los nombres de carrera y sede antes de generar el CSV consolidado.
2. Entrena en Python y regenera los tres JSON juntos con `exportar_para_web.py`. El exportador se distribuyó por separado y debe recuperarse si falta. El notebook antiguo de modelado es un borrador con otras variables.
3. Reemplaza los tres archivos de `public/datos/` con la misma exportación y ejecuta `npm test`.

Con ambos procesos incorporados y el flujo actual de entrenamiento, **2026-II** queda como prueba temporal y **2027-I** como siguiente objetivo experimental.

## Vercel

Importa el repositorio. La configuración sirve `public/` como sitio estático y ejecuta las pruebas con `npm run build`. [vercel.json](vercel.json)

Proyecto de Luis Mario Saldaña. [LinkedIn](https://www.linkedin.com/in/mario-saldana-sanchez/)
