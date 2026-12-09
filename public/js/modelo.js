// El entrenamiento se hace en el repositorio de datos. Aquí solo hay inferencia.
export function procesoAnterior(proceso) {
  if (!/^\d{4}_[12]$/.test(proceso)) throw new Error('Proceso no válido.');
  const [year, cycle] = proceso.split('_').map(Number);
  return cycle === 2 ? `${year}_1` : `${year - 1}_2`;
}

export function prepararVariables(historial, objetivo) {
  const previo = procesoAnterior(objetivo);
  const a = historial.find(r => r.proceso === previo);
  const b = historial.find(r => r.proceso === procesoAnterior(previo));
  if (!a || !b || a.corte_primera === null || b.corte_primera === null ||
      !a.ingresantes_primera || !b.examenes_validos) return null;
  const x = [a.corte_primera, (a.corte_primera + b.corte_primera) / 2,
    a.promedio_ingresantes, a.maximo_ingresantes, a.examenes_validos,
    a.ingresantes_primera, a.examenes_validos / a.ingresantes_primera,
    (a.examenes_validos - b.examenes_validos) / b.examenes_validos,
    a.corte_primera - b.corte_primera, Number(objetivo.split('_')[1])];
  return x.every(Number.isFinite) ? x : null;
}

export function predecir(modelo, variables) {
  if (!variables || variables.length !== modelo.variables.length || !variables.every(Number.isFinite)) {
    throw new Error('Faltan variables históricas para esta carrera.');
  }
  if (!modelo.arboles?.length) throw new Error('El modelo no contiene árboles.');
  // scikit-learn convierte las entradas de sus árboles a float32.
  const x = variables.map(Math.fround);
  let total = 0;
  for (const tree of modelo.arboles) {
    let node = 0;
    while (tree.izquierda[node] !== -1) {
      node = x[tree.variable[node]] <= tree.umbral[node]
        ? tree.izquierda[node] : tree.derecha[node];
    }
    total += tree.valor[node];
  }
  return total / modelo.arboles.length;
}
