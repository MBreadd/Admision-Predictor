import { prepararVariables, predecir } from './modelo.js';
import { numero as n, periodo as p, escapar as e, nombre, sede, corte, filtrarCarreras, toCSV } from './utilidades.js';

const root = document.querySelector('#contenido');
const menuToggle = document.querySelector('.menu-toggle');
const toast = document.querySelector('#toast');
const mobileLayout = window.matchMedia('(max-width: 760px)');
const state = {
  page: 'inicio',
  query: '',
  site: 'todas',
  period: '',
  selected: '',
  compareA: '',
  compareB: '',
  score: '',
  forecastFor: '',
};
let data;
let model;
let modelError = '';

const byId = id => data.carreras.find(career => career.id === id);
const rowFor = (career, period = state.period) => career.historial.find(row => row.proceso === period);
const displayName = career => nombre(career.nombre);
const fullName = career => nombre(career.etiqueta);
const coverage = () => `${p(data.procesos[0])} a ${p(data.ultimo_proceso)}`;

function pageHeading(title, description, context = '') {
  return `<header class="page-heading">
    ${context ? `<p class="eyebrow">${context}</p>` : ''}
    <h1>${title}</h1>
    <p class="page-description">${description}</p>
  </header>`;
}

function careerOptions(selected) {
  return data.carreras.map(career => `<option value="${e(career.id)}" ${career.id === selected ? 'selected' : ''}>${e(fullName(career))}</option>`).join('');
}

function download(filename, contents, mime = 'text/csv;charset=utf-8;') {
  const url = URL.createObjectURL(new Blob([contents], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function notify(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => { toast.hidden = true; }, 3500);
}

function chartRange(series) {
  const values = series.flatMap(line => line.values).filter(Number.isFinite);
  if (!values.length) return null;
  return {
    min: Math.floor((Math.min(...values) - 40) / 100) * 100,
    max: Math.ceil((Math.max(...values) + 40) / 100) * 100,
  };
}

function lineChart(series, label, { range = chartRange(series), selectedPeriod = '' } = {}) {
  if (!range || !series.some(line => line.values.some(Number.isFinite))) {
    return '<p class="chart-empty">No hay cortes registrados para graficar.</p>';
  }

  const width = 480;
  const height = 204;
  const left = 49;
  const right = 26;
  const top = 17;
  const bottom = 31;
  const steps = Math.max(data.procesos.length - 1, 1);
  const x = index => left + index * (width - left - right) / steps;
  const y = value => top + (range.max - value) * (height - top - bottom) / (range.max - range.min);
  const guides = Array.from({ length: 5 }, (_, index) => {
    const value = range.min + (range.max - range.min) * index / 4;
    return `<line x1="${left}" x2="${width - right}" y1="${y(value)}" y2="${y(value)}"/>
      <text x="${left - 9}" y="${y(value) + 4}" text-anchor="end">${n(value)}</text>`;
  });
  const periods = data.procesos.map((period, index) => `<text x="${x(index)}" y="${height - 10}" text-anchor="middle"${period === selectedPeriod ? ' class="chart-period-selected"' : ''}>${p(period)}</text>`);
  const lines = series.map(({ name, tone, values }) => {
    let segments = '';
    let hasPrevious = false;
    const dots = values.map((value, index) => {
      if (!Number.isFinite(value)) {
        hasPrevious = false;
        return '';
      }
      segments += `${hasPrevious ? 'L' : 'M'}${x(index)},${y(value)} `;
      hasPrevious = true;
      const radius = data.procesos[index] === selectedPeriod ? 4.6 : 3.4;
      return `<circle cx="${x(index)}" cy="${y(value)}" r="${radius}">
        <title>${e(name)} · ${p(data.procesos[index])}: ${n(value, 3)} puntos</title>
      </circle>`;
    }).join('');
    return `<g class="chart-line chart-line--${tone}"><path d="${segments}"/>${dots}</g>`;
  }).join('');
  const description = series.map(({ name, values }) => {
    const readings = values.map((value, index) => `${p(data.procesos[index])}: ${Number.isFinite(value) ? n(value, 3) : 'sin corte'}`);
    return `${name}: ${readings.join(', ')}.`;
  }).join(' ');
  return `<svg class="line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${e(label)}">
    <title>${e(label)}</title>
    <desc>${e(description)}</desc>
    <g class="chart-guides" aria-hidden="true">${guides.join('')}${periods.join('')}</g>
    ${lines}
  </svg>`;
}

function homePage() {
  root.innerHTML = `<section class="home-hero" aria-labelledby="home-title">
    <div class="container hero-inner">
      <div class="hero-copy">
        <p class="eyebrow hero-period">UNMSM · ${coverage()}</p>
        <h1 id="home-title">Puntajes de ingreso a San Marcos</h1>
        <p>Busca una carrera y revisa con qué puntaje se ingresó en cada proceso.</p>
        <div class="hero-actions">
          <a class="button button--primary" href="#explorar">Buscar mi carrera</a>
          <a class="button button--light" href="https://github.com/MBreadd/Admision-Predictor" target="_blank" rel="noopener noreferrer" aria-label="Repositorio en GitHub (abre en una pestaña nueva)">GitHub</a>
        </div>
      </div>
      <div class="hero-escudo">
        <div class="crest-frame">
          <div class="crest-paper">
            <img src="/imagenes/escudo-unmsm.png" alt="Escudo de la Universidad Nacional Mayor de San Marcos" width="414" height="483" fetchpriority="high">
          </div>
        </div>
      </div>
    </div>
  </section>
  <section class="home-tools" aria-label="Herramientas">
    <div class="container tool-grid">
      <article>
        <h2>Explorar carreras</h2>
        <p>Busca por carrera, sede o proceso. Consulta el gráfico histórico y descarga sus cortes.</p>
        <a class="text-link" href="#explorar">Ver carreras <span aria-hidden="true">→</span></a>
      </article>
      <article>
        <h2>Comparar puntajes</h2>
        <p>Mira la evolución de dos carreras y compara tu puntaje con los cortes de cada proceso.</p>
        <a class="text-link" href="#comparar">Comparar puntajes <span aria-hidden="true">→</span></a>
      </article>
      <article>
        <h2>Simular un corte</h2>
        <p>Prueba una estimación histórica y revisa cuánto se alejó el modelo del corte real.</p>
        <a class="text-link" href="#estimacion">Probar el simulador <span aria-hidden="true">→</span></a>
      </article>
    </div>
  </section>`;
}

function historyTable(career) {
  const rows = career.historial.map(row => `<tr>
    <th scope="row">${p(row.proceso)}</th>
    <td class="numeric">${n(row.corte_primera, 3)}</td>
    <td class="numeric">${n(row.corte_segunda, 3)}</td>
    <td class="numeric">${n(row.registros)}</td>
  </tr>`).join('');
  return `<div class="table-scroll"><table class="data-table history-table">
    <caption class="sr-only">Cortes de ${e(fullName(career))} por proceso</caption>
    <thead><tr><th scope="col">Proceso</th><th scope="col" class="numeric">1.ª opción</th><th scope="col" class="numeric">2.ª opción</th><th scope="col" class="numeric">Registros 1.ª</th></tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function historyPanel(career) {
  if (!career) {
    return '<aside class="history-panel"><h2>Serie histórica</h2><p>Selecciona una carrera para consultar sus cortes.</p></aside>';
  }

  const row = rowFor(career);
  const series = [
    { name: 'Primera opción', tone: 'wine', values: data.procesos.map(period => corte(rowFor(career, period))) },
    { name: 'Segunda opción', tone: 'gold', values: data.procesos.map(period => corte(rowFor(career, period), 'segunda')) },
  ];
  return `<aside class="history-panel" aria-label="Serie histórica">
    <header class="history-heading">
      <p class="eyebrow">Serie histórica · ${coverage()}</p>
      <h2>${e(displayName(career))}</h2>
      <p>${e(sede(career.sede))} · ${p(state.period)}</p>
    </header>
    <dl class="history-current">
      <div><dt>Corte 1.ª opción</dt><dd>${n(row?.corte_primera, 3)}</dd></div>
      <div><dt>Corte 2.ª opción</dt><dd>${n(row?.corte_segunda, 3)}</dd></div>
    </dl>
    ${lineChart(series, `Evolución del corte de ${fullName(career)}`, { selectedPeriod: state.period })}
    <div class="chart-legend"><span><i></i> Primera opción</span><span><i></i> Segunda opción</span></div>
    ${career.notas.length ? `<p class="history-note">${career.notas.map(e).join(' ')}</p>` : ''}
    <details class="chart-details">
      <summary>Ver cifras por proceso</summary>
      ${historyTable(career)}
    </details>
    <div class="history-actions"><button class="button" id="download-career" type="button">Descargar CSV</button>
      <a class="text-link" href="#estimacion">Simular un corte</a>
    </div>
  </aside>`;
}

function exportCareer(career) {
  const headers = ['carrera', 'sede_en_etiqueta', 'proceso', 'registros_primera_opcion', 'examenes_validos', 'ingresantes_primera', 'ingresantes_segunda_destino', 'corte_primera', 'corte_segunda'];
  const rows = career.historial.map(row => [
    career.etiqueta, career.sede, row.proceso, row.registros, row.examenes_validos,
    row.ingresantes_primera, row.ingresantes_segunda, row.corte_primera, row.corte_segunda,
  ]);
  download(`${career.etiqueta.replace(/[^a-z0-9]+/g, '-')}.csv`, toCSV(headers, rows));
  notify('Histórico agregado descargado.');
}

function updateExploreSelection() {
  const career = byId(state.selected);
  document.querySelectorAll('#results-body [data-career]').forEach(row => {
    const isSelected = row.dataset.career === state.selected;
    row.classList.toggle('is-selected', isSelected);
    row.querySelector('button').setAttribute('aria-pressed', String(isSelected));
  });
  const detail = document.querySelector('#detail');
  detail.innerHTML = historyPanel(career);
  detail.querySelector('#download-career')?.addEventListener('click', () => exportCareer(career));
}

function updateExploreResults() {
  const careers = filtrarCarreras(data.carreras, state.query, state.site)
    .sort((a, b) => (rowFor(b)?.registros ?? -1) - (rowFor(a)?.registros ?? -1));
  if (!careers.some(career => career.id === state.selected)) state.selected = careers[0]?.id ?? '';
  document.querySelector('#list-count').textContent = `${careers.length} ${careers.length === 1 ? 'resultado' : 'resultados'}`;
  document.querySelector('#results-body').innerHTML = careers.length
    ? careers.map(career => {
      const row = rowFor(career);
      return `<tr data-career="${e(career.id)}">
        <th scope="row"><button class="career-choice" aria-pressed="false" type="button">${e(displayName(career))}<small class="mobile-site">${e(sede(career.sede))}</small></button></th>
        <td class="site-cell">${e(sede(career.sede))}</td>
        <td class="process-cell">${p(state.period)}</td>
        <td class="numeric">${n(row?.corte_primera, 3)}</td>
        <td class="second-cut-cell numeric">${n(row?.corte_segunda, 3)}</td>
      </tr>`;
    }).join('')
    : '<tr><td colspan="5" class="empty-row">No encontramos carreras con esos filtros.</td></tr>';
  document.querySelector('.explore-table-scroll').scrollTop = 0;
  updateExploreSelection();
}

function explorePage() {
  const sites = [...new Set(data.carreras.map(career => career.sede))].sort();
  root.innerHTML = `<section class="container feature-page">
    ${pageHeading('Buscador de puntajes de corte', 'Consulta los cortes de primera y segunda opción. Selecciona una carrera de la tabla para ver su serie histórica.', `Histórico · ${coverage()}`)}
    <section class="explore-filters" aria-label="Filtros de búsqueda">
      <div class="field search-field">
        <label for="search">Buscar escuela profesional</label>
        <input id="search" type="search" value="${e(state.query)}" placeholder="Ej. Medicina humana, Derecho…" autocomplete="off">
      </div>
      <div class="field">
        <label for="site">Sede en el nombre</label>
        <select id="site"><option value="todas">Todas las sedes</option>${sites.map(site => `<option value="${e(site)}" ${site === state.site ? 'selected' : ''}>${e(sede(site))}</option>`).join('')}</select>
      </div>
      <div class="field">
        <label for="period">Proceso</label>
        <select id="period">${[...data.procesos].reverse().map(period => `<option value="${period}" ${period === state.period ? 'selected' : ''}>${p(period)}</option>`).join('')}</select>
      </div>
    </section>
    <div class="explore-grid">
      <section class="explore-list" aria-label="Resultados de búsqueda">
        <div class="table-scroll explore-table-scroll" tabindex="0" role="region" aria-label="Tabla de puntajes de corte">
          <table class="data-table explore-table">
            <thead><tr>
              <th scope="col">Carrera</th>
              <th scope="col" class="site-cell">Sede</th>
              <th scope="col" class="process-cell">Proceso</th>
              <th scope="col" class="numeric">Corte 1.ª</th>
              <th scope="col" class="second-cut-cell numeric">Corte 2.ª</th>
            </tr></thead>
            <tbody id="results-body"></tbody>
          </table>
        </div>
        <p id="list-count" class="table-caption" role="status"></p>
      </section>
      <div id="detail"></div>
    </div>
  </section>`;

  for (const [id, key, eventName] of [['search', 'query', 'input'], ['site', 'site', 'change'], ['period', 'period', 'change']]) {
    document.querySelector(`#${id}`).addEventListener(eventName, event => {
      state[key] = event.target.value;
      updateExploreResults();
    });
  }
  document.querySelector('#results-body').addEventListener('click', event => {
    const row = event.target.closest('[data-career]');
    if (!row) return;
    state.selected = row.dataset.career;
    updateExploreSelection();
  });
  updateExploreResults();
}

function comparisonCard(key, career, tone) {
  return `<section class="comparison-card comparison-card--${tone}">
    <div class="field">
      <label for="compare-${key}">Carrera ${key.toUpperCase()}</label>
      <select id="compare-${key}">${careerOptions(career.id)}</select>
    </div>
    <details class="comparison-chart"${mobileLayout.matches ? '' : ' open'}>
      <summary>Ver gráfico histórico</summary>
      <div id="chart-${key}"></div>
    </details>
    <div class="comparison-cutoff">
      <span>Corte de 1.ª opción · ${p(data.ultimo_proceso)}</span>
      <strong id="cutoff-${key}"></strong>
    </div>
  </section>`;
}

function comparisonCell(career, period, score) {
  const threshold = rowFor(career, period)?.corte_primera;
  if (!Number.isFinite(threshold)) return '<span class="score-missing">Sin corte observado</span>';
  if (score === null) return `<span class="numeric">Corte: ${n(threshold, 3)}</span>`;

  const difference = score - threshold;
  const description = difference === 0
    ? 'Iguala el corte'
    : `${n(Math.abs(difference), 3)} puntos por ${difference > 0 ? 'encima' : 'debajo'}`;
  return `<strong class="${difference >= 0 ? 'score-at-or-above' : ''}">${description}</strong>
    <small class="score-reference">Corte: ${n(threshold, 3)}</small>`;
}

function updateScoreComparison(careers) {
  const entered = state.score === '' ? null : Number(state.score);
  const score = Number.isFinite(entered) ? entered : null;
  const rows = [...data.procesos].reverse().map(period => `<tr role="row">
    <th scope="row" role="rowheader">${p(period)}</th>
    ${careers.map(career => `<td role="cell"><span class="score-career" aria-hidden="true">${e(fullName(career))}</span>${comparisonCell(career, period, score)}</td>`).join('')}
  </tr>`).join('');
  document.querySelector('#score-results').innerHTML = `<table class="data-table score-table" role="table">
    <caption class="sr-only">Comparación con los cortes históricos de primera opción</caption>
    <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Proceso</th>${careers.map(career => `<th scope="col" role="columnheader">${e(fullName(career))}</th>`).join('')}</tr></thead>
    <tbody role="rowgroup">${rows}</tbody>
  </table>`;
  document.querySelector('#score-status').textContent = score === null
    ? 'Se muestran los cortes históricos de primera opción.'
    : `Comparación actualizada para ${n(score, 3)} puntos.`;
}

function updateComparison() {
  const careers = [byId(state.compareA), byId(state.compareB)];
  const series = careers.map((career, index) => ({
    name: fullName(career),
    tone: index === 0 ? 'wine' : 'gold',
    values: data.procesos.map(period => corte(rowFor(career, period))),
  }));
  const range = chartRange(series);
  for (const [index, key] of ['a', 'b'].entries()) {
    const career = careers[index];
    document.querySelector(`#chart-${key}`).innerHTML = lineChart([series[index]], `Cortes de primera opción de ${fullName(career)}`, { range });
    document.querySelector(`#cutoff-${key}`).textContent = n(rowFor(career, data.ultimo_proceso)?.corte_primera, 3);
  }
  updateScoreComparison(careers);
}

function comparePage() {
  root.innerHTML = `<section class="container feature-page">
    ${pageHeading('Comparar dos carreras y tu puntaje', 'Revisa la evolución de dos carreras lado a lado y compara tu puntaje con el corte de cada proceso.')}
    <div class="comparison-grid">
      ${comparisonCard('a', byId(state.compareA), 'wine')}
      ${comparisonCard('b', byId(state.compareB), 'gold')}
    </div>
    <section class="score-panel" aria-label="Comparar tu puntaje">
      <div class="field">
        <label for="user-score">Tu puntaje</label>
        <input id="user-score" type="number" step="any" inputmode="decimal" value="${e(state.score)}" placeholder="Ej. 1240" aria-describedby="score-help">
        <p id="score-help">Escríbelo para ver cuánto queda por encima o por debajo de cada corte observado.</p>
        <p class="scope-note">La comparación sirve como referencia histórica.</p>
      </div>
      <div id="score-results"></div>
      <p id="score-status" class="sr-only" role="status"></p>
    </section>
  </section>`;

  document.querySelector('#compare-a').addEventListener('change', event => {
    state.compareA = event.target.value;
    updateComparison();
  });
  document.querySelector('#compare-b').addEventListener('change', event => {
    state.compareB = event.target.value;
    updateComparison();
  });
  document.querySelector('#user-score').addEventListener('input', event => {
    state.score = event.target.value;
    updateScoreComparison([byId(state.compareA), byId(state.compareB)]);
  });
  updateComparison();
}

function forecastResult(career) {
  if (modelError) {
    return `<h2>Modelo no disponible</h2><p>${e(modelError)}</p><a class="text-link" href="#explorar">Consultar el histórico</a>`;
  }
  if (!model) return '<h2>Cargando el modelo…</h2>';
  if (state.forecastFor !== career.id) {
    return '<h2>Resultado de la simulación</h2><p>Elige una carrera y pulsa «Generar estimación» para ver su corte estimado.</p>';
  }

  const variables = prepararVariables(career.historial, model.proceso_objetivo);
  const previousCutoff = rowFor(career, model.entrenado_hasta)?.corte_primera;
  const detail = model.evaluacion.detalle.find(row => row.id === career.id);
  return `<header class="forecast-result-heading">
    <div>
      <p class="eyebrow">Simulación histórica · ${p(model.proceso_objetivo)}</p>
      <h2>${e(fullName(career))}</h2>
    </div>
    <p>Primera opción</p>
  </header>
  <dl class="forecast-values">
    <div>
      <dt>Puntaje estimado · ${p(model.proceso_objetivo)}</dt>
      <dd>
        <strong class="forecast-score">${variables ? n(predecir(model, variables), 2) : '—'}</strong>
        ${variables ? '' : '<p class="result-note">Historial insuficiente. Se necesitan cortes en los dos procesos inmediatamente anteriores.</p>'}
      </dd>
    </div>
    <div>
      <dt>Corte observado · ${p(model.entrenado_hasta)}</dt>
      <dd>
        <strong>${n(previousCutoff, 3)}</strong>
        ${Number.isFinite(previousCutoff) ? '' : '<p class="result-note">Sin corte de primera opción para ese proceso.</p>'}
      </dd>
    </div>
  </dl>
  ${detail ? `<details class="chart-details"><summary>Ver el resultado de esta carrera en la prueba</summary>
    <p>En ${p(model.evaluacion.proceso_prueba)}, el modelo estimó ${n(detail.estimado, 2)} puntos. El corte real fue ${n(detail.real, 3)}.</p>
  </details>` : ''}`;
}

function forecastPage() {
  const career = byId(state.selected) ?? data.carreras[0];
  state.selected = career.id;
  const evaluation = model?.evaluacion;
  const context = model ? `Demostración histórica · ${p(model.proceso_objetivo)}` : `Histórico · ${coverage()}`;
  root.innerHTML = `<section class="container feature-page">
    ${pageHeading('Estimación experimental de corte', `Elige una carrera para consultar una estimación de primera opción basada en los resultados de ${coverage()}.`, context)}
    <form class="forecast-form" id="forecast-form">
      <div class="field">
        <label for="forecast-career">Escuela profesional y sede</label>
        <select id="forecast-career">${careerOptions(career.id)}</select>
      </div>
      <button class="button button--primary" type="submit"${model ? '' : ' disabled'}>Generar estimación</button>
    </form>
    <section class="forecast-result" id="forecast-result" aria-label="Resultado de la simulación" aria-live="polite">
      ${forecastResult(career)}
    </section>
    <section class="metrics-panel">
      <h2>Cómo leer estas métricas</h2>
      <p>Si el modelo estimó 1200 y el corte real fue 1150, se alejó por 50 puntos. El error promedio indica cuánto se alejaron las estimaciones en la prueba.</p>
      ${evaluation ? `<p>En ${p(evaluation.proceso_prueba)}, el modelo se alejó <strong>${n(evaluation.mae_modelo, 1)} puntos en promedio</strong> en ${n(evaluation.filas_prueba)} casos. Usar el corte anterior como estimación dio un error promedio de <strong>${n(evaluation.mae_ultimo_corte, 1)} puntos</strong>.</p>` : ''}
      <a class="text-link" href="#datos">Ver metodología</a>
    </section>
  </section>`;

  const select = document.querySelector('#forecast-career');
  const result = document.querySelector('#forecast-result');
  select.addEventListener('change', () => {
    state.selected = select.value;
    state.forecastFor = '';
    result.innerHTML = forecastResult(byId(select.value));
  });
  document.querySelector('#forecast-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!model) return;
    state.forecastFor = select.value;
    result.innerHTML = forecastResult(byId(select.value));
  });
}

function exportHistoricalData() {
  const headers = ['etiqueta', 'sede', 'proceso', 'observado', 'registros_primera', 'ingresantes_primera', 'ingresantes_segunda_destino', 'corte_primera', 'corte_segunda'];
  const rows = data.carreras.flatMap(career => career.historial.map(row => [
    career.etiqueta, career.sede, row.proceso, row.observado, row.registros,
    row.ingresantes_primera, row.ingresantes_segunda, row.corte_primera, row.corte_segunda,
  ]));
  download('historico-unmsm-agregado.csv', toCSV(headers, rows));
}

function dataPage() {
  root.innerHTML = `<article class="container feature-page">
    <div class="methodology">
      ${pageHeading('Cómo se recopilan los datos y se calcula un puntaje de corte', `Serie histórica de ${coverage()} y criterios del proyecto.`)}
      <section class="method-section">
        <h2>De dónde salen los datos</h2>
        <p>El histórico reúne ${n(data.total_registros)} registros de ${coverage()}. La web publica resultados agregados por carrera, sede y proceso.</p>
        <p>Conservamos las ${n(data.carreras.length)} etiquetas del archivo original, incluidas variantes de una misma carrera. «Sin sede en etiqueta» indica que el nombre de origen no identifica una sede. El archivo carece de información sobre modalidad de admisión y vacantes oficiales.</p>
        <details class="chart-details">
          <summary>Archivo y columnas de origen</summary>
          <p>Fuente: <code>${e(data.archivo_fuente)}</code>. La primera opción agrupa los casos <code>obs = ingreso</code> por <code>carrera_1</code>. La segunda agrupa <code>obs = ingreso_2</code> por <code>carrera_2</code>. Ambos se agrupan también por proceso.</p>
        </details>
      </section>
      <section class="method-section">
        <h2>Cómo se calcula un puntaje de corte</h2>
        <p>Es el menor puntaje observado entre quienes ingresaron a una carrera en ese proceso. Calculamos por separado el corte de primera opción y el de segunda opción para quienes ingresaron a la carrera de destino.</p>
        <p>La cifra de registros cuenta a quienes eligieron esa carrera como primera opción, incluidas las ausencias. El símbolo «—» identifica un dato que falta.</p>
      </section>
      <section class="method-section">
        <h2>Cómo se prueba la estimación experimental</h2>
        <p>El modelo usa datos de los dos procesos anteriores, como los cortes y la cantidad de personas que rindieron el examen. Se evaluó con un proceso completo reservado para la prueba antes de entrenar la versión final con todo el histórico disponible.</p>
        <h3>¿Qué significa el error promedio?</h3>
        <p>Si el modelo estima 1200 puntos y el corte real es 1150, se alejó por 50 puntos. Para calcular el error absoluto medio (MAE), se promedia esa distancia en todos los casos de la prueba, contando por igual los errores por encima y por debajo.</p>
        <details class="chart-details">
          <summary>Detalles técnicos del modelo</summary>
          <p>Random Forest con 100 árboles, profundidad máxima de 6 y mínimo de 3 observaciones por hoja. La evaluación compara el modelo con usar el último corte como estimación. El modelo exportado calcula el resultado en el navegador.</p>
          <p>La estimación requiere dos procesos consecutivos con cortes. El error promedio describe el desempeño en la prueba histórica. Un rango de incertidumbre requeriría otro cálculo.</p>
        </details>
      </section>
      <section class="method-section">
        <h2>Descargar el histórico</h2>
        <p>Datos agregados de ${data.procesos.length} procesos, disponibles para consultar o reutilizar.</p>
        <div class="download-actions">
          <button class="button" id="download-all" type="button">Descargar CSV</button>
          <a class="button" href="/datos/historico.json" download>Descargar JSON</a>
        </div>
      </section>
    </div>
  </article>`;
  document.querySelector('#download-all').addEventListener('click', exportHistoricalData);
}

const views = {
  inicio: { title: 'Puntajes de ingreso a San Marcos', show: homePage },
  explorar: { title: 'Buscador de puntajes de corte', show: explorePage },
  comparar: { title: 'Comparar dos carreras y tu puntaje', show: comparePage },
  estimacion: { title: 'Estimación experimental de corte', show: forecastPage },
  datos: { title: 'Fuentes y metodología', show: dataPage },
};

function render() {
  const route = location.hash.slice(1);
  state.page = Object.hasOwn(views, route) ? route : 'inicio';
  toast.hidden = true;
  root.classList.toggle('site-main--home', state.page === 'inicio');
  document.querySelectorAll('[data-page]').forEach(link => {
    if (link.dataset.page === state.page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const view = views[state.page];
  document.title = `${view.title} · Admisión en datos UNMSM`;
  view.show();
}

function setMenuOpen(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
}

menuToggle.addEventListener('click', () => setMenuOpen(menuToggle.getAttribute('aria-expanded') === 'false'));
document.querySelector('.site-header').addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    setMenuOpen(false);
    menuToggle.focus();
  }
});
document.querySelector('.site-nav').addEventListener('click', event => {
  if (mobileLayout.matches && event.target.closest('a')?.getAttribute('href') === location.hash) {
    setMenuOpen(false);
    menuToggle.focus();
  }
});
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  root.focus();
});
mobileLayout.addEventListener('change', event => {
  setMenuOpen(false);
  document.querySelectorAll('.comparison-chart').forEach(chart => { chart.open = !event.matches; });
});

async function loadModel() {
  try {
    const response = await fetch('/datos/modelo.json');
    if (!response.ok) throw new Error('No se pudo cargar el modelo.');
    const exported = await response.json();
    if (exported.version !== 1 || exported.dataset_id !== data.dataset_id || exported.entrenado_hasta !== data.ultimo_proceso) {
      throw new Error('El modelo no corresponde a la versión del histórico.');
    }
    model = exported;
  } catch (error) {
    modelError = error.message;
  }
  if (state.page === 'estimacion') forecastPage();
}

async function start() {
  try {
    const response = await fetch('/datos/historico.json');
    if (!response.ok) throw new Error('No se pudo cargar el histórico.');
    data = await response.json();
    if (data.version !== 1 || !data.carreras?.length || !data.procesos?.length) {
      throw new Error('El histórico no tiene el formato esperado.');
    }

    state.period = data.ultimo_proceso;
    state.selected = data.carreras.find(career => career.etiqueta === 'medicina humana')?.id ?? data.carreras[0].id;
    state.compareA = data.carreras.find(career => career.etiqueta === 'ingenieria de sistemas')?.id ?? state.selected;
    state.compareB = data.carreras.find(career => career.etiqueta === 'derecho')?.id ?? data.carreras[1]?.id ?? state.selected;
    render();
    window.addEventListener('hashchange', () => {
      setMenuOpen(false);
      render();
      window.scrollTo(0, 0);
      root.focus({ preventScroll: true });
    });
    await loadModel();
  } catch (error) {
    root.innerHTML = `<div class="container error-box" role="alert">
      <h1>No pudimos cargar los datos</h1><p>${e(error.message)}</p>
      <button class="button" id="retry" type="button">Volver a intentar</button>
    </div>`;
    document.querySelector('#retry').addEventListener('click', () => location.reload());
  }
}

start();
