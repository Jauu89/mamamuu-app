// Utilidades: importes, IVA y fechas. Todo el dinero se guarda en céntimos (enteros).
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const eur = c => (c / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });

/** Interpreta lo escrito ("12,50", "12.5", "1.234,56"). Devuelve null si no es válido. */
export function parseCents(s) {
  s = String(s ?? '').trim().replace(/\s|€/g, '');
  if (s === '') return 0;
  const n = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const m = n.match(/^(-?)(\d*)(?:\.(\d*))?$/);
  if (!m || (m[2] === '' && !m[3])) return null;
  const frac = (m[3] || '') + '000';
  let cents = parseInt(frac.slice(0, 2), 10);
  if (frac[2] >= '5') cents++;
  const total = parseInt(m[2] || '0', 10) * 100 + cents;
  return m[1] ? -total : total;
}
export function centsToField(c) {
  if (!c) return '';
  const a = Math.abs(c);
  return (c < 0 ? '-' : '') + Math.floor(a / 100) + ',' + String(a % 100).padStart(2, '0');
}
/** Base imponible de un importe con IVA incluido. */
export const baseDe = (bruto, pct) => Math.round(bruto * 100 / (100 + pct));
export const ivaDe = (bruto, pct) => bruto - baseDe(bruto, pct);

const p2 = n => String(n).padStart(2, '0');
export const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const ymNow = () => hoy().slice(0, 7);
export const addMonths = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; };
export const ultimoDia = ym => { const [y, m] = ym.split('-').map(Number); return `${ym}-${p2(new Date(y, m, 0).getDate())}`; };
export const fechaLarga = iso => { try { return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); } catch { return iso; } };
export const mesLargo = ym => { const [y, m] = ym.split('-').map(Number); const s = new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long' }); return s[0].toUpperCase() + s.slice(1) + ' ' + y; };
export const diasEntre = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);

// Periodos para los resúmenes: mes, trimestre, año
export function rango(p, ym) {
  const [y, m] = ym.split('-').map(Number);
  if (p === 'mes') return [ym + '-01', ultimoDia(ym)];
  if (p === 'tri') { const q = Math.floor((m - 1) / 3); const ini = `${y}-${p2(q * 3 + 1)}`; return [ini + '-01', ultimoDia(addMonths(ini, 2))]; }
  return [`${y}-01-01`, `${y}-12-31`];
}
export function tituloPeriodo(p, ym) {
  const [y, m] = ym.split('-').map(Number);
  return p === 'mes' ? mesLargo(ym) : p === 'tri' ? `${Math.floor((m - 1) / 3) + 1}º trimestre ${y}` : `Año ${y}`;
}
export const pasoPeriodo = p => (p === 'mes' ? 1 : p === 'tri' ? 3 : 12);
