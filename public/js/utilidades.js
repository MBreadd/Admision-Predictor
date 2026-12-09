export const numero = (value, digits = 0) => value === null || value === undefined
  ? '—' : new Intl.NumberFormat('es-PE', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value);
export const periodo = value => value.replace('_1', '-I').replace('_2', '-II');
export const normalizar = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const escapar = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const nombre = text => text.charAt(0).toUpperCase() + text.slice(1);
export const sede = text => text === 'sin_sede_en_etiqueta' ? 'Sin sede en etiqueta' : text === 's.j.l' ? 'S. J. L.' : nombre(text);
export const corte = (row, option = 'primera') => row ? row[`corte_${option}`] : null;
export const diferencia = (a, b) => a === null || b === null ? null : a - b;
export function filtrarCarreras(carreras, query = '', site = 'todas') {
  return carreras.filter(c => (site === 'todas' || c.sede === site) && normalizar(c.etiqueta).includes(normalizar(query.trim())));
}
export function toCSV(headers, rows) {
  const cell = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  return '\ufeff' + [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
}
