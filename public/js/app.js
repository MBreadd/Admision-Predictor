import { prepararVariables, predecir } from './modelo.js';
import { numero as n, periodo as p, escapar as e, nombre, sede, corte, filtrarCarreras, toCSV } from './utilidades.js';

const root = document.querySelector('#contenido');
let data;
let model = null;
let modelError = '';
const state = { page: 'inicio', query: '', site: 'todas', period: '', selected: '', option: 'primera', compareA: '', compareB: '', forecastFor: '' };
const pages = { inicio: 'Puntajes de ingreso a San Marcos', explorar: 'Cortes de admisión', comparar: 'Comparar puntajes', estimacion: 'Simular un corte', datos: 'Fuentes y metodología' };
const byId = id => data.carreras.find(c => c.id === id);
const rowFor = (career, period = state.period) => career?.historial.find(r => r.proceso === period);
const displayName = career => nombre(career.nombre);
const fullName = career => nombre(career.etiqueta);
const header = (title, description, coverage = '') => `<header class="page-head"><div><h1>${title}</h1><p class="subtitle">${description}</p></div>${coverage ? `<p class="page-coverage">${coverage}</p>` : ''}</header>`;
const numberOption = state => state === 'primera' ? '1.ª' : '2.ª';
function options(careers, selected) {
  return careers.map(c => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${e(fullName(c))}</option>`).join('');
}
function notify(text) {
  const toast = document.querySelector('#toast');
  toast.textContent = text; toast.hidden = false;
  clearTimeout(notify.timer); notify.timer = setTimeout(() => { toast.hidden = true; }, 3500);
}
function download(filename, contents, mime = 'text/csv;charset=utf-8;') {
  const url = URL.createObjectURL(new Blob([contents], { type: mime }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename;
  document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function lineChart(series, label, chosenPeriod = '', showLabels = true) {
  const all = series.flatMap(s => s.values).filter(Number.isFinite);
  if (!all.length) return '<div class="empty">No hay cortes registrados para esta selección.</div>';
  const compact = window.innerWidth < 650;
  const w = compact ? 390 : 640, h = 235, left = compact ? 43 : 53, right = compact ? 25 : 31, top = 24, bottom = 37;
  let min = Math.floor((Math.min(...all) - 65) / 100) * 100;
  let max = Math.ceil((Math.max(...all) + 65) / 100) * 100;
  if (max === min) max += 200;
  const x = i => left + i * (w - left - right) / Math.max(data.procesos.length - 1, 1);
  const y = value => top + (max - value) / (max - min) * (h - top - bottom);
  let svg = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${e(label)}"><title>${e(label)}</title>`;
  for (let i = 0; i <= 4; i++) {
    const value = min + (max - min) * i / 4;
    svg += `<path d="M${left},${y(value)} H${w-right}" stroke="#eeede7" stroke-dasharray="3 4"/><text x="${left-12}" y="${y(value)+4}" text-anchor="end" font-size="10" fill="#99958b">${n(value)}</text>`;
  }
  data.procesos.forEach((period, i) => {
    svg += `<text x="${x(i)}" y="${h-12}" text-anchor="middle" font-size="10" fill="${period === chosenPeriod ? '#722c38' : '#99958b'}">${p(period)}</text>`;
  });
  series.forEach((s, si) => {
    let path = '', open = false;
    const color = si === 0 ? '#722c38' : '#3c7265';
    s.values.forEach((value, i) => {
      if (value === null || !Number.isFinite(value)) { open = false; return; }
      path += `${open ? 'L' : 'M'}${x(i)},${y(value)} `;
      open = true;
    });
    svg += `<path d="${path}" stroke="${color}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    s.values.forEach((value, i) => {
      if (value === null || !Number.isFinite(value)) return;
      const selected = data.procesos[i] === chosenPeriod;
      if (selected) svg += `<circle cx="${x(i)}" cy="${y(value)}" r="8" fill="${color}" opacity=".12"/>`;
      svg += `<circle cx="${x(i)}" cy="${y(value)}" r="${selected ? 4 : 3.2}" fill="white" stroke="${color}" stroke-width="2" tabindex="0" aria-label="${e(s.name)}, ${p(data.procesos[i])}: ${n(value, 3)} puntos"><title>${e(s.name)} · ${p(data.procesos[i])}: ${n(value, 3)} puntos</title></circle>`;
      if (showLabels) svg += `<text x="${x(i)}" y="${y(value)-13}" text-anchor="middle" font-size="10" fill="${color}">${n(value, 1)}</text>`;
    });
  });
  return `<div class="chart">${svg}</svg></div>`;
}

function historyTable(career, option = 'primera') {
  return `<div class="table-container"><table><caption class="visually-hidden">Histórico de ${e(fullName(career))}</caption><thead><tr><th>Proceso</th><th>Corte ${numberOption(option)}</th><th>Registros 1.ª</th><th>Ingresantes ${numberOption(option)}</th></tr></thead><tbody>${career.historial.map(r => `<tr><td>${p(r.proceso)}</td><td>${n(corte(r, option), 3)}</td><td>${n(r.registros)}</td><td>${n(r[`ingresantes_${option}`])}</td></tr>`).join('')}</tbody></table></div>`;
}
function detailPanel() {
  const career = byId(state.selected);
  if (!career) return '<div class="panel empty">Busca una carrera para consultar sus resultados.</div>';
  const row = rowFor(career), first = state.option === 'primera';
  const rows = career.historial;
  const validCount = rows.filter(r => corte(r, state.option) !== null).length;
  const previous = rows[rows.findIndex(r => r.proceso === state.period) - 1];
  const a = corte(row, state.option), b = corte(previous, state.option);
  const delta = a !== null && b !== null ? a - b : null;
  const admissions = row?.[`ingresantes_${state.option}`];
  const notes = [...career.notas];
  if (!row?.observado) notes.unshift('Esta etiqueta no tiene registros en el proceso seleccionado. No equivale a cierre de la carrera.');
  else if (a === null) notes.unshift('Hay registros, pero no se observa un ingresante con puntaje en esta opción. No se asigna un corte de cero.');
  return `<section class="panel" aria-label="Detalle de carrera"><div class="detail-header"><div><h2>${e(displayName(career))}</h2><small>${e(sede(career.sede))} <span aria-hidden="true">·</span> ${p(state.period)}</small></div><span class="pill ${validCount < 3 ? 'warn' : ''}">${validCount} cortes observados</span></div>
    <div class="tabs" role="group" aria-label="Opción de ingreso"><button class="tab ${first ? 'active' : ''}" data-option="primera" aria-pressed="${first}">Primera opción</button><button class="tab ${!first ? 'active' : ''}" data-option="segunda" aria-pressed="${!first}">Segunda opción</button></div>
    <div class="detail-kpis"><div><span>Corte observado</span><strong class="primary">${n(a, 3)}</strong><small>Puntaje mínimo de ingresantes</small></div><div><span>Ingresantes ${numberOption(state.option)}</span><strong>${n(admissions)}</strong><small>No equivale a vacantes ofertadas</small></div><div><span>Variación</span><strong>${delta === null ? '—' : `${delta > 0 ? '+' : ''}${n(delta, 1)}`}</strong><small>Frente al proceso anterior</small></div></div>
    ${lineChart([{ name: displayName(career), values: rows.map(r => corte(r, state.option)) }], `Evolución del corte de ${fullName(career)}`, state.period)}
    <div class="chart-caption"><span class="chart-legend"><i class="legend-line"></i>Corte de ${first ? 'primera' : 'segunda'} opción</span><span>Los huecos son datos no observados</span></div>
    ${notes.length ? `<div class="note warning">${notes.map(e).join('<br>')}</div>` : ''}
    <details><summary>Ver cifras por proceso</summary>${historyTable(career, state.option)}</details>
    <div class="detail-footer"><button class="ghost-btn" id="download-career">Descargar CSV ↓</button><button class="primary-btn" id="go-forecast">Explorar estimación de 1.ª opción →</button></div></section>`;
}
function careerList() {
  return filtrarCarreras(data.carreras, state.query, state.site).sort((a,b) => (rowFor(b)?.registros ?? -1) - (rowFor(a)?.registros ?? -1));
}
function updateExploreResults() {
  const careers = careerList();
  if (!careers.some(c => c.id === state.selected)) state.selected = careers[0]?.id ?? '';
  document.querySelector('#list-count').textContent = `${careers.length} etiquetas`;
  document.querySelector('#career-list').innerHTML = careers.length ? careers.map(c => {
    const row = rowFor(c);
    return `<button class="career-button ${c.id === state.selected ? 'selected' : ''}" data-career="${c.id}" aria-pressed="${c.id === state.selected}"><span><strong>${e(displayName(c))}</strong><small>${e(sede(c.sede))} · ${row?.observado ? `${n(row.registros)} registros` : 'Sin registros en este proceso'}</small></span><span class="score">${n(corte(row, state.option), 1)}</span></button>`;
  }).join('') : '<p class="empty">No encontramos esa carrera. Prueba con otro nombre o sede.</p>';
  document.querySelector('#detail').innerHTML = detailPanel();
  document.querySelectorAll('[data-career]').forEach(button => button.addEventListener('click', () => { state.selected = button.dataset.career; updateExploreResults(); }));
  document.querySelectorAll('[data-option]').forEach(button => button.addEventListener('click', () => { state.option = button.dataset.option; updateExploreResults(); }));
  document.querySelector('#download-career')?.addEventListener('click', () => exportCareer(byId(state.selected)));
  document.querySelector('#go-forecast')?.addEventListener('click', () => { location.hash = 'estimacion'; });
}
function exportCareer(career) {
  const headers = ['carrera','sede_en_etiqueta','proceso','registros_primera_opcion','examenes_validos','ingresantes_primera','ingresantes_segunda_destino','corte_primera','corte_segunda'];
  download(`${career.etiqueta.replace(/[^a-z0-9]+/g,'-')}.csv`, toCSV(headers, career.historial.map(r => [career.etiqueta,career.sede,r.proceso,r.registros,r.examenes_validos,r.ingresantes_primera,r.ingresantes_segunda,r.corte_primera,r.corte_segunda])));
  notify('Histórico agregado descargado.');
}
function homePage() {
  root.innerHTML = `<section class="home-hero" aria-labelledby="home-title">
    <div class="home-intro">
      <p class="home-period">Resultados de ${p(data.procesos[0])} a ${p(data.ultimo_proceso)}</p>
      <h1 id="home-title">Puntajes de ingreso a San Marcos</h1>
      <p>Busca una carrera y revisa con qué puntaje se ingresó en cada proceso.</p>
      <div class="home-actions">
        <a class="home-cta" href="#explorar">Buscar mi carrera <span aria-hidden="true">→</span></a>
        <a class="home-cta home-cta--repo" href="https://github.com/MBreadd/Admision-Predictor" target="_blank" rel="noopener noreferrer" aria-label="Repositorio en GitHub (abre en una pestaña nueva)">GitHub <span aria-hidden="true">↗</span></a>
      </div>
    </div>
    <div class="home-escudo">
      <img src="/imagenes/escudo-unmsm.png" alt="Escudo de la Universidad Nacional Mayor de San Marcos" width="414" height="483" fetchpriority="high">
    </div>
  </section>
  <section class="home-tools" aria-label="Herramientas">
    <a href="#explorar">
      <h2>Explorar carreras <span aria-hidden="true">↗</span></h2>
      <p>Revisa los cortes por sede, proceso y opción de ingreso.</p>
    </a>
    <a href="#comparar">
      <h2>Comparar puntajes <span aria-hidden="true">↗</span></h2>
      <p>Mira dos carreras lado a lado o compara tu puntaje con un corte pasado.</p>
    </a>
    <a href="#estimacion">
      <h2>Simular un corte <span aria-hidden="true">↗</span></h2>
      <p>Prueba el modelo con datos históricos y revisa qué tan cerca estuvo.</p>
    </a>
  </section>`;
}

function explorePage() {
  const summary = data.resumen.find(r => r.proceso === state.period);
  const totalLabels = data.carreras.filter(c => rowFor(c)?.observado).length;
  const sites = [...new Set(data.carreras.map(c => c.sede))].sort();
  const coverage = `Histórico de ${p(data.procesos[0])} a ${p(data.ultimo_proceso)}`;
  root.innerHTML = header('Cortes de admisión', 'Consulta los puntajes de corte por carrera, sede y proceso.', coverage) +
    `<section class="summary" aria-label="Resumen de ${p(state.period)}">
      <div class="summary-card"><span class="label">Registros</span><strong class="value">${n(summary?.registros)}</strong><span class="detail">Incluye ausencias</span></div>
      <div class="summary-card"><span class="label">Ingresantes observados</span><strong class="value">${n(summary?.ingresantes)}</strong><span class="detail">Primera y segunda opción</span></div>
      <div class="summary-card"><span class="label">Etiquetas con registros</span><strong class="value">${n(totalLabels)}</strong><span class="detail">Carreras y sedes</span></div>
    </section>
    <section class="filters" aria-label="Filtros de búsqueda">
      <div class="field search"><label for="search">Buscar carrera</label><input type="search" id="search" placeholder="Medicina, ingeniería de sistemas, derecho…" value="${e(state.query)}" autocomplete="off"></div>
      <div class="field site"><label for="site">Sede en el nombre</label><select id="site"><option value="todas">Todas las sedes</option>${sites.map(s => `<option value="${e(s)}" ${s === state.site ? 'selected' : ''}>${e(sede(s))}</option>`).join('')}</select></div>
      <div class="field process"><label for="period">Proceso</label><select id="period">${data.procesos.map(v => `<option value="${v}" ${v === state.period ? 'selected' : ''}>${p(v)}</option>`).join('')}</select></div>
    </section>
    <div class="explore-grid"><section class="panel"><div class="panel-title"><h2>Carreras y sedes</h2><span class="count" id="list-count"></span></div><div class="career-list" id="career-list" aria-label="Resultados de búsqueda"></div></section><div id="detail"></div></div>
    <aside class="under-grid"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/></svg><span>Un corte histórico es el menor puntaje observado entre los ingresantes. No es un requisito fijo ni una garantía de ingreso.</span></aside>`;
  updateExploreResults();
  document.querySelector('#search').addEventListener('input', event => { state.query = event.target.value; updateExploreResults(); });
  document.querySelector('#site').addEventListener('change', event => { state.site = event.target.value; updateExploreResults(); });
  document.querySelector('#period').addEventListener('change', event => { state.period = event.target.value; explorePage(); });
}

function comparePage() {
  const a = byId(state.compareA), b = byId(state.compareB);
  root.innerHTML = header('Comparar puntajes', 'Consulta cómo cambiaron los cortes de primera opción de dos carreras.') +
    `<div class="compare-filters"><div class="field"><label for="compare-a">PRIMERA CARRERA</label><select id="compare-a">${options(data.carreras,state.compareA)}</select></div><div class="field"><label for="compare-b">SEGUNDA CARRERA</label><select id="compare-b">${options(data.carreras,state.compareB)}</select></div></div>
    <div class="comparison-layout"><section class="panel"><div class="panel-title"><h2>Evolución del corte de primera opción</h2><span class="count">Puntos</span></div>${lineChart([{name: fullName(a), values: a.historial.map(r => r.corte_primera)}, {name: fullName(b), values: b.historial.map(r => r.corte_primera)}], 'Comparación de cortes de dos carreras', '', false)}<div class="legend-multi"><span><i class="dot-1"></i>${e(fullName(a))}</span><span><i class="dot-2"></i>${e(fullName(b))}</span></div>
    <div class="table-container"><table><thead><tr><th>Proceso</th><th>Carrera 1</th><th>Carrera 2</th></tr></thead><tbody>${data.procesos.map((period,i) => `<tr><td>${p(period)}</td><td>${n(a.historial[i].corte_primera,3)}</td><td>${n(b.historial[i].corte_primera,3)}</td></tr>`).join('')}</tbody></table></div><div class="note">Un espacio vacío indica que no hay un corte observado; no se une la curva a través del hueco.</div></section>
    <section class="panel panel-pad"><p class="eyebrow">REFERENCIA HISTÓRICA</p><h2>¿Dónde se ubica tu puntaje?</h2><p class="inline-note">Compara un puntaje con los cortes de un proceso anterior. No calcula una probabilidad de ingreso.</p><form id="score-form"><div class="field spaced"><label for="compare-period">PROCESO DE REFERENCIA</label><select id="compare-period">${data.procesos.map(period => `<option value="${period}" ${period === state.period ? 'selected':''}>${p(period)}</option>`).join('')}</select></div><div class="form-row"><div class="field"><label for="user-score">TU PUNTAJE</label><input id="user-score" type="number" step="any" placeholder="Ej. 1 200" required></div><button class="primary-btn" type="submit">Comparar</button></div></form><div id="score-result" class="comparison-result" aria-live="polite"></div><p class="inline-note">El puntaje se usa solo en tu navegador. No se almacena ni modifica el modelo.</p></section></div>`;
  for (const key of ['a','b']) document.querySelector(`#compare-${key}`).addEventListener('change', event => { state[key === 'a' ? 'compareA' : 'compareB'] = event.target.value; comparePage(); });
  document.querySelector('#score-form').addEventListener('submit', event => {
    event.preventDefault();
    const value = Number(document.querySelector('#user-score').value);
    if (!Number.isFinite(value)) return;
    const period = document.querySelector('#compare-period').value;
    document.querySelector('#score-result').innerHTML = [a,b].map(c => {
      const cutoff = rowFor(c, period)?.corte_primera;
      if (cutoff === null) return `<p><strong>${e(fullName(c))}</strong><br>Sin corte observado en ${p(period)}.</p>`;
      const diff = value - cutoff;
      return `<p><strong>${e(fullName(c))}</strong><br>${n(Math.abs(diff),3)} puntos ${diff >= 0 ? 'por encima del' : 'por debajo del'} corte observado (${n(cutoff,3)}).</p>`;
    }).join('') + '<p>Esta diferencia no determina si habrías obtenido una vacante.</p>';
  });
}

function forecastResult(career) {
  if (modelError) return `<h2>Modelo no disponible</h2><p>${e(modelError)}</p><a class="text-link" href="#explorar">Consultar el histórico</a>`;
  if (!model) return '<h2>Cargando el modelo…</h2>';
  if (state.forecastFor !== career.id) {
    return `<h2>Resultado</h2>
      <p>Elige una carrera y pulsa «Generar estimación».</p>`;
  }

  const variables = prepararVariables(career.historial, model.proceso_objetivo);
  const evaluation = model.evaluacion;
  const detail = evaluation.detalle.find(row => row.id === career.id);
  return `<div class="result-content">
    <h2>${variables ? 'Corte estimado de primera opción' : 'Historial insuficiente'}</h2>
    <p>${e(fullName(career))} · ${p(model.proceso_objetivo)}</p>
    ${variables ? `<p class="result-score"><strong>${n(predecir(model, variables), 1)}</strong> puntos</p>
      <p>Último corte observado: <strong>${n(variables[0], 3)}</strong> puntos</p>`
      : '<p>Este programa necesita cortes en los dos procesos inmediatamente anteriores para generar una estimación.</p>'}
    <details class="result-evaluation">
      <summary>¿Qué tan cerca estuvo el modelo?</summary>
      <p>En la prueba de ${p(evaluation.proceso_prueba)}, el modelo se alejó del corte real por <strong>${n(evaluation.mae_modelo, 1)} puntos en promedio</strong> (${evaluation.filas_prueba} casos). Usar el corte anterior como estimación dio un error promedio de <strong>${n(evaluation.mae_ultimo_corte, 1)} puntos</strong>.</p>
      <p>Por ejemplo, si se estiman 1200 puntos y el corte fue 1150, el error es de 50 puntos. Cuanto menor sea el promedio, más cerca estuvieron las estimaciones en esa prueba.</p>
      ${detail ? `<p>Para esta carrera, el modelo estimó ${n(detail.estimado, 1)} puntos en la prueba. El corte fue ${n(detail.real, 3)}.</p>` : ''}
      <a class="text-link" href="#datos">Ver metodología</a>
    </details>
  </div>`;
}

function forecastPage() {
  const career = byId(state.selected) ?? data.carreras[0];
  state.selected = career.id;
  const target = model ? p(model.proceso_objetivo).split('-') : ['—', '—'];

  root.innerHTML = header('Simular un corte', 'Consulta la estimación histórica de primera opción.') +
    `<section class="simulator" aria-label="Simulador de corte">
    <form class="simulator-form" id="forecast-form">
      <div class="field">
        <label for="forecast-career">Carrera y sede</label>
        <select id="forecast-career">${options(data.carreras, career.id)}</select>
      </div>
      <dl class="simulator-period">
        <div><dt>Año</dt><dd>${target[0]}</dd></div>
        <div><dt>Proceso</dt><dd>${model ? `Proceso ${target[1]}` : '—'}</dd></div>
      </dl>
      <p class="simulator-note"><strong>Simulación histórica</strong><br>Datos de admisión hasta ${p(data.ultimo_proceso)}.</p>
      <button class="primary-btn simulator-submit" type="submit" ${model ? '' : 'disabled'}>Generar estimación</button>
    </form>
    <section class="simulator-results" id="forecast-result" aria-label="Resultado de la simulación" aria-live="polite">
      ${forecastResult(career)}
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

function dataPage() {
  root.innerHTML = header('Fuentes y metodología', 'Cobertura del histórico, cálculo de cortes y evaluación del modelo.') +
    `<div class="info-grid"><section class="panel panel-pad copy">
      <h2>De dónde salen los puntajes</h2>
      <p>El histórico reúne ${n(data.total_registros)} registros de ${p(data.procesos[0])} a ${p(data.ultimo_proceso)}. La web muestra cifras por carrera y proceso, sin nombres ni códigos de postulantes.</p>
      <h2>Qué es el corte</h2>
      <p>Es el puntaje más bajo entre las personas que ingresaron a una carrera en un proceso. Calculamos un corte para quienes ingresaron en primera opción y otro para quienes ingresaron en segunda opción.</p>
      <p>La cifra de registros cuenta a quienes eligieron esa carrera como primera opción, incluidas las ausencias. Quienes entraron en segunda opción pueden haber postulado primero a otra carrera.</p>
      <h2>Cómo leer los nombres y las sedes</h2>
      <p>La web conserva los nombres del archivo original. Una misma carrera puede aparecer con variantes de nombre o con sedes distintas. Cuando el nombre no indica una sede, aparece «Sin sede en etiqueta».</p>
      <h2>Qué falta en el histórico</h2>
      <p>El archivo no incluye las modalidades de admisión ni las vacantes oficiales. Antes de usar estimaciones para un examen futuro, habría que actualizar los datos y revisar si cambiaron las reglas o la escala de puntajes.</p>
      <details class="model-details">
        <summary>Archivo y columnas de origen</summary>
        <p>Fuente: <code>${e(data.archivo_fuente)}</code>. La primera opción agrupa los casos <code>obs = ingreso</code> por <code>carrera_1</code>. La segunda agrupa <code>obs = ingreso_2</code> por <code>carrera_2</code>. Ambos se agrupan también por proceso.</p>
      </details>
    </section>
    <div class="section-stack"><section class="panel panel-pad"><h2>Descargar el histórico</h2><div class="plain-stat"><span>Registros de origen</span><strong>${n(data.total_registros)}</strong></div><div class="plain-stat"><span>Etiquetas de carrera y sede</span><strong>${data.carreras.length}</strong></div><div class="plain-stat"><span>Procesos</span><strong>${data.procesos.length}</strong></div><div class="plain-stat"><span>Último proceso</span><strong>${p(data.ultimo_proceso)}</strong></div><div class="download-row"><button id="download-all">Descargar CSV ↓</button><button id="download-json">Descargar JSON ↓</button></div></section>
    <section class="panel panel-pad copy">
      <h2>Cómo se prueba el modelo</h2>
      <p>Para cada carrera, el modelo usa datos de los dos procesos anteriores, como los cortes y la cantidad de personas que rindieron el examen. Se probó con un proceso completo que se había reservado para la evaluación.</p>
      <h3>¿Qué significa el error promedio?</h3>
      <p>Si el modelo estima 1200 puntos y el corte real es 1150, se alejó por 50 puntos. Se promedia esa distancia para todos los casos de la prueba, tanto si la estimación quedó por arriba como si quedó por debajo. Esta medida se llama error absoluto medio (MAE).</p>
      <details class="model-details">
        <summary>Detalles técnicos</summary>
        <p>Random Forest con 100 árboles, profundidad máxima de 6 y mínimo de 3 observaciones por hoja. La prueba compara el modelo con usar el último corte como estimación. Una vez terminada la evaluación, el modelo final se entrena con todo el histórico disponible y se exporta para ejecutarlo en el navegador.</p>
        <p>El modelo requiere dos procesos consecutivos con cortes. El error promedio resume la prueba histórica. Para estimar un rango de incertidumbre haría falta otro cálculo.</p>
      </details>
    </section></div></div>`;
  document.querySelector('#download-all').addEventListener('click', () => {
    const rows = data.carreras.flatMap(c => c.historial.map(r => [c.etiqueta,c.sede,r.proceso,r.observado,r.registros,r.ingresantes_primera,r.ingresantes_segunda,r.corte_primera,r.corte_segunda]));
    download('historico-unmsm-agregado.csv',toCSV(['etiqueta','sede','proceso','observado','registros_primera','ingresantes_primera','ingresantes_segunda_destino','corte_primera','corte_segunda'],rows));
  });
  document.querySelector('#download-json').addEventListener('click', () => download('historico.json',JSON.stringify(data,null,2),'application/json'));
}

function render() {
  const route = location.hash.slice(1);
  state.page = Object.hasOwn(pages, route) ? route : 'inicio';
  root.classList.toggle('site-main--home', state.page === 'inicio');
  document.querySelectorAll('[data-page]').forEach(link => {
    const active = link.dataset.page === state.page;
    if (active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
  });
  document.title = `${pages[state.page]} · Admisión en datos UNMSM`;
  ({inicio:homePage,explorar:explorePage,comparar:comparePage,estimacion:forecastPage,datos:dataPage})[state.page]();
}
async function start() {
  try {
    const response = await fetch('/datos/historico.json');
    if (!response.ok) throw new Error('No se pudo abrir datos/historico.json.');
    data = await response.json();
    if (data.version !== 1 || !data.carreras?.length || !data.procesos?.length) throw new Error('El histórico no tiene el formato esperado.');
    state.period = data.ultimo_proceso;
    state.selected = data.carreras.find(c => c.etiqueta === 'ingenieria de sistemas')?.id ?? data.carreras[0].id;
    state.compareA = state.selected;
    state.compareB = data.carreras.find(c => c.etiqueta === 'ingenieria de software')?.id ?? data.carreras[1]?.id ?? state.selected;
    render();
    window.addEventListener('hashchange', () => { render(); window.scrollTo(0,0); });
    window.matchMedia('(max-width: 650px)').addEventListener('change', () => {
      if (state.page === 'explorar' || state.page === 'comparar') render();
    });
    try {
      const result = await fetch('/datos/modelo.json');
      if (!result.ok) throw new Error('No hay un modelo exportado disponible.');
      const value = await result.json();
      if (value.version !== 1 || value.dataset_id !== data.dataset_id || value.entrenado_hasta !== data.ultimo_proceso) throw new Error('El modelo no corresponde a la versión de los datos.');
      model = value;
    } catch (error) { modelError = error.message; }
    if (state.page === 'estimacion') forecastPage();
  } catch (error) {
    root.innerHTML = `<div class="error-box" role="alert"><h2>No pudimos cargar los datos.</h2><p>${e(error.message)}</p><p>Ejecuta <code>npm run dev</code> y abre la dirección del servidor. No abras index.html con doble clic.</p><button id="retry">Volver a intentar</button></div>`;
    document.querySelector('#retry').addEventListener('click', () => location.reload());
  }
}
document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  root.focus();
});
start();
